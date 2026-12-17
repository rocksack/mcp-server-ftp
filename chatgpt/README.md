# FTP für ChatGPT: Konzept, Umsetzung, Tests, Einrichtung

**Stand:** 17.12.2026 · **Version:** 1.0 · **Status: vorbereitet, nirgends installiert, nicht freigeschaltet**
Produktive Anbindung erst nach gesonderter Freigabe durch AUTOHAUSEN.

## 1. Ziel

ChatGPT bekommt denselben FTP-Funktionsumfang wie bisher Claude: anzeigen, laden, hochladen, ändern, anlegen, löschen, alle Dateitypen. Die Grenzen liegen nicht bei den Funktionen, sondern bei Kunden, Freigabe und Geheimnissen.

Es ist ein eigener Server in einem eigenen Ordner. Am vorhandenen Server für Claude ist keine Zeile geändert.

## 2. Sicherheits- und Berechtigungskonzept

| Schutz | So funktioniert es |
|---|---|
| **Kundengrenze** | Feste Erlaubnisliste. Alle anderen Einträge der Seitenliste werden sofort verworfen, sind unsichtbar und nicht aufrufbar |
| **Servergrenze** | Verbindung nur zu den Servern s01 bis s04 von AUTOHAUSEN |
| **Betriebsart `lesen`** | Für den ersten Verbindungstest. Änderungswerkzeuge existieren dann nicht, Vertrauliches bleibt zu |
| **Betriebsart `voll`** | Voller Umfang, jede Änderung braucht eine Freigabe |
| **Freigabe** | Eigenes Windows-Fenster mit Website, LIVE oder Staging, Pfad und Änderung. Voreinstellung „Ablehnen“. Keine Antwort nach 2 Minuten heißt Ablehnen |
| **Zeitfreigabe** | Auf Wunsch 15 Minuten Schreiben für eine Website und Umgebung. Gilt nie für Löschen, Vertrauliches, `.htaccess`, `index.php` und ähnliche Steuerdateien |
| **Sicherung** | Vor jedem Ersetzen und Löschen wird die alte Fassung auf dem Laptop gesichert. Ist ein Ordner dafür zu groß (über 5.000 Dateien oder 300 MB), steht „OHNE SICHERUNG“ im Fenster |
| **Kontrolle** | Hat sich die Datei seit der Freigabe geändert, wird abgebrochen. Nach dem Schreiben wird der Inhalt zurückgelesen und verglichen |
| **Verschlüsselung** | Nur TLS ab 1.2 mit gültigem Zertifikat und passendem Namen, auch für den Datenkanal. Sonst Abbruch, bevor Konto oder Passwort gesendet werden |
| **Zweite Sperre** | Ohne Freigabe blockiert der Server schreibende FTP-Befehle selbst bei einem Programmfehler |
| **Passwörter** | Unverändert: verschlüsselte Seitenliste, Schlüssel in der Windows-Anmeldeinformationsverwaltung. Klartext aus Umgebungsvariablen wird nicht angenommen |
| **Protokoll und Fehler** | Nur Zeit, Werkzeug, Website, Pfad, Ergebnis. Fehlertexte sind fest vorgegeben, ohne Konto, Server oder Rohmeldung |

### Umgang mit vertraulichen Dateien

| Stufe | Beispiele | Verhalten |
|---|---|---|
| normal | Plugins, Templates, CSS, XML | Anzeige, erkannte Geheimnisse werden geschwärzt |
| vertraulich | `configuration.php`, `.env`, Protokolle, Sicherungsordner, CSV/Excel | Anzeige nur nach Freigabe im Fenster, danach geschwärzt |
| nie an das Modell | Datenbankabzüge, Archive, Schlüssel, `.htpasswd` | kein Anzeigen. Laden auf den Laptop, Hochladen und Löschen gehen mit Freigabe |

Geschwärzte Dateien lassen sich trotzdem ändern: `edit-file` ersetzt eine Textstelle im Original, die echten Werte bleiben stehen. Ein Text mit Schwärzungen wird beim Hochladen abgewiesen.

## 3. Änderungen gegenüber dem Claude-Server

- Neu: `edit-file`, zeilenweises Anzeigen, Freigabefenster, Sicherung, Schwärzung, Selbsttest
- Enger: lokale Dateien nur aus dem Arbeitsordner `Dokumente\ChatGPT-FTP` (als Quelle auch der Sicherungsordner). Der Claude-Server darf überall hin
- Enger: Umbenennen per FTP bleibt wie bisher nicht vorhanden
- Dateigrenzen: Anzeige bis 1 MB, Übertragung bis 300 MB
- Bausteine aktuell: MCP-SDK 1.32.2, `basic-ftp` 6.2.6, `zod` 4.6.7, keine bekannten Sicherheitsmeldungen (`npm audit`, 17.12.2026)

## 4. Websites (Abgleich 17.12.2026: 33 Zugänge vorhanden)

| Freigegeben vorgeschlagen | Enthält |
|---|---|
| `vgrd-gruppe` | vgrd-gruppe.de, dazu im selben Konto Audi-Vorlage, MMS-Musterseiten, WebWiki, Assistent |
| `webwiki` | direkter Einstieg ins WebWiki. Ersetzt den alten, defekten Zugang |
| `vincard` | vincard.de |
| `volkswagen-automobile-hamburg` | Volkswagen Automobile Hamburg |

Nicht freigegeben: `s00` (AUTOHAUSEN-Server mit internen Unterlagen, keine Kundenseite) und alle übrigen 28 Zugänge. Für die anderen VGRD-Websites gibt es in der Liste keinen FTP-Zugang. Neue Websites brauchen einen Eintrag in der Regeldatei.

## 5. Testergebnisse

22 von 22 Tests bestanden, gegen einen nachgebauten FTP-Server mit erfundenen Geheimnissen. Kein Zugriff auf echte Websites mit dem neuen Server.

| Bereich | Geprüft |
|---|---|
| Grenzen | fremde und gesperrte Websites, umgebogener Server, Pfadausbruch, eingeschleuste FTP-Befehle, lokale Verknüpfungen nach außen |
| Verschlüsselung | Klartext-Server, falscher Name, abgelaufenes und selbst erstelltes Zertifikat, ungeschützter Datenkanal, abgeschaltete Prüfung per Umgebungsvariable |
| Lesebetrieb | keine Änderungswerkzeuge, kein schreibender Befehl am Server angekommen |
| Freigabe | Ablehnung, Absturz des Fensters, unbekannte Antwort, Grenzen der Zeitfreigabe |
| Voller Umfang | anlegen, hochladen (3 MB binär), ändern, laden, löschen, Ordner löschen, Wiederherstellen aus der Sicherung |
| Geheimnisse | Schwärzung in 13 Schreibweisen, Tarnnamen, kein Testgeheimnis in Antworten, Fenstern und Protokollen |
| Störung | bösartig gebaute Dateien, zwischenzeitliche Änderung auf dem Server, falscher Schlüssel, falsches Passwort |

Unterwegs gefunden und behoben: eine nicht erkannte Schreibweise (`smtp_pass`) und eine Schwärzung, die bei bösartigen Dateien fast eine Minute brauchte.

Zusätzlich am 17.12.2026 geprüft: s00 bis s04 bieten verschlüsseltes FTP mit gültigem Zertifikat (nur Verbindungsaufbau, ohne Anmeldung). Schwärzung mit 471 Dateien des echten SAML-Pakets: in 20 Dateien wurde etwas geschwärzt, teils harmlose Stellen.

**Noch nicht geprüft, geht nur auf den Laptops:** Freigabefenster (nur Syntax geprüft), Lesen des Schlüssels aus Windows mit dieser Variante, Windows-Pfade, Start durch ChatGPT, ob die Seitenliste die Servernamen s01 bis s04 verwendet.

## 6. Restrisiken

| Risiko | Stufe | Gegenmaßnahme |
|---|---|---|
| ChatGPT kann auf dem Laptop eigene Befehle ausführen oder den Bildschirm bedienen. Damit könnte es den Server umgehen, den Schlüssel lesen oder selbst auf „freigeben“ klicken | **mittel bis hoch** | Befehlsausführung nur mit Rückfrage, Bildschirmsteuerung aus. Sauberste Lösung: eigenes Windows-Konto für ChatGPT mit eigener Liste und eigenem Schlüssel |
| Schwärzung arbeitet mit Mustern und erkennt nicht alles. Personenbezogene Daten erkennt sie nicht | mittel | Vertrauliche Dateien nur nach Freigabe, im Zweifel ablehnen |
| Sicherungen und Arbeitsordner liegen unverschlüsselt auf dem Laptop | gering | Festplattenverschlüsselung, gelegentlich aufräumen |
| Zeitfreigabe erlaubt 15 Minuten Schreiben ohne weitere Rückfrage | gering | Auf 0 stellen, dann immer einzeln |

## 7. Einrichtung, je Laptop gleich (Lap Büro, danach Lap OG)

**Voraussetzungen:** Freigabe durch AUTOHAUSEN, Node.js ab Version 20, ChatGPT-Desktop-App, NAS erreichbar, vorhandener FTP-Schlüssel in Windows (durch die bisherige Einrichtung).

1. **Programm ablegen:** Inhalt dieses Ordners nach `C:\Program Files\ah-ftp-chatgpt`. Dort kann ihn ein normales Programm nicht verändern. Dann im Ordner: `npm ci`, `npm run build`.
2. **Regeldatei:** `config\policy.beispiel.json` als `config\policy.json` kopieren, Pfad der Seitenliste eintragen. `betriebsart` bleibt `lesen`. Keine Zugangsdaten eintragen.
3. **Selbsttest ohne ChatGPT:** `npm run pruefen`, danach `npm run pruefen -- --dialog`, danach `npm run pruefen -- --verbinden` (nur lesend). Überall muss OK stehen.
4. **In ChatGPT eintragen:** Einstellungen, MCP-Server, Server hinzufügen, STDIO. Oder in `%USERPROFILE%\.codex\config.toml`:

   ```toml
   [mcp_servers.ah_ftp]
   command = "node"
   args = ['C:\Program Files\ah-ftp-chatgpt\build\main.js']
   default_tools_approval_mode = "writes"
   startup_timeout_sec = 30
   tool_timeout_sec = 600
   ```

5. **ChatGPT einschränken:** Befehlsausführung nur mit Rückfrage, Bildschirmsteuerung aus.
6. **Verbindungstest, nur lesend:** `list-sites`, `list-directory`, eine harmlose Datei anzeigen. Gegenprobe: Hochladen darf nicht angeboten werden, `configuration.php` muss abgelehnt werden.
7. **Erst nach gesonderter Freigabe:** `betriebsart` auf `voll`, ChatGPT neu starten, erste Schreibprobe mit einer Testdatei auf Staging.

**Rückweg:** Eintrag in ChatGPT entfernen und Programmordner löschen. Claude ist davon nicht betroffen.

## 8. Tests wiederholen

`npm test` unter Linux mit Python 3, `pyftpdlib`, `pyopenssl` und `openssl`. Es werden nur Testdaten benutzt.
