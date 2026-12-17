// Selbsttest auf dem Laptop, nur lesend. Gibt ausschliesslich ok/Fehlertext aus, keine Konten, Server oder Passwoerter.
import * as path from "path";
import { fileURLToPath } from "url";
import { ladePolicy } from "./policy.js";
import { ausWindows, entschluessle } from "./secrets.js";
import { ladeZugaenge, seite } from "./sites.js";
import { mitFtp } from "./ftp.js";
import { alsFehler } from "./errors.js";
import { windowsDialog } from "./approval.js";

const zeig = async (name: string, f: () => Promise<string>) => {
  try { console.log(`OK     ${name}${await f().then((t) => (t ? ": " + t : ""))}`); return true; }
  catch (e) { console.log(`FEHLER ${name}: ${alsFehler(e).message}`); process.exitCode = 1; return false; }
};
try {
  const p = ladePolicy(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "config", "policy.json"));
  console.log(`OK     Regeldatei (Betriebsart: ${p.betriebsart}, ${Object.keys(p.seiten).length} Websites)`);
  const q = ausWindows(p.schluesselEintrag);
  await zeig("Seitenliste", async () => (await ladeZugaenge(p)).herkunft);
  if (process.argv.includes("--dialog")) {
    await zeig("Freigabefenster (bitte klicken, es wird nichts geaendert)", async () => "Antwort = " +
      await windowsDialog({ art: "schreiben", titel: "TEST des Freigabefensters", seite: "test", umgebung: "Staging", pfad: "/test.txt", details: ["Es wird nichts geaendert."], zeitfreigabe: 15 }));
  }
  if (process.argv.includes("--verbinden")) {
    for (const n of Object.keys(p.seiten)) await zeig(`Verbindung ${n}`, async () => {
      const s = await seite(p, n); const pw = await entschluessle(s.zugang.pw, q);
      return mitFtp(s.zugang, pw, false, {}, async (c) => `verschluesselt, Zertifikat gueltig, ${(await c.list(s.regel.wurzel)).length} Eintraege`);
    });
  } else await zeig("Passwoerter entschluesselbar", async () => {
    for (const n of Object.keys(p.seiten)) await entschluessle((await seite(p, n)).zugang.pw, q);
    return "alle";
  });
} catch (e) { console.log("FEHLER " + alsFehler(e).message); process.exitCode = 1; }
