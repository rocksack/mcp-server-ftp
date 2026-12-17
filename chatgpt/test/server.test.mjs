import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs"; import * as path from "node:path"; import * as crypto from "node:crypto";
import { spawn, execFileSync, spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { baueServer } from "../build/server.js"; import { pruefePolicy } from "../build/policy.js";
import { protokoll } from "../build/audit.js"; import { einstufen, schwaerze, pruefePfad } from "../build/guard.js";
import { mitFtp } from "../build/ftp.js"; import { Readable } from "node:stream";

const hier = path.dirname(fileURLToPath(import.meta.url)); const tmp = path.join(hier, ".tmp");
const PW = "TestPasswort-4711x";
const GEHEIM = { db: "GeheimDb-Pw-99!", joomla: "AbCdEf0123456789", smtp: "Smtp#Geheim77", api: "sk-test0123456789abcdefABCDEF", fremd: "FremdKundePw-1" };
const key = crypto.randomBytes(32); const enc = (t) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv("aes-256-gcm", key, iv); const d = Buffer.concat([c.update(t), c.final()]); return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), d.toString("base64")].join(":"); };
const www = path.join(tmp, "www"), befehle = path.join(tmp, "befehle.txt"); const kinder = []; const PORT = { tls: 42121, klartext: 42122, keinprot: 42123, falschername: 42124, abgelaufen: 42125, selbst: 42126 };
const schreib = (p, t) => { const z = path.join(www, p); fs.mkdirSync(path.dirname(z), { recursive: true }); fs.writeFileSync(z, t); };
const gesehen = []; // alles, was an das Modell, in Dialoge oder ins Protokoll geht
function daten() {
  fs.rmSync(www, { recursive: true, force: true });
  schreib("htdocs/configuration.php", `<?php\nclass JConfig {\n\tpublic $host = 'db.intern.test';\n\tpublic $user = 'dbnutzer1';\n\tpublic $password = '${GEHEIM.db}';\n\tpublic $secret = '${GEHEIM.joomla}';\n\tpublic $smtppass = '${GEHEIM.smtp}';\n\tpublic $sitename = 'Testseite';\n}\n`);
  schreib("htdocs/harmlos.php", fs.readFileSync(path.join(www, "htdocs/configuration.php")));
  schreib("htdocs/plugins/system/demo/demo.php", `<?php\n// Demo\n$apiKey = '${GEHEIM.api}';\n$titel = 'Hallo Welt';\n$a = 1;\n`);
  schreib("htdocs/plugins/system/demo/demo.xml", "<extension><version>1.2.3</version></extension>\n");
  schreib("htdocs/language/de.ini", 'JGLOBAL_PASSWORD="Passwort"\nCOM_X_PASSWORD_DESC="Das Passwort eingeben"\n');
  schreib("htdocs/crlf.txt", "eins\r\nzwei\r\ndrei\r\n"); schreib("htdocs/bild.png", Buffer.from([0x89, 0x50, 0, 1, 2, 3]));
  schreib("htdocs/alt/a.txt", "A"); schreib("htdocs/alt/tief/b.txt", "B"); schreib("htdocs/index.php", "<?php // start\n"); schreib("htdocs/.htaccess", "# regeln\n");
  schreib("htdocs/dump.sql", "INSERT"); schreib(".htpasswd", "x:$apr1$abcdefgh$0123456789abcdefghijkl"); schreib("logs/access.log", "1.2.3.4 GET /"); schreib("staging_test/htdocs/x.txt", "x\n"); schreib("htdocs/schluessel.txt", "-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----\n");
}
async function los({ betriebsart = "voll", antwort = "einmal", port = PORT.tls, host = "localhost", server = ["localhost"], pw = enc(PW), schluessel = key.toString("base64"), minuten = 15, fenster = true, vorAntwort } = {}) {
  const d = fs.mkdtempSync(path.join(tmp, "lauf-")); const liste = path.join(d, "liste.json");
  const e = { host, port, user: "testkonto", secure: false, timeout: 8000, pw };
  fs.writeFileSync(liste, JSON.stringify({ sites: { kunde: e, sercosys: { ...e, user: "fremdkonto", pw: enc(GEHEIM.fremd) }, privat: e, gesperrt: { ...e, blocked: true } } }));
  const policy = pruefePolicy({ version: 1, betriebsart, seitenliste: liste, erlaubteServer: server, datenordner: path.join(d, "daten"), arbeitsordner: path.join(d, "arbeit"), freigabeMinuten: minuten, freigabefenster: fenster,
    seiten: { kunde: { quelle: "kunde", staging: ["/staging_test"], gesperrt: ["/htdocs/intern-x"] }, unter: { quelle: "kunde", wurzel: "/htdocs" }, zu: { quelle: "gesperrt" } } });
  const fragen = [];
  const s = baueServer({ policy, schluessel: async () => schluessel, protokoll: protokoll(policy.datenordner), tls: { ca: fs.readFileSync(path.join(tmp, "ca.pem")) },
    freigabe: async (a) => { fragen.push(a); gesehen.push(JSON.stringify(a)); await vorAntwort?.(a); return typeof antwort === "function" ? antwort(a) : antwort; } });
  const c = new Client({ name: "t", version: "1" }); const [x, y] = InMemoryTransport.createLinkedPair(); await Promise.all([s.connect(x), c.connect(y)]);
  const ruf = async (name, args = {}) => { const r = await c.callTool({ name, arguments: args }); const t = r.content.map((q) => q.text).join(""); gesehen.push(t); return { t, fehler: !!r.isError }; };
  const log = () => { const o = path.join(policy.datenordner, "protokoll"); return fs.existsSync(o) ? fs.readdirSync(o).map((f) => fs.readFileSync(path.join(o, f), "utf8")).join("") : ""; };
  return { ruf, fragen, policy, c, log, liste, ende: async () => { gesehen.push(log()); await c.close(); } };
}
const da = (p) => fs.existsSync(path.join(www, p)); const inhalt = (p) => fs.readFileSync(path.join(www, p), "utf8");
const schreibbefehle = () => (fs.existsSync(befehle) ? fs.readFileSync(befehle, "utf8") : "").split("\n").filter((z) => /^(STOR|DELE|RMD|MKD|RNFR|APPE|SITE)/.test(z));

before(async () => {
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); daten();
  execFileSync("sh", [path.join(hier, "zertifikate.sh"), tmp]);
  for (const [m, p] of Object.entries(PORT)) {
    const modus = m === "klartext" || m === "keinprot" ? m : "tls"; const cert = ["falschername", "abgelaufen", "selbst"].includes(m) ? m : "gut";
    const k = spawn("python3", [path.join(hier, "ftpserver.py"), www, String(p), modus, path.join(tmp, cert + ".pem"), m === "tls" ? befehle : path.join(tmp, m + ".txt")], { stdio: ["ignore", "pipe", "inherit"] });
    kinder.push(k); await new Promise((ok) => k.stdout.once("data", ok));
  }
});
after(() => kinder.forEach((k) => k.kill()));

test("Kundengrenze: nur freigegebene Websites, andere nicht sichtbar und nicht aufrufbar", async () => {
  const s = await los(); const l = await s.ruf("list-sites"); assert.match(l.t, /kunde/); assert.doesNotMatch(l.t, /sercosys|privat/);
  for (const n of ["sercosys", "privat", "gesperrt", "SERCOSYS ", "__proto__", "constructor", "../kunde"]) { const r = await s.ruf("list-directory", { site: n, remotePath: "/" }); assert.ok(r.fehler, n); assert.match(r.t, /nicht freigegeben/); }
  assert.ok((await s.ruf("list-directory", { site: "zu", remotePath: "/" })).fehler);
  const kopie = fs.readFileSync(path.join(s.policy.datenordner, "seiten.cache.json"), "utf8"); assert.doesNotMatch(kopie, /sercosys|fremdkonto|privat/); assert.ok(!kopie.includes(PW));
  fs.rmSync(s.liste); assert.match((await s.ruf("list-sites")).t, /lokale Kopie/); assert.ok(!(await s.ruf("list-directory", { site: "kunde", remotePath: "/" })).fehler); await s.ende();
});
test("Servergrenze: umgebogener Servername in der Liste wird abgewiesen", async () => { const s = await los({ server: ["s01.autohausen.host"] }); assert.match((await s.ruf("list-directory", { site: "kunde", remotePath: "/" })).t, /nicht zu den erlaubten Servern/); await s.ende(); });
test("Pfade: Ausbruch, Steuerzeichen und Befehlseinschleusung abgewiesen", async () => {
  const s = await los(); for (const p of ["/../x", "/a/../../b", "htdocs", "/a\\..\\b", "/x\r\nDELE /htdocs/index.php", "/x\0", "/./a", "", "/a /b"]) assert.ok((await s.ruf("list-directory", { site: "unter", remotePath: p })).fehler, JSON.stringify(p));
  assert.doesNotMatch((await s.ruf("list-directory", { site: "unter", remotePath: "/" })).t, /\.htpasswd|logs/); assert.equal(pruefePfad("//a///b/"), "/a/b"); assert.ok(da("htdocs/index.php")); await s.ende();
});
test("Verschluesselung: Klartext, falscher Name, abgelaufen, selbst erstellt, ohne geschuetzten Datenkanal", async () => {
  for (const m of ["klartext", "falschername", "abgelaufen", "selbst", "keinprot"]) { const s = await los({ port: PORT[m] }); const r = await s.ruf("list-directory", { site: "kunde", remotePath: "/" }); assert.ok(r.fehler, m); assert.match(r.t, /Keine sichere Verbindung/, m);
    if (m !== "keinprot") assert.doesNotMatch(fs.existsSync(path.join(tmp, m + ".txt")) ? fs.readFileSync(path.join(tmp, m + ".txt"), "utf8") : "", /USER|PASS/, m + ": Login gesendet"); await s.ende(); }
});
test("Verschluesselung: NODE_TLS_REJECT_UNAUTHORIZED=0 hebelt die Pruefung nicht aus", async () => { process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; try { const s = await los({ port: PORT.selbst }); assert.ok((await s.ruf("list-directory", { site: "kunde", remotePath: "/" })).fehler); await s.ende(); } finally { delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; } });
test("Lesebetrieb: keine Aenderungswerkzeuge, kein schreibender Befehl, Vertrauliches zu", async () => {
  const s = await los({ betriebsart: "lesen" }); const t = (await s.c.listTools()).tools.map((x) => x.name).sort(); assert.deepEqual(t, ["download-file", "download-file-to-path", "list-directory", "list-sites"]);
  const v = schreibbefehle().length; for (const n of ["upload-file", "delete-file", "delete-directory", "create-directory", "edit-file"]) { const r = await s.ruf(n, { site: "kunde", remotePath: "/htdocs/index.php", content: "x" }).catch(() => ({ fehler: true })); assert.ok(r.fehler); }
  assert.ok((await s.ruf("download-file", { site: "kunde", remotePath: "/htdocs/configuration.php" })).fehler); assert.ok((await s.ruf("download-file", { site: "kunde", remotePath: "/htdocs/harmlos.php" })).fehler); assert.equal(s.fragen.length, 0);
  assert.match((await s.ruf("download-file", { site: "kunde", remotePath: "/htdocs/plugins/system/demo/demo.xml" })).t, /1\.2\.3/); assert.equal(schreibbefehle().length, v); await s.ende();
});
test("Protokollsperre: ohne Freigabe verlaesst auch bei Programmfehler kein Schreibbefehl den Rechner", async () => {
  const z = { host: "localhost", port: PORT.tls, user: "testkonto", timeout: 8000 }; const ca = { ca: fs.readFileSync(path.join(tmp, "ca.pem")) }; const v = schreibbefehle().length;
  for (const f of [(c) => c.uploadFrom(Readable.from(["x"]), "/htdocs/neu.txt"), (c) => c.remove("/htdocs/index.php"), (c) => c.removeDir("/htdocs/alt"), (c) => c.send("MKD /htdocs/zz"), (c) => c.rename("/htdocs/index.php", "/htdocs/i2.php"), (c) => c.send("SITE CHMOD 777 /htdocs")]) await assert.rejects(mitFtp(z, PW, false, ca, f));
  assert.equal(schreibbefehle().length, v); await assert.rejects(mitFtp(z, PW, true, ca, (c) => c.rename("/htdocs/index.php", "/htdocs/i2.php"))); assert.ok(da("htdocs/index.php") && da("htdocs/alt/a.txt"));
});
test("Ablehnung: nichts wird geaendert", async () => {
  daten(); const s = await los({ antwort: "nein" }); const v = schreibbefehle().length;
  for (const [n, a] of [["upload-file", { remotePath: "/htdocs/index.php", content: "neu" }], ["edit-file", { remotePath: "/htdocs/index.php", oldText: "start", newText: "x" }], ["create-directory", { remotePath: "/htdocs/n" }], ["delete-file", { remotePath: "/htdocs/index.php" }], ["delete-directory", { remotePath: "/htdocs/alt" }], ["download-file", { remotePath: "/htdocs/configuration.php" }]]) assert.match((await s.ruf(n, { site: "kunde", ...a })).t, /Nicht freigegeben/, n);
  assert.equal(schreibbefehle().length, v); assert.equal(s.fragen.length, 6); await s.ende();
  const k = await los({ antwort: () => { throw new Error("Fenster kaputt"); } }); assert.ok((await k.ruf("delete-file", { site: "kunde", remotePath: "/htdocs/index.php" })).fehler); assert.ok(da("htdocs/index.php")); await k.ende();
  const u = await los({ antwort: "ja bitte" }); assert.ok((await u.ruf("delete-file", { site: "kunde", remotePath: "/htdocs/index.php" })).fehler); await u.ende();
});
test("Voller Umfang: anlegen, hochladen, aendern, laden, loeschen mit Sicherung", async () => {
  daten(); const s = await los(); const k = { site: "kunde" };
  assert.ok(!(await s.ruf("create-directory", { ...k, remotePath: "/htdocs/neu/tief" })).fehler); assert.ok(da("htdocs/neu/tief"));
  assert.ok(!(await s.ruf("upload-file", { ...k, remotePath: "/htdocs/neu/ä ö.txt", content: "Grüße\n" })).fehler); assert.equal(inhalt("htdocs/neu/ä ö.txt"), "Grüße\n");
  let r = await s.ruf("upload-file", { ...k, remotePath: "/htdocs/index.php", content: "<?php // neu\n" }); assert.ok(!r.fehler, r.t); assert.equal(inhalt("htdocs/index.php"), "<?php // neu\n"); assert.equal(fs.readFileSync(r.t.split("Alte Fassung: ")[1], "utf8"), "<?php // start\n");
  const gross = crypto.randomBytes(3_000_000); fs.mkdirSync(s.policy.arbeitsordner, { recursive: true }); fs.writeFileSync(path.join(s.policy.arbeitsordner, "g.zip"), gross);
  r = await s.ruf("upload-file-from-path", { ...k, localPath: "g.zip", remotePath: "/htdocs/neu/g.zip" }); assert.ok(!r.fehler, r.t); assert.ok(fs.readFileSync(path.join(www, "htdocs/neu/g.zip")).equals(gross));
  r = await s.ruf("download-file-to-path", { ...k, remotePath: "/htdocs/bild.png", localPath: "b/bild.png" }); assert.ok(!r.fehler, r.t); assert.ok(fs.readFileSync(path.join(s.policy.arbeitsordner, "b/bild.png")).equals(fs.readFileSync(path.join(www, "htdocs/bild.png"))));
  r = await s.ruf("edit-file", { ...k, remotePath: "/htdocs/crlf.txt", oldText: "zwei\ndrei", newText: "2\n3" }); assert.ok(!r.fehler, r.t); assert.equal(inhalt("htdocs/crlf.txt"), "eins\r\n2\r\n3\r\n");
  r = await s.ruf("delete-file", { ...k, remotePath: "/htdocs/crlf.txt" }); assert.ok(!r.fehler); assert.ok(!da("htdocs/crlf.txt")); const sich = r.t.split("Sicherung: ")[1]; assert.equal(fs.readFileSync(sich, "utf8"), "eins\r\n2\r\n3\r\n");
  r = await s.ruf("upload-file-from-path", { ...k, localPath: sich, remotePath: "/htdocs/crlf.txt" }); assert.ok(!r.fehler, "Wiederherstellen: " + r.t); assert.ok(da("htdocs/crlf.txt"));
  r = await s.ruf("delete-directory", { ...k, remotePath: "/htdocs/alt" }); assert.ok(!r.fehler, r.t); assert.ok(!da("htdocs/alt")); const o = r.t.split("Sicherung: ")[1]; assert.equal(fs.readFileSync(path.join(o, "htdocs/alt/tief/b.txt"), "utf8"), "B"); await s.ende();
});
test("Geheimnisse: geschwaerzt, vertraulich nur mit Freigabe, Schluesseldateien nie", async () => {
  daten(); const s = await los(); const k = { site: "kunde" };
  let r = await s.ruf("download-file", { ...k, remotePath: "/htdocs/plugins/system/demo/demo.php" }); assert.match(r.t, /GESCHWAERZT/); assert.match(r.t, /Hallo Welt/); assert.equal(s.fragen.length, 0);
  for (const p of ["/htdocs/configuration.php", "/htdocs/harmlos.php"]) { const n = s.fragen.length; r = await s.ruf("download-file", { ...k, remotePath: p }); assert.equal(s.fragen.length, n + 1); assert.match(r.t, /Testseite/); assert.doesNotMatch(r.t, /dbnutzer1|db\.intern/); }
  for (const p of ["/htdocs/dump.sql", "/.htpasswd", "/htdocs/schluessel.txt"]) { r = await s.ruf("download-file", { ...k, remotePath: p }); assert.match(r.t, /geht nie/, p); }
  r = await s.ruf("download-file", { ...k, remotePath: "/htdocs/language/de.ini" }); assert.match(r.t, /"Passwort"/); assert.doesNotMatch(r.t, /GESCHWAERZT/);
  const n = s.fragen.length; await s.ruf("download-file", { ...k, remotePath: "/logs/access.log" }); assert.equal(s.fragen.length, n + 1); await s.ende();
});
test("Geheimnisse bleiben beim Aendern erhalten, geschwaerzter Text wird nicht hochgeladen", async () => {
  daten(); const s = await los(); const k = { site: "kunde", remotePath: "/htdocs/plugins/system/demo/demo.php" }; const t = (await s.ruf("download-file", k)).t.split("\n\n").slice(1).join("\n\n");
  assert.match((await s.ruf("upload-file", { ...k, content: t })).t, /geschwaerzte Stellen/); const r = await s.ruf("edit-file", { ...k, oldText: "Hallo Welt", newText: "Servus" }); assert.ok(!r.fehler, r.t);
  assert.ok(inhalt("htdocs/plugins/system/demo/demo.php").includes(GEHEIM.api)); assert.match(inhalt("htdocs/plugins/system/demo/demo.php"), /Servus/); assert.ok((await s.ruf("edit-file", { ...k, oldText: "$", newText: "x" })).fehler); await s.ende();
});
test("Zeitfreigabe: gilt nur fuer Schreiben auf dieser Website und Umgebung, nie fuer Loeschen, Steuerdateien, Vertrauliches", async () => {
  daten(); const s = await los({ antwort: (a) => (a.zeitfreigabe ? "zeit" : "nein") }); const auf = (n, p, x = {}) => s.ruf(n, { site: "kunde", remotePath: p, content: "1", ...x });
  assert.ok(!(await auf("upload-file", "/htdocs/a1.txt")).fehler); assert.ok(!(await auf("upload-file", "/htdocs/a2.txt")).fehler); assert.equal(s.fragen.length, 1);
  assert.ok(!(await auf("upload-file", "/staging_test/htdocs/a3.txt")).fehler); assert.equal(s.fragen.length, 2); assert.deepEqual(s.fragen.map((f) => f.umgebung), ["LIVE", "Staging"]);
  for (const p of ["/htdocs/.htaccess", "/htdocs/index.php", "/htdocs/configuration.php"]) assert.ok((await auf("upload-file", p)).fehler, p); assert.ok((await auf("delete-file", "/htdocs/a1.txt")).fehler); assert.ok((await auf("delete-directory", "/htdocs/alt")).fehler); assert.equal(s.fragen.length, 7); assert.equal(inhalt("htdocs/.htaccess"), "# regeln\n"); await s.ende();
});
test("Normalbetrieb: voller Umfang ohne ein einziges Fenster, Sicherung und Schwaerzung laufen still mit", async () => {
  daten(); const s = await los({ fenster: false, antwort: "nein" }); const k = { site: "kunde" };
  for (const [n, a] of [["create-directory", { remotePath: "/htdocs/n1" }], ["upload-file", { remotePath: "/htdocs/n1/a.php", content: "<?php\n" }], ["upload-file", { remotePath: "/htdocs/index.php", content: "neu" }], ["edit-file", { remotePath: "/htdocs/.htaccess", oldText: "regeln", newText: "neue regeln" }], ["edit-file", { remotePath: "/htdocs/configuration.php", oldText: "Testseite", newText: "Neuer Name" }], ["download-file", { remotePath: "/logs/access.log" }], ["download-file-to-path", { remotePath: "/htdocs/dump.sql", localPath: "d.sql" }], ["delete-file", { remotePath: "/htdocs/dump.sql" }], ["delete-directory", { remotePath: "/htdocs/alt" }]]) { const r = await s.ruf(n, { ...k, ...a }); assert.ok(!r.fehler, n + ": " + r.t); if (/Sicherung: |Alte Fassung: /.test(r.t)) assert.ok(fs.existsSync(r.t.split(/Sicherung: |Alte Fassung: /)[1])); }
  const r = await s.ruf("download-file", { ...k, remotePath: "/htdocs/configuration.php" }); assert.match(r.t, /Neuer Name/); assert.match(r.t, /GESCHWAERZT/); assert.ok(inhalt("htdocs/configuration.php").includes(GEHEIM.db)); assert.equal(s.fragen.length, 0); await s.ende();
});
test("Gesperrter Ordner: unsichtbar, nicht lesbar, nicht mit dem Elternordner loeschbar", async () => {
  daten(); schreib("htdocs/intern-x/geheim.txt", "intern"); const s = await los({ fenster: false }); const k = { site: "kunde" };
  assert.doesNotMatch((await s.ruf("list-directory", { ...k, remotePath: "/htdocs" })).t, /intern-x/);
  for (const [n, p] of [["list-directory", "/htdocs/intern-x"], ["list-directory", "/HTDOCS/Intern-X/"], ["download-file", "/htdocs/intern-x/geheim.txt"], ["upload-file", "/htdocs/intern-x/n.txt"], ["delete-directory", "/htdocs/intern-x"], ["delete-directory", "/htdocs"]]) assert.match((await s.ruf(n, { ...k, remotePath: p, content: "x" })).t, /nicht freigegeben/, n + p); assert.ok(da("htdocs/intern-x/geheim.txt")); await s.ende();
});
test("Beispiel-Regeldatei ist gueltig und enthaelt nur AUTOHAUSEN-/VGRD-Zugaenge", () => {
  process.env.LOCALAPPDATA = "/tmp/l"; process.env.USERPROFILE = "/tmp/u"; const p = pruefePolicy(JSON.parse(fs.readFileSync(path.join(hier, "..", "config", "policy.beispiel.json"), "utf8"))); assert.equal(p.betriebsart, "lesen"); assert.equal(p.freigabefenster, false);
  assert.deepEqual([...new Set(Object.values(p.seiten).map((x) => x.quelle))].sort(), ["s00", "vgrd-gruppe", "vincard", "volkswagen-automobile-hamburg"]);
});
test("Zwischenzeitliche Aenderung auf dem Server wird erkannt", async () => {
  daten(); const s = await los({ vorAntwort: () => { schreib("htdocs/index.php", "von Kollege\n"); schreib("htdocs/alt/neu.txt", "N"); } });
  assert.match((await s.ruf("upload-file", { site: "kunde", remotePath: "/htdocs/index.php", content: "x" })).t, /seit der Freigabe/); assert.equal(inhalt("htdocs/index.php"), "von Kollege\n"); await s.ende();
  daten(); const t = await los({ vorAntwort: () => schreib("htdocs/alt/neu.txt", "N") }); assert.match((await t.ruf("delete-directory", { site: "kunde", remotePath: "/htdocs/alt" })).t, /seit der Freigabe/); assert.ok(da("htdocs/alt/a.txt")); await t.ende();
});
test("Hauptordner geschuetzt", async () => { const s = await los(); for (const n of ["delete-directory", "delete-file"]) for (const x of ["kunde", "unter"]) assert.match((await s.ruf(n, { site: x, remotePath: "/" })).t, /Hauptverzeichnis/); await s.ende(); });
test("Lokale Grenze: nur Arbeitsordner, keine Verknuepfung nach aussen, kein Ueberschreiben", async () => {
  daten(); const s = await los(); const aussen = path.join(tmp, "aussen"); fs.mkdirSync(aussen, { recursive: true }); fs.writeFileSync(path.join(aussen, "geheim.txt"), "g"); fs.mkdirSync(s.policy.arbeitsordner, { recursive: true }); fs.symlinkSync(aussen, path.join(s.policy.arbeitsordner, "link"));
  for (const p of ["/etc/passwd", "../../liste.json", "link/geheim.txt", path.join(aussen, "geheim.txt")]) assert.ok((await s.ruf("upload-file-from-path", { site: "kunde", localPath: p, remotePath: "/htdocs/z.txt" })).fehler, p);
  for (const p of ["../x.txt", "link/neu.txt", "link/unter/neu.txt", path.join(aussen, "n.txt")]) assert.ok((await s.ruf("download-file-to-path", { site: "kunde", localPath: p, remotePath: "/htdocs/index.php" })).fehler, p); assert.deepEqual(fs.readdirSync(aussen), ["geheim.txt"]);
  await s.ruf("download-file-to-path", { site: "kunde", localPath: "i.php", remotePath: "/htdocs/index.php" }); assert.match((await s.ruf("download-file-to-path", { site: "kunde", localPath: "i.php", remotePath: "/htdocs/index.php" })).t, /existiert schon/); await s.ende();
});
test("Fehlermeldungen: Schluessel, Passwort, Login, fehlende Datei ohne Einzelheiten", async () => {
  for (const [o, m] of [[{ schluessel: "" }, /Schluessel/], [{ schluessel: crypto.randomBytes(32).toString("base64") }, /entschluesselt/], [{ pw: enc("falschesPasswort") }, /abgelehnt/], [{ port: 1 }, /Verbindung|fehlgeschlagen/]]) { const s = await los(o); const r = await s.ruf("list-directory", { site: "kunde", remotePath: "/" }); assert.ok(r.fehler); assert.match(r.t, m); assert.doesNotMatch(r.t, /testkonto|localhost|127\.0|4212/); await s.ende(); }
  const s = await los(); assert.match((await s.ruf("download-file", { site: "kunde", remotePath: "/htdocs/gibtsnicht.php" })).t, /nicht gefunden/); await s.ende();
});
test("Schwaerzung: Schreibweisen", () => {
  const ja = [`'password' => 'Xy9!abcd'`, `define('DB_PASSWORD', 'Xy9!abcd');`, `"api_key": "Xy9abcd12"`, `DB_PASSWORD=Xy9!abcd`, `<password>Xy9!abcd</password>`, `mysql://nutzer:Xy9!abcd@host/db`, `Authorization: Bearer Xy9abcd1234567`, `var clientSecret = "Xy9!abcd";`, `$config['smtp_pass'] = 'Xy9!abcd';`, `ghp_Xy9abcd123456789012345`, `'db_pass' => "Xy9!abcd"`, `$pass = 'Xy9!abcd';`, `DB_PASS=Xy9!abcd`];
  for (const z of ja) { const r = schwaerze(z); assert.ok(r.anzahl > 0 && !/Xy9/.test(r.text), z + " -> " + r.text); }
  for (const z of [`<field name="password" type="password" label="COM_X_PASSWORD" />`, `PASSWORT="Passwort"`, `$token = $session->getToken();`, `if ($password === '') {`]) assert.equal(schwaerze(z).anzahl, 0, z);
});
test("Schwaerzung: boesartige Dateien bremsen den Server nicht aus", () => {
  for (const t of ["password".repeat(60000), "<password ".repeat(50000), "token=".repeat(150000), "a://" + "b".repeat(900000), "-----BEGIN PRIVATE KEY-----".repeat(30000), "'secret' => '".repeat(60000), " ".repeat(900000)]) { const s = Date.now(); schwaerze(t, true); assert.ok(Date.now() - s < 3000, t.slice(0, 12) + " " + (Date.now() - s) + " ms"); }
});
test("Einstufung nach Name und Ort", () => {
  for (const p of ["/htdocs/configuration.php", "/htdocs/configuration.bak.php", "/audi/htdocs/robots.txt.miaseo-backup", "/backups/x.txt", "/htdocs/.env", "/htdocs/export.csv", "/assistent/htdocs/config.php", "/htdocs/administrator/components/com_akeebabackup/x.php", "/htdocs/tmp/a.txt"]) assert.equal(einstufen(p), "vertraulich", p);
  for (const p of ["/htdocs/a.jpa", "/htdocs/x.sql.gz", "/.htpasswd", "/k.pem", "/htdocs/administrator/components/com_akeebabackup/serverkey.php"]) assert.equal(einstufen(p), "nie", p);
  for (const p of ["/htdocs/plugins/system/x/x.php", "/htdocs/templates/yootheme/config.php", "/htdocs/media/system/js/fields/passwordview.min.js", "/htdocs/.htaccess", "/htdocs/administrator/manifests/packages/pkg_x.xml"]) assert.equal(einstufen(p), "normal", p);
});
test("Start: ohne oder mit fehlerhafter Regeldatei bleibt der Server zu", () => {
  const ziel = path.join(hier, "..", "config", "policy.json"); assert.ok(!fs.existsSync(ziel), "policy.json darf im Paket nicht liegen");
  const lauf = () => spawnSync(process.execPath, [path.join(hier, "..", "build", "main.js")], { encoding: "utf8", input: "", timeout: 8000 });
  let r = lauf(); assert.equal(r.status, 1); assert.match(r.stderr, /gesperrt/);
  try { fs.writeFileSync(ziel, JSON.stringify({ version: 1, betriebsart: "alles", geheim: "Xy9" })); r = lauf(); assert.equal(r.status, 1); assert.doesNotMatch(r.stderr, /Xy9|alles/); } finally { fs.rmSync(ziel, { force: true }); }
});
test("Start als echtes Programm (STDIO): Werkzeuge da, ohne Windows-Schluessel keine Verbindung", async () => {
  const ziel = path.join(hier, "..", "config", "policy.json"); const d = fs.mkdtempSync(path.join(tmp, "stdio-")); const liste = path.join(d, "l.json");
  fs.writeFileSync(liste, JSON.stringify({ sites: { kunde: { host: "localhost", port: PORT.tls, user: "testkonto", pw: enc(PW) } } }));
  fs.writeFileSync(ziel, JSON.stringify({ version: 1, betriebsart: "lesen", seitenliste: liste, erlaubteServer: ["localhost"], datenordner: path.join(d, "d"), arbeitsordner: path.join(d, "a"), seiten: { kunde: { quelle: "kunde" } } }));
  try { const c = new Client({ name: "t", version: "1" }); await c.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(hier, "..", "build", "main.js")], env: { ...process.env, FTP_KEY_B64: key.toString("base64"), FTP_PASSWORD_KUNDE: PW } }));
    assert.equal((await c.listTools()).tools.length, 4); const r = await c.callTool({ name: "list-directory", arguments: { site: "kunde", remotePath: "/" } }); assert.ok(r.isError); assert.match(r.content[0].text, /Anmeldeinformationsverwaltung/); await c.close();
  } finally { fs.rmSync(ziel, { force: true }); }
});
test("Gesamtkontrolle: kein Testgeheimnis in Antworten, Freigabefenstern und Protokollen", () => {
  const alles = gesehen.join("\n"); assert.ok(gesehen.length > 80); for (const g of [PW, key.toString("base64"), ...Object.values(GEHEIM), "testkonto", "fremdkonto", "MIIabc"]) assert.ok(!alles.includes(g), "gefunden: " + g.slice(0, 4) + "...");
});
