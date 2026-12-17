import * as crypto from "crypto";
import * as path from "path";
import { execFile } from "child_process";
import { Fehler } from "./errors.js";

// Gleiches Verfahren wie im vorhandenen Server (ftpcrypt.ts): AES-256-GCM, Format v1:<iv>:<tag>:<daten>.
// Unterschiede: nur entschluesseln, keine Befehlszeile, KEINE Klartext-Schluessel oder -Passwoerter aus der Umgebung.
export type SchluesselQuelle = () => Promise<string>;

const READ_CRED_PS = `
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public class CredRd {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  public struct CRED { public int Flags; public int Type; public string TargetName; public string Comment; public long LastWritten; public int BlobSize; public IntPtr Blob; public int Persist; public int AttrCount; public IntPtr Attrs; public string Alias; public string User; }
  [DllImport("advapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool CredRead(string t, int type, int f, out IntPtr p);
  [DllImport("advapi32.dll")] static extern void CredFree(IntPtr p);
  public static string Read(string t) {
    IntPtr p; if (!CredRead(t, 1, 0, out p)) return null;
    try { CRED c = (CRED)Marshal.PtrToStructure(p, typeof(CRED)); return Marshal.PtrToStringUni(c.Blob, c.BlobSize/2); } finally { CredFree(p); }
  }
}
'@
$v=[CredRd]::Read($env:FTP_CRED_TARGET); if($null -eq $v){ exit 3 }; [Console]::Out.Write($v)`;

export const powershell = () =>
  path.win32.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");

export const ausWindows = (eintrag: string): SchluesselQuelle => () =>
  new Promise((ok, nein) => {
    execFile(powershell(), ["-NoProfile", "-NonInteractive", "-Command", READ_CRED_PS],
      { env: { ...process.env, FTP_CRED_TARGET: eintrag }, timeout: 20000, windowsHide: true },
      (e, out) => (e ? nein(new Fehler("SCHLUESSEL")) : ok(String(out).trim())));
  });

export async function entschluessle(token: string | undefined, quelle: SchluesselQuelle): Promise<string> {
  let key: Buffer;
  try { key = Buffer.from(await quelle(), "base64"); } catch { throw new Fehler("SCHLUESSEL"); }
  if (key.length !== 32) throw new Fehler("SCHLUESSEL");
  try {
    const p = (token ?? "").split(":");
    if (p.length !== 4 || p[0] !== "v1") throw new Error();
    const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p[1], "base64"), { authTagLength: 16 });
    d.setAuthTag(Buffer.from(p[2], "base64"));
    const klar = Buffer.concat([d.update(Buffer.from(p[3], "base64")), d.final()]).toString("utf8");
    if (/[\r\n\0]/.test(klar)) throw new Error();
    return klar;
  } catch { throw new Fehler("PASSWORT"); }
  finally { key.fill(0); }
}
