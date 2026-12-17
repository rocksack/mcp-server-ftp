import * as posix from "path/posix";
import { Fehler } from "./errors.js";

/** Prueft einen Pfad ab der Wurzel der Website. Ergebnis: normalisiert, immer mit fuehrendem /. */
export function pruefePfad(p: string): string {
  if (typeof p !== "string" || p.length === 0 || p.length > 1000) throw new Fehler("PFAD");
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f\\]/.test(p) || !p.startsWith("/")) throw new Fehler("PFAD");
  const teile = p.split("/").filter((t) => t !== "");
  if (teile.some((t) => t === ".." || t === "." || t !== t.trim())) throw new Fehler("PFAD");
  return "/" + teile.join("/");
}
export const aufServer = (wurzel: string, p: string) => (wurzel === "/" ? p : p === "/" ? wurzel : wurzel + p);

export type Klasse = "normal" | "vertraulich" | "nie";

const NIE_ENDUNG = /\.(jpa|jps|j\d\d|zip|gz|tgz|tar|bz2|xz|7z|rar|sql|sqlite3?|db|mdb|key|pem|p12|pfx|ppk|jks|kdbx|crt|cer)$/i;
const NIE_NAME = /^(\.htpasswd.*|\.htgroup|id_(rsa|dsa|ecdsa|ed25519).*|\.netrc|\.pgpass|serverkey\.php)$/i;
const VERTR_ENDUNG = /\.(log|csv|xlsx?|ods|eml|msg|mbox|env|bak|old|orig|save|swp|backup)$/i;
const VERTR_NAME = /^(configuration.*|\.env.*|\.ftpconfig|sftp-config\.json|auth\.json|wp-config.*|.*(secret|credential|passwor[dt]|kennwor|zugangsdaten).*\.(php|json|ini|ya?ml|txt|md|xml))$/i;
const KONFIG_NAME = /^(config|settings|local|connection|database|db|keys?|tokens?)([._-].*)?\.(php|json|ini|ya?ml|inc)$/i;
const CODE_ORDNER = /\/(plugins|components|modules|templates|libraries|layouts|media|vendor|language)\//i;
const VERTR_ORDNER = /\/(logs?|backups?|errors|tmp|temp|cache|sessions?|attachments?|uploads|private|privat|secrets?|\.git|\.svn|\.ssh|(com|plg|pkg)_[a-z_]*akeeba[a-z_]*|_db)\//i;

/** Einstufung nur nach Name und Ort, bevor irgendetwas geladen wird. */
export function einstufen(p: string): Klasse {
  const name = posix.basename(p);
  if (NIE_ENDUNG.test(name) || NIE_NAME.test(name) || /\.(sql|jpa|key|pem)\b/i.test(name)) return "nie";
  if (VERTR_ENDUNG.test(name) || VERTR_NAME.test(name) || /(^|[._-])(bak|backup|dump)([._-]|$)/i.test(name)) return "vertraulich";
  const ordner = posix.dirname(p) + "/";
  if (VERTR_ORDNER.test(ordner)) return "vertraulich";
  if (KONFIG_NAME.test(name) && !CODE_ORDNER.test(ordner)) return "vertraulich";
  return "normal";
}

export const MARKE = "[GESCHWAERZT]";
const NAMEN = "(?:[\\w-]{0,40}(?:passwor[dt]|passwd|passphrase|pwd|kennwort|secret|api[_-]?key|apikey|access[_-]?key|private[_-]?key|auth[_-]?key|token|credentials?|client[_-]?secret|licen[sc]e[_-]?key|lizenzschluessel|(?:smtp|ftp|db|mail|user|admin|root)[_-]?pass)[\\w-]{0,40}|pass|salt)";
// Name, Trenner, Wert in Anfuehrungszeichen (PHP-, JS-, JSON-, INI-, XML-Schreibweise) bzw. INI/ENV ohne Anfuehrungszeichen
const MIT_AZ = new RegExp(`((?:["'$>:\\[\\s,{(;]|^)${NAMEN}["'\\]]{0,3}\\s*(?:=>|=|:|,)\\s*)(["'])((?:\\\\.|(?!\\2)[^\\\\\\r\\n]){4,})\\2`, "gim");
const OHNE_AZ = new RegExp(`^(\\s*(?:export\\s+)?${NAMEN}\\s*[=:]\\s*)([^\\s"'#;<>{}()$]{6,})\\s*$`, "gim");
const XML = new RegExp(`(<(${NAMEN})(?:\\s[^>]{0,300})?>)([^<\\s]{4,})(</\\2>)`, "gi");
const FESTE: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g, /\bAIza[A-Za-z0-9_-]{30,}/g, /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bAKIA[A-Z0-9]{16}\b/g, /\bxox[abposr]-[A-Za-z0-9-]{10,}/g, /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /\$(?:2[aby]|argon2(?:id|i|d)?|5|6|apr1)\$[A-Za-z0-9./$=,+-]{20,}/g,
];
const URL_LOGIN = /\b([a-z][a-z0-9+.-]*:\/\/)([^\s:@/"'<>]+):([^\s@/"'<>]+)@/gi;
const BEARER = /\b(Authorization\s*[:=]\s*["']?\s*(?:Bearer|Basic)\s+)([A-Za-z0-9._~+/=-]{8,})/gi;

/** Uebersetzungstexte wie PASSWORD="Das Passwort" sind keine Geheimnisse. */
const istHarmlos = (wert: string) =>
  /\s/.test(wert) || /^[A-ZÄÖÜ][a-zäöüß]+[.:!?]?$/.test(wert) || /^(COM|PLG|MOD|TPL|JGLOBAL|JLIB|JFIELD)_[A-Z0-9_]+$/.test(wert) ||
  /^(password|passwort|text|hidden|true|false|null|none|string|required|username|token|secret|current-password|new-password|off)$/i.test(wert) ||
  /^[#.][\w-]+$/.test(wert) || /^\$\{?\w+\}?$/.test(wert) || wert === MARKE;

/** strenge = Datei ist als vertraulich eingestuft: dort gilt keine Ausnahme fuer harmlos wirkende Werte. */
export function schwaerze(text: string, streng = false): { text: string; anzahl: number } {
  let n = 0;
  const ok = (w: string) => (streng ? w === MARKE : istHarmlos(w));
  for (const r of FESTE) text = text.replace(r, () => { n++; return MARKE; });
  text = text.replace(URL_LOGIN, (_m, a) => { n++; return `${a}${MARKE}@`; });
  text = text.replace(BEARER, (_m, a) => { n++; return a + MARKE; });
  text = text.replace(MIT_AZ, (m, a, q, w) => { if (ok(w)) return m; n++; return `${a}${q}${MARKE}${q}`; });
  text = text.replace(XML, (m, a, _b, w, z) => { if (ok(w)) return m; n++; return a + MARKE + z; });
  text = text.replace(OHNE_AZ, (m, a, w) => { if (ok(w)) return m; n++; return a + MARKE; });
  if (streng) {
    // Konfigurationsdateien: auch Datenbank, Konto und Server nicht zeigen
    text = text.replace(/((?:\$|["'])(?:user|username|db|database|host|dbprefix|smtpuser|smtphost|mailfrom|ftp_user|ftp_host|login)["']?\s*(?:=>|=|:)\s*)(["'])([^"'\r\n]+)\2/gim,
      (m, a, q, w) => { if (w === MARKE) return m; n++; return `${a}${q}${MARKE}${q}`; });
  }
  return { text, anzahl: n };
}
export const istText = (b: Buffer) => {
  if (b.includes(0)) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(b); return true; } catch { return false; }
};
/** Fuer Dialog und Protokoll: keine Steuer- oder Richtungszeichen, begrenzte Laenge. */
export const sauber = (s: string, max = 300) =>
  // eslint-disable-next-line no-control-regex
  schwaerze(s.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "?")).text.slice(0, max);
