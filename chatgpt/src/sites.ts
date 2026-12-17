import * as fs from "fs";
import * as path from "path";
import { z } from "zod";
import { Fehler } from "./errors.js";
import type { Policy, SeitenRegel } from "./policy.js";

const Eintrag = z.object({ host: z.string(), port: z.number().int().optional(), user: z.string(), timeout: z.number().optional(), blocked: z.boolean().optional(), pw: z.string().optional() });
export type Zugang = z.infer<typeof Eintrag>;

async function lies(datei: string): Promise<string> {
  return Promise.race([
    fs.promises.readFile(datei, "utf8"),
    new Promise<never>((_o, n) => setTimeout(() => n(new Error()), 5000).unref()),
  ]);
}
/** Liest die vorhandene Liste und behaelt NUR die freigegebenen Seiten. Alles andere wird sofort verworfen. */
export async function ladeZugaenge(p: Policy): Promise<{ zugaenge: Record<string, Zugang>; herkunft: "zentral" | "lokale Kopie" }> {
  const kopie = path.join(p.datenordner, "seiten.cache.json");
  const erlaubt = new Set(Object.values(p.seiten).map((s) => s.quelle));
  const filter = (text: string) => {
    const roh = JSON.parse(text.replace(/^\uFEFF/, ""))?.sites ?? {};
    const aus: Record<string, Zugang> = {};
    for (const k of erlaubt) {
      const r = Object.prototype.hasOwnProperty.call(roh, k) ? Eintrag.safeParse(roh[k]) : undefined;
      if (r?.success && !r.data.blocked) aus[k] = r.data;
    }
    return aus;
  };
  try {
    const zugaenge = filter(await lies(p.seitenliste));
    try {
      fs.mkdirSync(p.datenordner, { recursive: true });
      fs.writeFileSync(kopie, JSON.stringify({ sites: zugaenge }), { mode: 0o600 }); // nur freigegebene, Passwort weiter verschluesselt
    } catch { /* Kopie ist nur Zusatz */ }
    return { zugaenge, herkunft: "zentral" };
  } catch {
    try { return { zugaenge: filter(fs.readFileSync(kopie, "utf8")), herkunft: "lokale Kopie" }; }
    catch { throw new Fehler("LISTE"); }
  }
}
export async function seite(p: Policy, name: string): Promise<{ name: string; regel: SeitenRegel; zugang: Zugang }> {
  const k = String(name).trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(p.seiten, k)) throw new Fehler("SEITE");
  const regel = p.seiten[k];
  const zugang = (await ladeZugaenge(p)).zugaenge[regel.quelle];
  if (!zugang) throw new Fehler("SEITE");
  if (!p.erlaubteServer.includes(zugang.host.toLowerCase())) throw new Fehler("HOST");
  return { name: k, regel, zugang };
}
