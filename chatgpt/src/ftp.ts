import { Client } from "basic-ftp";
import { Writable } from "stream";
import { Fehler, alsFehler } from "./errors.js";
import type { Zugang } from "./sites.js";

const LESEN = new Set(["AUTH", "USER", "PASS", "PBSZ", "PROT", "FEAT", "OPTS", "TYPE", "STRU", "PWD", "CWD", "CDUP", "EPSV", "PASV", "LIST", "MLSD", "RETR", "SIZE", "MDTM", "QUIT", "NOOP"]);
const SCHREIBEN = new Set(["STOR", "MKD", "DELE", "RMD"]);

export interface TlsZusatz { ca?: string | Buffer } // nur fuer Tests mit eigener Zertifizierungsstelle

/** schreiben=true wird ausschliesslich nach erteilter Freigabe uebergeben (siehe server.ts). */
export async function mitFtp<T>(z: Zugang, passwort: string, schreiben: boolean, tls: TlsZusatz, fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client(Math.min(z.timeout ?? 60000, 120000));
  c.ftp.verbose = false;
  // Zweite Sperre auf Protokollebene: ohne Freigabe verlaesst kein schreibender Befehl den Rechner.
  const send = c.ftp.send.bind(c.ftp);
  c.ftp.send = (befehl: string) => {
    const wort = befehl.split(" ", 1)[0].toUpperCase();
    if (/[\r\n\0]/.test(befehl) || !(LESEN.has(wort) || (schreiben && SCHREIBEN.has(wort)))) throw new Fehler("NURLESEN");
    if ((wort === "USER" || wort === "PASS") && !c.ftp.hasTLS) throw new Fehler("TLS");
    send(befehl);
  };
  try {
    try {
      await c.connect(z.host, z.port ?? 21);
      try {
        await c.useTLS({ host: z.host, servername: z.host, minVersion: "TLSv1.2", rejectUnauthorized: true, ...(tls.ca ? { ca: tls.ca } : {}) });
      } catch { throw new Fehler("TLS"); }
      await c.login(z.user, passwort);
      await c.useDefaultSettings();
      try { await c.send("PROT P"); } catch { throw new Fehler("TLS"); } // Datenkanal muss ebenfalls verschluesselt sein
    } catch (e) { throw alsFehler(e); }
    return await fn(c);
  } catch (e) { throw alsFehler(e); }
  finally { c.close(); }
}
export async function lade(c: Client, pfad: string, max: number): Promise<Buffer> {
  const teile: Buffer[] = []; let n = 0;
  const ziel = new Writable({
    write(ch, _e, cb) { n += ch.length; if (n > max) return cb(new Fehler("GROSS")); teile.push(Buffer.from(ch)); cb(); },
  });
  try { await c.downloadTo(ziel, pfad); } catch (e) { if (n > max) throw new Fehler("GROSS"); throw e; }
  return Buffer.concat(teile);
}
