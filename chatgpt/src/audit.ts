import * as fs from "fs";
import * as path from "path";
import { sauber } from "./guard.js";
export interface Protokoll { (e: { werkzeug: string; seite?: string; pfad?: string; ergebnis: string; freigabe?: string; bytes?: number }): void }
/** Protokoll ohne Inhalte, Konten, Server oder Passwoerter. */
export const protokoll = (ordner: string): Protokoll => (e) => {
  try {
    const d = path.join(ordner, "protokoll"); fs.mkdirSync(d, { recursive: true });
    const zeit = new Date().toISOString();
    const zeile = { zeit, werkzeug: e.werkzeug, seite: e.seite && sauber(e.seite, 60), pfad: e.pfad && sauber(e.pfad, 300), ergebnis: e.ergebnis, freigabe: e.freigabe, bytes: e.bytes };
    fs.appendFileSync(path.join(d, zeit.slice(0, 7) + ".jsonl"), JSON.stringify(zeile) + "\n", { mode: 0o600 });
  } catch { /* Protokoll darf den Betrieb nicht stoppen */ }
};
