import { spawn } from "child_process";
import { powershell } from "./secrets.js";
import { sauber } from "./guard.js";

export interface Anfrage {
  art: "schreiben" | "loeschen" | "vertraulich";
  titel: string; seite: string; umgebung: "LIVE" | "Staging"; pfad: string; details: string[];
  zeitfreigabe: number; // Minuten; 0 = nur Einzelfreigabe moeglich
}
export type Antwort = "einmal" | "zeit" | "nein";
export type Freigeber = (a: Anfrage) => Promise<Antwort>;

// Eigenes Windows-Fenster. Die Entscheidung faellt ausserhalb von ChatGPT. Voreinstellung ist immer "Ablehnen".
const DIALOG_PS = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing
$a=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())) | ConvertFrom-Json
# Erstes Fenster wird wegen windowsHide sonst unsichtbar gestartet
$d=New-Object Windows.Forms.Form; $d.Opacity=0; $d.ShowInTaskbar=$false; $d.Show(); $d.Close()
$f=New-Object Windows.Forms.Form
$f.Text='ChatGPT-FTP: Freigabe'; $f.Width=680; $f.Height=440; $f.StartPosition='CenterScreen'; $f.TopMost=$true
$f.FormBorderStyle='FixedDialog'; $f.MaximizeBox=$false; $f.MinimizeBox=$false
$k=New-Object Windows.Forms.Label; $k.SetBounds(16,12,630,34); $k.Font=New-Object Drawing.Font('Segoe UI',13,[Drawing.FontStyle]::Bold)
$k.Text=$a.umgebung+': '+$a.titel; if($a.umgebung -eq 'LIVE'){$k.ForeColor=[Drawing.Color]::Firebrick}
$t=New-Object Windows.Forms.TextBox; $t.SetBounds(16,52,630,280); $t.Multiline=$true; $t.ReadOnly=$true; $t.ScrollBars='Vertical'; $t.TabStop=$false
$t.Font=New-Object Drawing.Font('Consolas',10); $t.Text=(@('Website: '+$a.seite,'Pfad:    '+$a.pfad,'')+@($a.details)) -join [Environment]::NewLine
$script:r='nein'
function Knopf($text,$x,$w,$wert){ $b=New-Object Windows.Forms.Button; $b.Text=$text; $b.SetBounds($x,346,$w,36); $b.Tag=$wert; $b.Add_Click({ $script:r=[string]$this.Tag; $f.Close() }); $f.Controls.Add($b); $b }
$n=Knopf 'Ablehnen' 16 130 'nein'
$e=Knopf 'Nur dieses Mal' 330 140 'einmal'
if($a.zeitfreigabe -gt 0){ $z=Knopf ('Website '+$a.zeitfreigabe+' Min. freigeben') 478 168 'zeit' }
$f.Controls.Add($k); $f.Controls.Add($t); $f.CancelButton=$n; $f.AcceptButton=$n; $f.ActiveControl=$n; $f.Add_Shown({ $f.Activate() })
$u=New-Object Windows.Forms.Timer; $u.Interval=120000; $u.Add_Tick({ $script:r='nein'; $f.Close() }); $u.Start()
[void]$f.ShowDialog(); [Console]::Out.Write($script:r)`;
export const DIALOG_SKRIPT = DIALOG_PS;

export const windowsDialog: Freigeber = (a) =>
  new Promise((ok) => {
    const s = { ...a, titel: sauber(a.titel, 80), seite: sauber(a.seite, 60), pfad: sauber(a.pfad, 500), details: a.details.map((d) => sauber(d, 200)) };
    let aus = ""; let fertig = false;
    const ende = (w: Antwort) => { if (!fertig) { fertig = true; ok(w); } };
    try {
      const p = spawn(powershell(), ["-NoProfile", "-STA", "-Command", DIALOG_PS], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
      const t = setTimeout(() => { p.kill(); ende("nein"); }, 130000);
      p.stdout.on("data", (d) => { aus += String(d); });
      p.on("error", () => { clearTimeout(t); ende("nein"); });
      p.on("close", (code) => { clearTimeout(t); const w = aus.trim(); ende(code === 0 && (w === "einmal" || (w === "zeit" && a.zeitfreigabe > 0)) ? (w as Antwort) : "nein"); });
      p.stdin.on("error", () => ende("nein"));
      p.stdin.end(Buffer.from(JSON.stringify(s), "utf8").toString("base64"));
    } catch { ende("nein"); }
  });
