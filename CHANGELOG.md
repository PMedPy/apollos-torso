# Changelog

Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Versionen siehe Lastenheft, Kapitel 10.

## [Unveröffentlicht]

### Version 0.4.1 – Notiz und Trainingstagebuch

- Schwebende Notiz im Training: kleiner Punkt, aus dem eine frei schwebende Fläche aufploppt; kleiner Wisch verschiebt sie, großzügiger Wisch in jede Richtung verkleinert sie wieder (TB-01–03)
- Startseite mit Umschalter „Training“ / „Tagebuch“ (TB-05)
- Titel während und nach dem Training, sonst Datum (TB-06)
- Notizen bleiben erhalten, wenn das Training gelöscht wird (TB-07)
- Schema v3: neue Tabelle `journal`; Backups enthalten das Tagebuch, ältere Backups bleiben lesbar

### Version 0.4 – Bestwert neu, Push, Design & Animation

- Aktueller Bestwert = bester Satz der letzten 5 Ausführungen einer Übung, ohne Aufwärm- und Deload-Sätze, ohne zeitlichen Zerfall (ME-05, A.4)
- Eingabeblatt unterscheidet „Neuer Bestwert“ und „Neuer Allzeit-Bestwert“ (TR-06); Belvedere zeigt beide Werte
- Push-Benachrichtigung bei Pausenende, auch bei gesperrtem Handy; freiwillig, mit Test-Button (PZ-08, EI-09). Dafür gibt es erstmals einen kleinen Worker (`worker/`)
- Ton und Vibration zum Pausenende jetzt auf jeder Seite der App
- Pausenfarbe `#E84A61` (PZ-07)
- Menüleiste: nicht ausgewählte Kreise verschmelzen zur Pille (DS-04)
- Pausen-Auswahl als ziehbare Bubbles (PZ-01, DS-05)
- Körnige Flächen, sanfte Übergänge; „Bewegung reduzieren“ wird beachtet (DS-01, DS-02)
- Rilke: Gedicht beim ersten Start, Splash bei jedem Start, langes Drücken auf den Schriftzug (EE-01–03)
- Templates direkt beim „+“: auswählen, neu anlegen, bearbeiten, löschen (TR-01, TP-02)
- Template aus den letzten 10 Trainings erzeugen (TP-03)
- Trainings im Verlauf umbenennen; „Training benennen?“ am Ende eines Trainings (TR-16, TR-17)
- „+“ in der Akzentfarbe (DS-03)
- Keine Schemaänderung

### Version 0.3 – Belvedere, erste Statistiken

- Kennzahlen für diese Woche und diesen Monat: Trainings, Sätze, Volumen, Trainingszeit (ST-05)
- Wochen-Matrix: ein Kästchen pro Woche, hell- bis tiefgrün nach Sätzen; feste Stufen, ab 8 Trainingswochen an die eigenen Daten angepasst (ST-08)
- Sätze pro Muskelgruppe bzw. Region, diese und letzte Woche, mit Band bei 10–20 Sätzen (ST-06, A.12)
- Letztes Training: Δ% pro Übung gegenüber dem Mittel der letzten 3 Male (ST-09, A.11)
- Übungsverlauf als Kurve, roh oder ermüdungsbereinigt (ST-02, A.6 mit Platzhaltern)
- Zeit: Satzzeit, Satzpausen und Wechsel der letzten Trainings, Ø Satzpause pro Übung (ST-03, ST-04)
- Workouts und Aufwärmsätze zählen nicht in Satz- und Muskelstatistiken
- Fix: lange Muskel-Listen überlappten in der Übungsauswahl

### Version 0.2 – Feedback, Phase 2, Empfehlungen

- Pausen in Orange `#F56C27`, damit Satz und Pause nicht verwechselt werden (PZ-07)
- Heutige Sätze scrollen ab drei Einträgen in sich (TR-10); Übungsseite in der Pause kompakter
- Neue Kategorie Workout: nur Zeit, Sätze und Muskeln, mit Katalogvorschlägen wie Dehnen und Ergometer (UE-02a)
- Empfehlung der nächsten Übung per Markov-Kette, vorgeladen mit Alternativen (EM-01–03, A.13)
- Bestwert (e1RM, mit effektiver Last und Zerfall) und Ziel-Wiederholungen auf der Übungsseite, „Neuer Bestwert“ im Eingabeblatt (TR-06, A.2, A.4, A.9)
- Deload pro Übung (TR-07, A.10)
- Templates: aus dem Verlauf speichern, neu anlegen, bearbeiten, beim Start auswählen (TP-01, TP-02)
- Übungen verwalten: umbenennen, Kategorie, Faktor f, Muskeln, archivieren (UE-09)
- Körpergewichts-Faktoren mit Quellen in `docs/FAKTOREN.md` (UE-06)
- App-Icon: Belvedere-Torso; Torso-Icon für Belvedere (DS-08)
- Aktive Update-Suche mit Hinweis „Neue Version geladen“ (NF-08)
- **Schemaänderung v2:** Migration aktualisiert die Faktoren f bestehender Katalogübungen. Vorher ein Backup exportieren.

### Phase 1 – Loggen im Gym (erster Stand)

- Onboarding beim ersten Start mit Sprache und Körpergewicht, iOS-Installationshinweis (KG-01, KG-02, KG-04)
- Übungskatalog mit 53 Übungen, unscharfe Suche über Namen und Aliase in DE/EN, eigene Übungen anlegen (UE-01–05, UE-07, UE-08)
- Training: Laden/Abfeuern, Start/Fertig pro Satz, Eingabeblatt mit Standardwerten Satz für Satz aus dem letzten Training (TR-03, TR-04a–e)
- Pausenuhr mit Timer oder offener Stoppuhr, Ton/Vibration bei offener App, Satzpause pro Übung gemerkt (PZ-01–06)
- Aufwärmsätze mit Raketensymbol (TR-13), Sätze bearbeiten und löschen (TR-10)
- Laufendes Training übersteht Schließen und Neuladen der App (TR-09)
- Bewertung 1–10 am Ende, leere Trainings werden verworfen (TR-08)
- Trainings löschen: im Verlauf und beim Beenden als „Training verwerfen“ (TR-14)
- Verlauf auf der Startseite mit Satzzeit, Satzpausen und Wechselzeit
- Einstellungen: Körpergewicht, Gewichtsschritte, Export/Import als JSON, Daten löschen (EI-03, EI-04, EI-07)

### Phase 0 – Fundament

- Grundgerüst mit React, TypeScript und Vite
- PWA: installierbar, offline-fähig, automatische Updates (RB-01, RB-03)
- Vollständiges Datenmodell, Schema-Version 1 (Lastenheft, Kapitel 4)
- Deutsch/Englisch umschaltbar (RB-05, EI-01)
- Hell-/Dunkelmodus nach System oder fest (EI-02)
- Design-Tokens: Akzent `#8F473D`, Fokus-Akzent `#1400F2`, Blaugrün für das „+“ (DS-02)
- Statische Menüleiste aus Kreisen (DS-04, Vorstufe)
- Test- und Lokal-Banner mit Branch-Namen (Lastenheft 11.1)
- Formeln A.1–A.3 mit Tests
- Cloudflare-Konfiguration (`wrangler.jsonc`), CI mit GitHub Actions
- Lastenheft und Formeln nach `docs/` übernommen
