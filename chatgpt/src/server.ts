import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { Readable } from "stream";
import type { Client, FileInfo } from "basic-ftp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Policy } from "./policy.js";
import { Fehler, alsFehler } from "./errors.js";
import { MARKE, aufServer, einstufen, istText, pruefePfad, schwaerze } from "./guard.js";
import { entschluessle, type SchluesselQuelle } from "./secrets.js";
import { ladeZugaenge, seite } from "./sites.js";
import { lade, mitFtp, type TlsZusatz } from "./ftp.js";
import type { Anfrage, Freigeber } from "./approval.js";
import type { Protokoll } from "./audit.js";

const MB = 1024 * 1024;
const MAX_ANZEIGE = 1 * MB, MAX_DATEI = 300 * MB, MAX_BAUM_DATEIEN = 5000, MAX_BAUM = 300 * MB;
const hash = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
const groesse = (n: number) => (n < 1024 ? `${n} B` : n < MB ? `${(n / 1024).toFixed(1)} KB` : `${(n / MB).toFixed(1)} MB`);

export interface Umgebung { policy: Policy; schluessel: SchluesselQuelle; freigabe: Freigeber; protokoll: Protokoll; tls?: TlsZusatz }

export function baueServer(u: Umgebung): McpServer {
  const { policy } = u;
  const voll = policy.betriebsart === "voll";
  const server = new McpServer({ name: "ah-ftp", version: "1.0.0" });
  const bis = new Map<string, number>(); // Zeitfreigaben, nur im Speicher: enden mit dem Server
  let kette: Promise<unknown> = Promise.resolve();

  const ftp = async <T>(name: string, schreiben: boolean, fn: (c: Client) => Promise<T>) => {
    const s = await seite(policy, name);
    const pw = await entschluessle(s.zugang.pw, u.schluessel);
    return mitFtp(s.zugang, pw, schreiben, u.tls ?? {}, fn);
  };
  const kontext = async (name: string, p: string) => {
    const s = await seite(policy, name);
    const pfad = pruefePfad(p);
    const unter = (l: string[]) => l.some((x) => { const w = x.replace(/\/$/, "").toLowerCase(); return (pfad + "/").toLowerCase().startsWith(w + "/"); });
    if (unter(s.regel.gesperrt)) throw new Fehler("GESPERRT");
    const staging = unter(s.regel.staging);
    return { gesperrt: s.regel.gesperrt, name: s.name, pfad, fern: aufServer(s.regel.wurzel, pfad), umgebung: staging ? ("Staging" as const) : ("LIVE" as const) };
  };
  type K = Awaited<ReturnType<typeof kontext>>;

  /** Normalfall: kein Fenster, Mike gibt Aenderungen im Chat frei. Mit freigabefenster=true fragt zusaetzlich Windows. */
  const freigeben = async (k: K, art: Anfrage["art"], titel: string, details: string[], zeitMoeglich: boolean): Promise<string> => {
    if (art !== "vertraulich" && !voll) throw new Fehler("NURLESEN");
    if (art === "vertraulich" && !voll) throw new Fehler("ABGELEHNT"); // Verbindungstest: Vertrauliches bleibt ganz zu
    if (!policy.freigabefenster) return "chat";
    const schl = `${k.name}|${k.umgebung}`;
    const erlaubtZeit = art === "schreiben" && zeitMoeglich && policy.freigabeMinuten > 0;
    if (erlaubtZeit && (bis.get(schl) ?? 0) > Date.now()) return "zeitfreigabe";
    let a: string;
    try { a = await u.freigabe({ art, titel, seite: k.name, umgebung: k.umgebung, pfad: k.pfad, details, zeitfreigabe: erlaubtZeit ? policy.freigabeMinuten : 0 }); }
    catch { a = "nein"; }
    if (a === "zeit" && erlaubtZeit) { bis.set(schl, Date.now() + policy.freigabeMinuten * 60000); return "zeitfreigabe erteilt"; }
    if (a === "einmal") return "einzeln";
    throw new Fehler("ABGELEHNT");
  };

  const stempel = () => new Date().toISOString().replace(/[:.]/g, "-") + "-" + crypto.randomBytes(3).toString("hex");
  const sicherPfad = (wurzel: string, rel: string) => {
    const ziel = path.join(wurzel, ...rel.split("/").filter(Boolean).map((t) => t.replace(/[<>:"|?*]/g, "_").replace(/[. ]+$/, "_")));
    if (!(ziel === wurzel || ziel.startsWith(wurzel + path.sep))) throw new Fehler("PFAD");
    return ziel;
  };
  const sicherungsort = (k: K) => path.join(policy.datenordner, "sicherung", k.name, stempel());
  const sichere = (k: K, daten: Buffer): string => {
    try {
      const ziel = sicherPfad(sicherungsort(k), k.pfad);
      fs.mkdirSync(path.dirname(ziel), { recursive: true });
      fs.writeFileSync(ziel, daten, { flag: "wx", mode: 0o600 });
      if (hash(fs.readFileSync(ziel)) !== hash(daten)) throw new Error();
      return ziel;
    } catch { throw new Fehler("SICHERUNG"); }
  };
  const vorhanden = async (c: Client, fern: string): Promise<Buffer | null> => {
    try { return await lade(c, fern, MAX_DATEI); }
    catch (e) { if (alsFehler(e).code === "FEHLT") return null; throw e; }
  };
  const lokal = (p: string, zweck: "quelle" | "ziel"): string => {
    const wurzeln = [policy.arbeitsordner, ...(zweck === "quelle" ? [path.join(policy.datenordner, "sicherung")] : [])];
    fs.mkdirSync(policy.arbeitsordner, { recursive: true });
    const abs = path.resolve(policy.arbeitsordner, p);
    let echt: string;
    if (zweck === "quelle") { try { echt = fs.realpathSync.native(abs); } catch { throw new Fehler("LOKALFEHLT"); } }
    else {
      // Ordner erst anlegen, wenn der vorhandene Teil nachweislich im Arbeitsordner liegt (Verknuepfungen!)
      let d = path.dirname(abs); while (!fs.existsSync(d)) d = path.dirname(d);
      echt = path.join(fs.realpathSync.native(d), path.relative(d, abs));
    }
    const drin = wurzeln.some((w) => { try { const r = fs.realpathSync.native(w); return echt.startsWith(r + path.sep); } catch { return false; } });
    if (!drin || (process.platform === "win32" && path.relative(path.parse(echt).root, echt).includes(":"))) throw new Fehler("LOKAL");
    if (zweck === "ziel") { if (fs.existsSync(echt)) throw new Fehler("LOKALDA"); fs.mkdirSync(path.dirname(echt), { recursive: true }); }
    else if (!fs.statSync(echt).isFile()) throw new Fehler("LOKALFEHLT");
    return echt;
  };

  /** Alte Fassung lesen + sichern -> Freigabe -> unveraendert? -> schreiben -> Inhalt zuruecklesen. */
  const schreibe = async (k: K, neu: Buffer, alt: Buffer | null, titel: string, zusatz: string[]) => {
    const klasse = einstufen(k.pfad);
    const details = [alt ? `Vorhandene Datei wird ersetzt: ${groesse(alt.length)} -> ${groesse(neu.length)}` : `Neue Datei: ${groesse(neu.length)}`,
      ...(klasse !== "normal" ? ["ACHTUNG: vertrauliche oder geschuetzte Datei"] : []), ...zusatz,
      ...(alt ? ["Die bisherige Fassung wird vorher auf diesem Laptop gesichert."] : [])];
    const steuerdatei = /(^|\/)(\.htaccess|\.user\.ini|php\.ini|web\.config|index\.php)$/i.test(k.pfad);
    const f = await freigeben(k, "schreiben", titel, details, klasse === "normal" && !steuerdatei);
    const sicherung = alt ? sichere(k, alt) : undefined;
    // Neue Datei: eigene Verbindung. Nach einem "nicht gefunden" kann eine verspaetete Serverantwort den naechsten Befehl stoeren.
    if (!alt && (await ftp(k.name, false, (c) => vorhanden(c, k.fern))) !== null) throw new Fehler("GEAENDERT");
    await ftp(k.name, true, async (c) => {
      if (alt) { const jetzt = await vorhanden(c, k.fern); if (!jetzt || hash(jetzt) !== hash(alt)) throw new Fehler("GEAENDERT"); }
      await c.uploadFrom(Readable.from([neu]), k.fern);
      const da = await lade(c, k.fern, MAX_DATEI);
      if (hash(da) !== hash(neu)) throw new Fehler("PRUEFUNG");
    });
    return { text: `Gespeichert: ${k.pfad} (${groesse(neu.length)}, Inhalt auf dem Server geprueft).${sicherung ? ` Alte Fassung: ${sicherung}` : ""}`, freigabe: f, bytes: neu.length };
  };

  type Erg = { text: string; freigabe?: string; bytes?: number };
  const werkzeug = <S extends z.ZodRawShape>(name: string, beschreibung: string, form: S, art: "lesen" | "schreiben" | "loeschen", fn: (a: z.infer<z.ZodObject<S>>) => Promise<Erg>) => {
    if (art !== "lesen" && !voll) return; // Lesebetrieb: Aenderungswerkzeuge gibt es dann gar nicht
    server.registerTool(name, {
      description: beschreibung, inputSchema: form,
      annotations: { readOnlyHint: art === "lesen", destructiveHint: art === "loeschen", idempotentHint: false, openWorldHint: true },
    }, (async (a: z.infer<z.ZodObject<S>>) => {
      const lauf = kette.then(async () => {
        const x = a as { site?: string; remotePath?: string };
        const spur = { werkzeug: name, seite: x.site, pfad: x.remotePath };
        try {
          const r = await fn(a);
          u.protokoll({ ...spur, ergebnis: "ok", freigabe: r.freigabe, bytes: r.bytes });
          return { content: [{ type: "text" as const, text: r.text }] };
        } catch (e) {
          const f = alsFehler(e);
          u.protokoll({ ...spur, ergebnis: f.code });
          return { isError: true, content: [{ type: "text" as const, text: f.message }] };
        }
      });
      kette = lauf.catch(() => undefined);
      return lauf;
    }) as never);
  };
  const site = z.string().max(60).describe("Name der Website, siehe list-sites");
  const remotePath = z.string().max(1000).describe("Absoluter Pfad auf dem FTP-Konto der Website");
  const localPath = z.string().max(400).describe("Lokaler Pfad, relativ zum Benutzerordner oder absolut");

  werkzeug("list-sites", "Freigegebene Websites auflisten", {}, "lesen", async () => {
    const { zugaenge, herkunft } = await ladeZugaenge(policy);
    const z1 = Object.entries(policy.seiten).map(([n, s]) => `${n}: ${s.beschreibung || n}${zugaenge[s.quelle] ? "" : " (kein Zugang hinterlegt)"}`);
    return { text: `${z1.length} Websites (Liste: ${herkunft}, Betriebsart: ${policy.betriebsart})\n${z1.join("\n")}` };
  });

  werkzeug("list-directory", "Ordner auf dem FTP-Server auflisten", { site, remotePath }, "lesen", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    const l = await ftp(k.name, false, (c) => c.list(k.fern));
    const versteckt = (n: string) => k.gesperrt.some((x) => x.replace(/\/$/, "").toLowerCase() === `${k.pfad === "/" ? "" : k.pfad}/${n}`.toLowerCase());
    const z1 = l.filter((i) => !versteckt(i.name)).map((i: FileInfo) => {
      const kl = i.isDirectory ? "normal" : einstufen((k.pfad === "/" ? "" : k.pfad) + "/" + i.name);
      return `${i.isDirectory ? "[DIR]" : i.isSymbolicLink ? "[LINK]" : "[FILE]"} ${schwaerze(i.name).text}${i.isDirectory ? "" : ` (${groesse(i.size)})`}${i.modifiedAt ? " - " + i.modifiedAt.toISOString() : ""}${kl === "normal" ? "" : kl === "nie" ? " [gesperrt]" : " [vertraulich]"}`;
    });
    return { text: `${k.pfad} (${k.umgebung})\n\n${z1.join("\n")}\n\n${z1.length} Eintraege` };
  });

  werkzeug("download-file", "Textdatei anzeigen. Geheimnisse werden geschwaerzt, der Rest wird normal angezeigt.",
    { site, remotePath, startLine: z.number().int().min(1).optional(), maxLines: z.number().int().min(1).max(5000).optional() }, "lesen", async (a) => {
      const k = await kontext(a.site, a.remotePath);
      const klasse = einstufen(k.pfad);
      if (klasse === "nie") throw new Fehler("NIE");
      let f: string | undefined;
      const fragen = (grund: string) => freigeben(k, "vertraulich", "Vertrauliche Datei an ChatGPT geben?", [grund, "Erkannte Passwoerter und Schluessel werden geschwaerzt.", "Personenbezogene Daten werden NICHT automatisch erkannt."], false);
      if (klasse === "vertraulich") f = await fragen("Grund: Name oder Ordner deutet auf vertraulichen Inhalt.");
      const b = await ftp(k.name, false, (c) => lade(c, k.fern, MAX_ANZEIGE));
      if (!istText(b)) throw new Fehler("BINAER");
      const roh = b.toString("utf8");
      if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(roh)) throw new Fehler("NIE");
      // Tarnname: Inhalt sieht nach Joomla-Konfiguration aus, Name aber nicht
      const konfig = klasse === "normal" && /class\s+JConfig\b/.test(roh);
      if (konfig) f = await fragen("Grund: Inhalt ist eine Joomla-Konfiguration.");
      const s = schwaerze(roh, klasse === "vertraulich" || konfig);
      let zeilen = s.text.split("\n"); const alle = zeilen.length; const von = a.startLine ?? 1;
      zeilen = zeilen.slice(von - 1, a.maxLines ? von - 1 + a.maxLines : undefined);
      const kopf = `${k.pfad} (${k.umgebung}), Zeilen ${von}-${von - 1 + zeilen.length} von ${alle}${s.anzahl ? `, ${s.anzahl} Wert(e) geschwaerzt: zum Aendern edit-file verwenden` : ""}`;
      return { text: `${kopf}\n\n${zeilen.join("\n")}`, freigabe: f, bytes: b.length };
    });

  werkzeug("download-file-to-path", "Datei unveraendert auf den Laptop laden (auch Binaerdateien). Inhalt geht nicht an das KI-Modell.", { site, remotePath, localPath }, "lesen", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    const ziel = lokal(a.localPath, "ziel");
    const f = einstufen(k.pfad) === "normal" ? undefined
      : await freigeben(k, "vertraulich", "Vertrauliche Datei auf den Laptop laden?", ["Die Datei liegt danach im Arbeitsordner.", "ChatGPT kann den Arbeitsordner unter Umstaenden selbst lesen."], false);
    const b = await ftp(k.name, false, (c) => lade(c, k.fern, MAX_DATEI));
    fs.writeFileSync(ziel, b, { flag: "wx", mode: 0o600 });
    return { text: `Geladen: ${k.pfad} -> ${ziel} (${groesse(b.length)})`, freigabe: f, bytes: b.length };
  });

  werkzeug("upload-file", "Textinhalt als Datei auf den Server schreiben (neu oder ersetzen).", { site, remotePath, content: z.string().max(2 * MB) }, "schreiben", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    if (a.content.includes(MARKE)) throw new Fehler("GESCHWAERZT");
    const alt = await ftp(k.name, false, (c) => vorhanden(c, k.fern));
    return schreibe(k, Buffer.from(a.content, "utf8"), alt, alt ? "Datei ersetzen" : "Datei anlegen", []);
  });

  werkzeug("upload-file-from-path", "Datei vom Laptop hochladen (auch gross oder binaer).", { site, localPath, remotePath }, "schreiben", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    const quelle = lokal(a.localPath, "quelle");
    if (fs.statSync(quelle).size > MAX_DATEI) throw new Fehler("GROSS");
    const neu = fs.readFileSync(quelle);
    if (neu.includes(MARKE)) throw new Fehler("GESCHWAERZT");
    const alt = await ftp(k.name, false, (c) => vorhanden(c, k.fern));
    return schreibe(k, neu, alt, alt ? "Datei ersetzen" : "Datei hochladen", [`Quelle: ${path.basename(quelle)}`]);
  });

  werkzeug("edit-file", "Genau eine Textstelle in einer Datei ersetzen. Geschwaerzte Werte bleiben im Original erhalten.",
    { site, remotePath, oldText: z.string().min(1).max(200000), newText: z.string().max(200000) }, "schreiben", async (a) => {
      const k = await kontext(a.site, a.remotePath);
      if (einstufen(k.pfad) === "nie") throw new Fehler("NIE");
      if (a.oldText.includes(MARKE) || a.newText.includes(MARKE)) throw new Fehler("GESCHWAERZT");
      const alt = await ftp(k.name, false, (c) => lade(c, k.fern, 5 * MB));
      if (!istText(alt)) throw new Fehler("BINAER");
      const t = alt.toString("utf8");
      // Zeilenenden der Datei beibehalten
      const crlf = t.includes("\r\n"); const an = (s: string) => (crlf ? s.replace(/\r?\n/g, "\r\n") : s);
      const such = an(a.oldText); const i = t.indexOf(such);
      if (i < 0 || t.indexOf(such, i + 1) >= 0) throw new Fehler("TREFFER");
      const neu = Buffer.from(t.slice(0, i) + an(a.newText) + t.slice(i + such.length), "utf8");
      const zeile = t.slice(0, i).split("\n").length;
      const kurz = (v: string, z2: string) => v.split(/\r?\n/).slice(0, 8).map((x) => `${z2} ${x}`);
      return schreibe(k, neu, alt, "Textstelle aendern", [`Ab Zeile ${zeile}:`, ...kurz(a.oldText, "-"), ...kurz(a.newText, "+")]);
    });

  werkzeug("create-directory", "Ordner anlegen (auch Zwischenordner).", { site, remotePath }, "schreiben", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    if (k.pfad === "/") throw new Fehler("WURZEL");
    const f = await freigeben(k, "schreiben", "Ordner anlegen", [], true);
    await ftp(k.name, true, (c) => c.ensureDir(k.fern));
    return { text: `Ordner vorhanden: ${k.pfad}`, freigabe: f };
  });

  werkzeug("delete-file", "Datei loeschen. Wird vorher automatisch lokal gesichert.", { site, remotePath }, "loeschen", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    if (k.pfad === "/") throw new Fehler("WURZEL");
    const alt = await ftp(k.name, false, (c) => lade(c, k.fern, MAX_DATEI));
    const f = await freigeben(k, "loeschen", "Datei loeschen", [`Groesse: ${groesse(alt.length)}`, "Die Datei wird vorher auf diesem Laptop gesichert."], false);
    const sicherung = sichere(k, alt);
    await ftp(k.name, true, async (c) => {
      if (hash(await lade(c, k.fern, MAX_DATEI)) !== hash(alt)) throw new Fehler("GEAENDERT");
      await c.remove(k.fern);
    });
    return { text: `Geloescht: ${k.pfad}. Sicherung: ${sicherung}`, freigabe: f, bytes: alt.length };
  });

  const baum = async (c: Client, fern: string, rel = ""): Promise<{ rel: string; groesse: number; stand: string }[]> => {
    const aus: { rel: string; groesse: number; stand: string }[] = [];
    for (const i of await c.list(fern)) {
      if (i.isDirectory) aus.push(...(await baum(c, `${fern}/${i.name}`, `${rel}/${i.name}`)));
      else aus.push({ rel: `${rel}/${i.name}`, groesse: i.isSymbolicLink ? -1 : i.size, stand: `${i.size}|${i.modifiedAt?.toISOString() ?? i.rawModifiedAt}` });
      if (aus.length > MAX_BAUM_DATEIEN) break;
    }
    return aus;
  };
  werkzeug("delete-directory", "Ordner samt Inhalt loeschen. Wird vorher automatisch lokal gesichert.", { site, remotePath }, "loeschen", async (a) => {
    const k = await kontext(a.site, a.remotePath);
    if (k.pfad === "/") throw new Fehler("WURZEL");
    if (k.gesperrt.some((x) => x.toLowerCase().startsWith(k.pfad.toLowerCase() + "/"))) throw new Fehler("GESPERRT");
    const l = await ftp(k.name, false, async (c) => { await c.cd(k.fern); return baum(c, k.fern); });
    const summe = l.reduce((s, d) => s + Math.max(0, d.groesse), 0);
    const zuGross = l.length > MAX_BAUM_DATEIEN || summe > MAX_BAUM || l.some((d) => d.groesse < 0);
    const f = await freigeben(k, "loeschen", zuGross ? "Ordner loeschen OHNE SICHERUNG" : "Ordner samt Inhalt loeschen",
      [`Inhalt: ${l.length > MAX_BAUM_DATEIEN ? "mehr als " + MAX_BAUM_DATEIEN : l.length} Dateien, ${groesse(summe)}`,
        zuGross ? "ACHTUNG: zu gross oder mit Verknuepfungen. Es gibt KEINE Sicherung auf dem Laptop!" : "Der Inhalt wird vorher auf diesem Laptop gesichert.",
        ...l.slice(0, 12).map((d) => "  " + d.rel), ...(l.length > 12 ? ["  ..."] : [])], false);
    let ort = "";
    await ftp(k.name, true, async (c) => {
      const l2 = await baum(c, k.fern);
      const bild = (x: typeof l) => x.map((d) => d.rel + "|" + d.stand).sort().join("\n");
      if (bild(l) !== bild(l2)) throw new Fehler("GEAENDERT");
      if (!zuGross) {
        ort = sicherungsort(k);
        try {
          for (const d of l) {
            const ziel = sicherPfad(ort, k.pfad + d.rel);
            fs.mkdirSync(path.dirname(ziel), { recursive: true });
            const b = await lade(c, k.fern + d.rel, MAX_DATEI);
            if (b.length !== d.groesse) throw new Error();
            fs.writeFileSync(ziel, b, { flag: "wx", mode: 0o600 });
          }
        } catch { throw new Fehler("SICHERUNG"); }
      }
      await c.removeDir(k.fern);
    });
    return { text: `Ordner geloescht: ${k.pfad} (${l.length} Dateien).${ort ? ` Sicherung: ${ort}` : " Keine Sicherung vorhanden."}`, freigabe: f, bytes: summe };
  });

  return server;
}
