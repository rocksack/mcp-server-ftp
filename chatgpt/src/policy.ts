import * as fs from "fs";
import * as path from "path";
import { z } from "zod";
import { Fehler } from "./errors.js";

const SeiteRegel = z.strictObject({
  quelle: z.string().regex(/^[a-z0-9-]+$/),        // Name in der vorhandenen Seitenliste
  wurzel: z.string().regex(/^\/([A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*)?$/).default("/"),
  beschreibung: z.string().max(120).default(""),
  gesperrt: z.array(z.string().startsWith("/")).default([]), // Ordner, die ChatGPT gar nicht sieht
  staging: z.array(z.string().startsWith("/")).default([]), // Pfade (ab wurzel), die keine Live-Seite sind
});
const PolicySchema = z.strictObject({
  version: z.literal(1),
  betriebsart: z.enum(["lesen", "voll"]),
  seitenliste: z.string().min(3),
  erlaubteServer: z.array(z.string().regex(/^[a-z0-9.-]+$/)).min(1),
  schluesselEintrag: z.string().min(1).default("claude-ftp-key"),
  datenordner: z.string().min(3),     // Protokoll, lokale Kopie der erlaubten Seiten, Sicherungen
  arbeitsordner: z.string().min(3),   // lokaler Bereich fuer download-file-to-path / upload-file-from-path
  freigabefenster: z.boolean().default(false), // true = Windows-Fenster vor jeder Aenderung
  freigabeMinuten: z.number().int().min(0).max(30).default(15),
  seiten: z.record(z.string().regex(/^[a-z0-9-]+$/), SeiteRegel),
});
export type Policy = z.infer<typeof PolicySchema>;
export type SeitenRegel = z.infer<typeof SeiteRegel>;

const ersetze = (s: string) =>
  s.replace(/%(LOCALAPPDATA|USERPROFILE)%/g, (_m, n: string) => {
    const v = process.env[n];
    if (!v) throw new Fehler("POLICY");
    return v;
  });

export function pruefePolicy(roh: unknown): Policy {
  const r = PolicySchema.safeParse(roh);
  if (!r.success || Object.keys(r.data.seiten).length === 0) throw new Fehler("POLICY");
  const p = r.data;
  p.seitenliste = ersetze(p.seitenliste); p.datenordner = ersetze(p.datenordner); p.arbeitsordner = ersetze(p.arbeitsordner);
  if (!path.isAbsolute(p.datenordner) || !path.isAbsolute(p.arbeitsordner)) throw new Fehler("POLICY");
  return p;
}
export function ladePolicy(datei: string): Policy {
  try { return pruefePolicy(JSON.parse(fs.readFileSync(datei, "utf8").replace(/^\uFEFF/, ""))); }
  catch { throw new Fehler("POLICY"); }
}
