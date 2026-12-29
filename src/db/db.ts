import Dexie, { type EntityTable } from 'dexie'
import { CATALOG_BY_ID } from '../data/catalog'
import type {
  BodyWeightEntry,
  Exercise,
  JournalEntry,
  Session,
  SetEntry,
  Settings,
  Template,
} from './model'

/**
 * Lokale Datenbank (IndexedDB über Dexie).
 *
 * WICHTIG (NF-02): Ab Phase 1 liegen echte Trainingsdaten auf den Handys.
 * Das Schema wird nie still geändert. Jede Änderung bekommt eine neue
 * `this.version(n)` mit Migration und einen Test in db.test.ts.
 */
export class ApollosDb extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  sessions!: EntityTable<Session, 'id'>
  sets!: EntityTable<SetEntry, 'id'>
  templates!: EntityTable<Template, 'id'>
  bodyWeights!: EntityTable<BodyWeightEntry, 'date'>
  journal!: EntityTable<JournalEntry, 'sessionId'>
  settings!: EntityTable<Settings, 'id'>

  constructor(name = 'apollos-torso') {
    super(name)

    // Version 1 – Phase 0. Nur indizierte Felder stehen hier,
    // alle anderen Felder werden trotzdem gespeichert.
    const storesV1 = {
      exercises: 'id, catalogId, archived',
      sessions: 'id, start, templateId',
      sets: 'id, sessionId, exerciseId, start, [exerciseId+start]',
      templates: 'id, name',
      bodyWeights: 'date',
      settings: 'id',
    }
    this.version(1).stores(storesV1)

    // Version 2 – v0.2: Faktoren f der Katalogübungen auf die belegten Werte
    // aus docs/FAKTOREN.md setzen (vorher vorläufig). Sätze bleiben unverändert.
    this.version(2)
      .stores(storesV1)
      .upgrade((tx) =>
        tx
          .table<Exercise>('exercises')
          .toCollection()
          .modify((ex) => {
            const c = ex.catalogId ? CATALOG_BY_ID.get(ex.catalogId) : undefined
            if (c && ex.bodyweight && c.bodyweight) ex.bodyweightFactor = c.f
          }),
      )

    // Version 3 – v0.4.1: neue Tabelle für das Trainingstagebuch. Bestehende Daten bleiben unverändert.
    this.version(3).stores({ ...storesV1, journal: 'sessionId, start' })
  }
}

/** Name der lokalen Datenbank. */
export const DB_NAME = 'apollos-torso'
