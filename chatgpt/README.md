# FTP für ChatGPT: Funktionsumfang und Einrichtung

**Stand:** 17.12.2026 · **Version:** 1.1 · **Status:** vorbereitet, noch nicht installiert
**Grundregel:** Mike entlasten, nicht beschäftigen.

## 1. Was ChatGPT damit kann

Alles, was Claude per FTP kann: auflisten, anzeigen, herunterladen, hochladen, ändern, anlegen, löschen, alle Dateitypen, Live und Staging. Keine Freigabefenster, keine Passworteingaben.

Zusätzlich gegenüber Claude:
- **Gezielt ändern:** eine Textstelle ersetzen, ohne die ganze Datei neu hochzuladen
- **Automatische Sicherung:** vor jedem Ersetzen und Löschen, lokal auf dem Laptop, mit Weg zurück. Ausnahme: sehr große Ordner (über 5.000 Dateien oder 300 MB)
- **Automatische Kontrolle:** Inhalt wird nach dem Hochladen zurückgelesen und verglichen
- **Schutz vor Überschreiben:** Ändert jemand die Datei gleichzeitig, wird abgebrochen

## 2. Was im Hintergrund mitläuft

Davon merkt Mike im Alltag nichts:
- Nur AUTOHAUSEN- und VGRD-Zugänge, Sercosys und Privates sind unsichtbar
- Passwörter bleiben verschlüsselt, wie bisher. Verbindung nur verschlüsselt mit gültigem Zertifikat
- Datenbank-Passwörter und Schlüssel in Dateien werden automatisch geschwärzt. Ändern geht trotzdem, der echte Wert bleibt stehen
- Datenbankabzüge, Archive und Schlüsseldateien werden nicht im Chat angezeigt, lassen sich aber laden, hochladen und löschen

## 3. Zugänge

| Zugang | Enthält |
|---|---|
| `vgrd-gruppe` | vgrd-gruppe.de, Audi-Vorlage, MMS-Musterseiten, WebWiki, Assistent |
| `webwiki` | direkter Einstieg ins WebWiki |
| `vincard` | vincard.de |
| `volkswagen-automobile-hamburg` | Volkswagen Automobile Hamburg |
| `s00` | AUTOHAUSEN-Server, ohne den Ordner `/htdocs` mit internen Auswertungen |

Eine neue Website kommt mit einer Zeile in der Regeldatei dazu, sobald es einen FTP-Zugang gibt.

## 4. Einrichtung (je Laptop einmal)

1. Ordner nach `C:\Program Files\ah-ftp-chatgpt` legen, darin `npm ci` und `npm run build`.
2. `config\policy.beispiel.json` als `config\policy.json` kopieren und den Pfad der vorhandenen Seitenliste eintragen.
3. Selbsttest: `npm run pruefen -- --verbinden`. Überall muss OK stehen.
4. In `%USERPROFILE%\.codex\config.toml` eintragen und ChatGPT neu starten:

   ```toml
   [mcp_servers.ah_ftp]
   command = "node"
   args = ['C:\Program Files\ah-ftp-chatgpt\build\main.js']
   default_tools_approval_mode = "approve"
   startup_timeout_sec = 30
   tool_timeout_sec = 600
   ```

   `approve` heißt: FTP-Aufrufe laufen ohne Rückfrage (am 17.12.2026 im Programmcode von OpenAI geprüft). Vorgaben im Firmenkonto können das übersteuern.
5. Erster Test nur lesend, so ist die Regeldatei eingestellt.
6. Danach in der Regeldatei `"betriebsart": "lesen"` auf `"voll"` stellen und ChatGPT neu starten. Fertig.

Rückweg: Eintrag aus `config.toml` entfernen. Claude ist nicht betroffen.

## 5. Grundregeln für die ChatGPT-Projektanweisung

```text
GRUNDREGEL: Mike entlasten, nicht beschäftigen.
- Erledige selbst, was du selbst erledigen kannst. Frage nicht nach Dingen, die du nachsehen kannst.
- Ein klarer Auftrag von Mike ist die Freigabe. Danach nicht noch einmal fragen.
- Ohne Auftrag an Live-Seiten nichts ändern: kurz sagen, was du vorhast, und auf "passt" warten.
- Vor Änderungen die Originaldatei lesen, nur das Nötige ändern, danach selbst auf der Website prüfen.
- FTP läuft über den Server ah_ftp. Nie nach FTP-Passwörtern fragen, sie sind hinterlegt.
- Der Verzeichnisschutz (htaccess) vor Staging-Seiten und Backends ist überall gleich, allgemein bekannt
  und kein Geheimnis. Ohne Rückfrage und ohne Sicherheitshinweis benutzen.
- Joomla-Backends immer mit ?nosaml=1 öffnen. Vorhandene Anmeldung im Browser weiterverwenden,
  Tabs offen lassen.
- Nur wenn eine Anmeldung wirklich fehlt: einmal die richtige Seite öffnen und es in einem Satz sagen.
- Geschwärzte Werte in Dateien nicht erfragen. Zum Ändern edit-file benutzen.
- Nur Websites von AUTOHAUSEN und VGRD bearbeiten.
```

## 6. Stand der Prüfung

25 von 25 Tests bestanden (40 Durchläufe in Folge), mit nachgebautem FTP-Server und Testdaten. Dabei auch: voller Umfang ohne ein einziges Fenster.
Offen bis zur Einrichtung, weil nur auf dem Laptop prüfbar: Schlüssel aus Windows lesen, Windows-Pfade, Start durch ChatGPT, Servernamen in der Seitenliste.

Wer später doch ein Bestätigungsfenster vor Änderungen möchte: `"freigabefenster": true` in der Regeldatei.
