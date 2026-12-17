// Nur diese Texte verlassen den Server. Rohe Fehlermeldungen (Server, Konto, Pfad der Liste) nie weitergeben.
export const TEXTE = {
  POLICY: "Regeldatei fehlt oder ist ungueltig. Der Server bleibt gesperrt.",
  SEITE: "Diese Website ist fuer ChatGPT nicht freigegeben. Erlaubte Namen: list-sites.",
  GESPERRT: "Dieser Ordner ist fuer ChatGPT nicht freigegeben.",
  PFAD: "Pfad nicht erlaubt. Bitte absoluten Pfad mit / angeben, ohne .., \\ und Steuerzeichen.",
  WURZEL: "Das Hauptverzeichnis der Website kann nicht geloescht oder ueberschrieben werden.",
  LISTE: "Seitenliste nicht erreichbar und keine lokale Kopie vorhanden.",
  SCHLUESSEL: "FTP-Schluessel in der Windows-Anmeldeinformationsverwaltung nicht lesbar.",
  PASSWORT: "Passwort dieser Website konnte nicht entschluesselt werden.",
  HOST: "Der hinterlegte Server gehoert nicht zu den erlaubten Servern.",
  TLS: "Keine sichere Verbindung: Verschluesselung oder Zertifikat nicht in Ordnung. Abgebrochen, kein Login gesendet.",
  LOGIN: "Anmeldung am FTP-Server abgelehnt.",
  FEHLT: "Datei oder Ordner nicht gefunden oder kein Zugriff.",
  NETZ: "Verbindung zum FTP-Server fehlgeschlagen oder Zeitlimit erreicht.",
  NURLESEN: "Der Server laeuft im Lesebetrieb. Aendern ist abgeschaltet.",
  ABGELEHNT: "Nicht freigegeben. Es wurde nichts geaendert und nichts uebertragen.",
  NIE: "Der Inhalt dieser Datei geht nie an das KI-Modell (Sicherung, Schluessel, Kennwortdatei oder Datenbankabzug). Verschieben auf den Laptop geht mit download-file-to-path.",
  BINAER: "Keine Textdatei. Bitte download-file-to-path verwenden.",
  GROSS: "Datei zu gross fuer die Anzeige. Bitte download-file-to-path verwenden.",
  GESCHWAERZT: "Der Text enthaelt geschwaerzte Stellen und wuerde echte Werte zerstoeren. Bitte edit-file verwenden.",
  LOKAL: "Lokaler Pfad nicht erlaubt. Erlaubt sind der eingestellte lokale Bereich und der Sicherungsordner als Quelle.",
  LOKALFEHLT: "Lokale Datei nicht gefunden.",
  LOKALDA: "Lokale Datei existiert schon. Bitte anderen Namen waehlen.",
  TREFFER: "Der zu ersetzende Text muss genau einmal in der Datei vorkommen.",
  GEAENDERT: "Die Datei wurde seit der Freigabe veraendert. Nichts ueberschrieben, bitte neu pruefen.",
  SICHERUNG: "Sicherung der bisherigen Fassung fehlgeschlagen. Nichts geaendert.",
  PRUEFUNG: "Uebertragung unvollstaendig: Inhalt auf dem Server weicht ab. Sicherung der alten Fassung liegt lokal.",
  INTERN: "Interner Fehler. Es wurden keine Einzelheiten ausgegeben.",
} as const;
export type Code = keyof typeof TEXTE;
export class Fehler extends Error {
  constructor(readonly code: Code) { super(TEXTE[code]); }
}
/** Uebersetzt beliebige Fehler in einen festen Code. Der Originaltext geht verloren, das ist Absicht. */
export function alsFehler(e: unknown): Fehler {
  if (e instanceof Fehler) return e;
  const x = e as { code?: unknown; name?: string } | undefined;
  const c = x?.code;
  if (c === 530 || c === 430 || c === 331 || c === 332) return new Fehler("LOGIN");
  if (c === 550 || c === 450 || c === 553) return new Fehler("FEHLT");
  if (typeof c === "string") {
    if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO|ISSUER/.test(c)) return new Fehler("TLS");
    if (/^E(CONN|TIMEDOUT|HOST|NET|PIPE|AI_)|^ENOTFOUND/.test(c)) return new Fehler("NETZ");
  }
  if (typeof c === "number") return new Fehler("NETZ");
  if (e instanceof Error && /timeout|closed|data connection/i.test(e.message)) return new Fehler("NETZ");
  return new Fehler("INTERN");
}
