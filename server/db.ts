import fs from 'fs';
import path from 'path';
import type {
  AppDataState,
  BPReading,
  Medication,
  MedicationChange,
  MedicationDoseLog,
  PatientProfile,
  SymptomTag,
} from '../src/types/health.ts';
import { createEmptyAppState } from '../src/utils/seedData.ts';

interface SqlStatement {
  all: (...params: unknown[]) => Record<string, unknown>[];
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  run: (...params: unknown[]) => unknown;
}

interface SqliteAdapter {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqlStatement;
}

let dbInstance: SqliteAdapter | null = null;

async function openSqliteAdapter(dbPath: string): Promise<SqliteAdapter> {
  const isBun = typeof (globalThis as Record<string, unknown>).Bun !== 'undefined';

  if (isBun) {
    const bunSqliteSpecifier = 'bun:sqlite';
    const mod = (await import(/* @vite-ignore */ bunSqliteSpecifier)) as {
      Database: new (filename: string) => {
        exec: (sql: string) => void;
        prepare: (sql: string) => {
          all: (...params: unknown[]) => Record<string, unknown>[];
          get: (...params: unknown[]) => Record<string, unknown> | null;
          run: (...params: unknown[]) => unknown;
        };
      };
    };
    const db = new mod.Database(dbPath);
    return {
      exec: (sql: string) => db.exec(sql),
      prepare: (sql: string) => {
        const stmt = db.prepare(sql);
        return {
          all: (...params: unknown[]) => stmt.all(...params),
          get: (...params: unknown[]) => stmt.get(...params) ?? undefined,
          run: (...params: unknown[]) => stmt.run(...params),
        };
      },
    };
  }

  const nodeSqliteSpecifier = 'node:sqlite';
  const mod = (await import(/* @vite-ignore */ nodeSqliteSpecifier)) as {
    DatabaseSync: new (filename: string) => {
      exec: (sql: string) => void;
      prepare: (sql: string) => {
        all: (...params: unknown[]) => Record<string, unknown>[];
        get: (...params: unknown[]) => Record<string, unknown> | undefined;
        run: (...params: unknown[]) => unknown;
      };
    };
  };
  const db = new mod.DatabaseSync(dbPath);
  return {
    exec: (sql: string) => db.exec(sql),
    prepare: (sql: string) => {
      const stmt = db.prepare(sql);
      return {
        all: (...params: unknown[]) => stmt.all(...params),
        get: (...params: unknown[]) => stmt.get(...params),
        run: (...params: unknown[]) => stmt.run(...params),
      };
    },
  };
}

function getDb(): SqliteAdapter {
  if (!dbInstance) {
    throw new Error('SQLite database has not been initialized yet.');
  }
  return dbInstance;
}

function runInTransaction<T>(fn: (db: SqliteAdapter) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors if transaction already aborted
    }
    throw err;
  }
}

export async function initDatabase(): Promise<void> {
  if (dbInstance) return;

  const dataDir = path.resolve(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.resolve(dataDir, 'clearheart.sqlite');

  dbInstance = await openSqliteAdapter(dbPath);
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  dbInstance.exec('PRAGMA foreign_keys = ON;');

  dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS patient_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      gender TEXT NOT NULL DEFAULT 'unspecified',
      date_of_birth TEXT NOT NULL DEFAULT '',
      doctor_name TEXT NOT NULL DEFAULT '',
      clinic_name TEXT NOT NULL DEFAULT '',
      doctor_phone TEXT NOT NULL DEFAULT '',
      target_systolic INTEGER NOT NULL DEFAULT 130,
      target_diastolic INTEGER NOT NULL DEFAULT 80,
      large_text_mode INTEGER NOT NULL DEFAULT 0,
      dark_mode INTEGER NOT NULL DEFAULT 0,
      theme_mode TEXT NOT NULL DEFAULT 'system',
      accent_color TEXT NOT NULL DEFAULT 'teal',
      monitor_type TEXT NOT NULL DEFAULT 'upper_arm_auto',
      monitor_model TEXT NOT NULL DEFAULT '',
      cuff_size TEXT NOT NULL DEFAULT 'standard',
      default_arm TEXT NOT NULL DEFAULT 'left',
      default_posture TEXT NOT NULL DEFAULT 'seated',
      monitor_calibrated_date TEXT NOT NULL DEFAULT '',
      is_sample_data INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS bp_readings (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      systolic INTEGER NOT NULL,
      diastolic INTEGER NOT NULL,
      pulse INTEGER NOT NULL,
      arm TEXT NOT NULL,
      posture TEXT NOT NULL,
      period TEXT NOT NULL,
      after_medication INTEGER NOT NULL DEFAULT 0,
      symptoms_json TEXT NOT NULL DEFAULT '["None"]',
      notes TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_bp_readings_timestamp ON bp_readings (timestamp DESC);

    CREATE TABLE IF NOT EXISTS medications (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      schedule_times_json TEXT NOT NULL DEFAULT '["08:00"]',
      instructions TEXT NOT NULL DEFAULT '',
      prescriber TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS medication_changes (
      id TEXT PRIMARY KEY,
      medication_id TEXT NOT NULL,
      medication_name TEXT NOT NULL,
      change_type TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      previous_dosage TEXT NOT NULL,
      new_dosage TEXT NOT NULL,
      previous_schedule TEXT,
      new_schedule TEXT,
      reason TEXT NOT NULL DEFAULT '',
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_med_changes_date ON medication_changes (effective_date DESC);

    CREATE TABLE IF NOT EXISTS medication_dose_logs (
      id TEXT PRIMARY KEY,
      medication_id TEXT NOT NULL,
      date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      taken_at TEXT NOT NULL,
      UNIQUE (medication_id, date, scheduled_time)
    );
    CREATE INDEX IF NOT EXISTS idx_dose_logs_date ON medication_dose_logs (date DESC);
  `);

  // Safe migrations for existing SQLite databases
  const profileCols = dbInstance.prepare('PRAGMA table_info(patient_profile)').all();
  const colNames = new Set(profileCols.map((c) => String(c.name)));
  const migrations: [string, string][] = [
    ['dark_mode', 'INTEGER NOT NULL DEFAULT 0'],
    ['theme_mode', "TEXT NOT NULL DEFAULT 'system'"],
    ['gender', "TEXT NOT NULL DEFAULT 'unspecified'"],
    ['accent_color', "TEXT NOT NULL DEFAULT 'teal'"],
    ['monitor_type', "TEXT NOT NULL DEFAULT 'upper_arm_auto'"],
    ['monitor_model', "TEXT NOT NULL DEFAULT ''"],
    ['cuff_size', "TEXT NOT NULL DEFAULT 'standard'"],
    ['default_arm', "TEXT NOT NULL DEFAULT 'left'"],
    ['default_posture', "TEXT NOT NULL DEFAULT 'seated'"],
    ['monitor_calibrated_date', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [col, definition] of migrations) {
    if (!colNames.has(col)) {
      dbInstance.exec(`ALTER TABLE patient_profile ADD COLUMN ${col} ${definition};`);
    }
  }

  const existingProfile = dbInstance.prepare('SELECT id FROM patient_profile WHERE id = 1').get();
  if (!existingProfile) {
    replaceAllData(createEmptyAppState());
  }
}

function safeParseArray<T>(raw: unknown, fallback: T[]): T[] {
  if (typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function getFullState(): AppDataState {
  const db = getDb();

  const pRow = db.prepare('SELECT * FROM patient_profile WHERE id = 1').get();
  const profile: PatientProfile = pRow
    ? {
        name: String(pRow.name ?? 'Patient'),
        gender: (
          pRow.gender === 'female' || pRow.gender === 'male'
            ? pRow.gender
            : 'unspecified'
        ),
        dateOfBirth: String(pRow.date_of_birth ?? ''),
        doctorName: String(pRow.doctor_name ?? ''),
        clinicName: String(pRow.clinic_name ?? ''),
        doctorPhone: String(pRow.doctor_phone ?? ''),
        targetSystolic: Number(pRow.target_systolic ?? 130),
        targetDiastolic: Number(pRow.target_diastolic ?? 80),
        largeTextMode: Number(pRow.large_text_mode ?? 0) === 1,
        darkMode: Number(pRow.dark_mode ?? 0) === 1,
        themeMode: (
          pRow.theme_mode === 'light' || pRow.theme_mode === 'dark' || pRow.theme_mode === 'system'
            ? pRow.theme_mode
            : Number(pRow.dark_mode ?? 0) === 1
              ? 'dark'
              : 'system'
        ),
        accentColor: (
          pRow.accent_color === 'blue' ||
          pRow.accent_color === 'indigo' ||
          pRow.accent_color === 'emerald' ||
          pRow.accent_color === 'rose' ||
          pRow.accent_color === 'amber'
            ? pRow.accent_color
            : 'teal'
        ),
        monitorType: (String(pRow.monitor_type ?? 'upper_arm_auto') as PatientProfile['monitorType']),
        monitorModel: String(pRow.monitor_model ?? ''),
        cuffSize: (String(pRow.cuff_size ?? 'standard') as PatientProfile['cuffSize']),
        defaultArm: (pRow.default_arm === 'right' ? 'right' : 'left'),
        defaultPosture: (
          pRow.default_posture === 'standing' || pRow.default_posture === 'lying'
            ? pRow.default_posture
            : 'seated'
        ),
        monitorCalibratedDate: String(pRow.monitor_calibrated_date ?? ''),
        isSampleData: Number(pRow.is_sample_data ?? 0) === 1,
      }
    : createEmptyAppState().profile;

  const readingRows = db.prepare('SELECT * FROM bp_readings ORDER BY timestamp DESC').all();
  const readings: BPReading[] = readingRows.map((row) => ({
    id: String(row.id),
    timestamp: String(row.timestamp),
    systolic: Number(row.systolic),
    diastolic: Number(row.diastolic),
    pulse: Number(row.pulse),
    arm: (row.arm === 'right' ? 'right' : 'left') as BPReading['arm'],
    posture: (
      row.posture === 'standing' || row.posture === 'lying' ? row.posture : 'seated'
    ) as BPReading['posture'],
    period: (
      row.period === 'afternoon' || row.period === 'evening' ? row.period : 'morning'
    ) as BPReading['period'],
    afterMedication: Number(row.after_medication ?? 0) === 1,
    symptoms: safeParseArray<SymptomTag>(row.symptoms_json, ['None']),
    notes: String(row.notes ?? ''),
  }));

  const medRows = db.prepare('SELECT * FROM medications ORDER BY start_date DESC, name ASC').all();
  const medications: Medication[] = medRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    dosage: String(row.dosage),
    purpose: String(row.purpose ?? ''),
    scheduleTimes: safeParseArray<string>(row.schedule_times_json, ['08:00']),
    instructions: String(row.instructions ?? ''),
    prescriber: String(row.prescriber ?? ''),
    startDate: String(row.start_date),
    status: (
      row.status === 'paused' || row.status === 'stopped' ? row.status : 'active'
    ) as Medication['status'],
  }));

  const changeRows = db
    .prepare('SELECT * FROM medication_changes ORDER BY effective_date DESC, recorded_at DESC')
    .all();
  const medicationChanges: MedicationChange[] = changeRows.map((row) => ({
    id: String(row.id),
    medicationId: String(row.medication_id),
    medicationName: String(row.medication_name),
    changeType: String(row.change_type) as MedicationChange['changeType'],
    effectiveDate: String(row.effective_date),
    previousDosage: String(row.previous_dosage),
    newDosage: String(row.new_dosage),
    previousSchedule: row.previous_schedule ? String(row.previous_schedule) : undefined,
    newSchedule: row.new_schedule ? String(row.new_schedule) : undefined,
    reason: String(row.reason ?? ''),
    recordedAt: String(row.recorded_at),
  }));

  const doseRows = db.prepare('SELECT * FROM medication_dose_logs ORDER BY date DESC').all();
  const doseLogs: MedicationDoseLog[] = doseRows.map((row) => ({
    id: String(row.id),
    medicationId: String(row.medication_id),
    date: String(row.date),
    scheduledTime: String(row.scheduled_time),
    takenAt: String(row.taken_at),
  }));

  return {
    profile,
    readings,
    medications,
    medicationChanges,
    doseLogs,
  };
}

export function replaceAllData(state: AppDataState): AppDataState {
  runInTransaction((db) => {
    db.exec('DELETE FROM medication_dose_logs');
    db.exec('DELETE FROM medication_changes');
    db.exec('DELETE FROM medications');
    db.exec('DELETE FROM bp_readings');
    db.exec('DELETE FROM patient_profile');

    db.prepare(
      `INSERT INTO patient_profile (
        id, name, gender, date_of_birth, doctor_name, clinic_name, doctor_phone,
        target_systolic, target_diastolic, large_text_mode, dark_mode, theme_mode, accent_color,
        monitor_type, monitor_model, cuff_size, default_arm, default_posture,
        monitor_calibrated_date, is_sample_data
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      state.profile.name,
      state.profile.gender ?? 'unspecified',
      state.profile.dateOfBirth,
      state.profile.doctorName,
      state.profile.clinicName,
      state.profile.doctorPhone,
      state.profile.targetSystolic,
      state.profile.targetDiastolic,
      state.profile.largeTextMode ? 1 : 0,
      state.profile.darkMode ? 1 : 0,
      state.profile.themeMode ?? 'system',
      state.profile.accentColor ?? 'teal',
      state.profile.monitorType,
      state.profile.monitorModel,
      state.profile.cuffSize,
      state.profile.defaultArm,
      state.profile.defaultPosture,
      state.profile.monitorCalibratedDate,
      state.profile.isSampleData ? 1 : 0
    );

    const insertReading = db.prepare(
      `INSERT INTO bp_readings (
        id, timestamp, systolic, diastolic, pulse, arm, posture, period,
        after_medication, symptoms_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of state.readings) {
      insertReading.run(
        r.id,
        r.timestamp,
        r.systolic,
        r.diastolic,
        r.pulse,
        r.arm,
        r.posture,
        r.period,
        r.afterMedication ? 1 : 0,
        JSON.stringify(r.symptoms),
        r.notes
      );
    }

    const insertMed = db.prepare(
      `INSERT INTO medications (
        id, name, dosage, purpose, schedule_times_json, instructions,
        prescriber, start_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of state.medications) {
      insertMed.run(
        m.id,
        m.name,
        m.dosage,
        m.purpose,
        JSON.stringify(m.scheduleTimes),
        m.instructions,
        m.prescriber,
        m.startDate,
        m.status
      );
    }

    const insertChange = db.prepare(
      `INSERT INTO medication_changes (
        id, medication_id, medication_name, change_type, effective_date,
        previous_dosage, new_dosage, previous_schedule, new_schedule, reason, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of state.medicationChanges) {
      insertChange.run(
        c.id,
        c.medicationId,
        c.medicationName,
        c.changeType,
        c.effectiveDate,
        c.previousDosage,
        c.newDosage,
        c.previousSchedule ?? null,
        c.newSchedule ?? null,
        c.reason,
        c.recordedAt
      );
    }

    const insertDose = db.prepare(
      `INSERT OR IGNORE INTO medication_dose_logs (
        id, medication_id, date, scheduled_time, taken_at
      ) VALUES (?, ?, ?, ?, ?)`
    );
    for (const l of state.doseLogs) {
      insertDose.run(l.id, l.medicationId, l.date, l.scheduledTime, l.takenAt);
    }
  });

  return getFullState();
}

export function upsertReading(reading: BPReading): BPReading {
  const db = getDb();
  db.prepare(
    `INSERT INTO bp_readings (
      id, timestamp, systolic, diastolic, pulse, arm, posture, period,
      after_medication, symptoms_json, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      timestamp = excluded.timestamp,
      systolic = excluded.systolic,
      diastolic = excluded.diastolic,
      pulse = excluded.pulse,
      arm = excluded.arm,
      posture = excluded.posture,
      period = excluded.period,
      after_medication = excluded.after_medication,
      symptoms_json = excluded.symptoms_json,
      notes = excluded.notes`
  ).run(
    reading.id,
    reading.timestamp,
    reading.systolic,
    reading.diastolic,
    reading.pulse,
    reading.arm,
    reading.posture,
    reading.period,
    reading.afterMedication ? 1 : 0,
    JSON.stringify(reading.symptoms),
    reading.notes
  );
  return reading;
}

export function removeReading(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM bp_readings WHERE id = ?').run(id);
}

export function insertMedicationWithStartChange(
  med: Medication,
  initialChange?: MedicationChange
): void {
  runInTransaction((db) => {
    db.prepare(
      `INSERT INTO medications (
        id, name, dosage, purpose, schedule_times_json, instructions,
        prescriber, start_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      med.id,
      med.name,
      med.dosage,
      med.purpose,
      JSON.stringify(med.scheduleTimes),
      med.instructions,
      med.prescriber,
      med.startDate,
      med.status
    );

    if (initialChange) {
      db.prepare(
        `INSERT INTO medication_changes (
          id, medication_id, medication_name, change_type, effective_date,
          previous_dosage, new_dosage, previous_schedule, new_schedule, reason, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        initialChange.id,
        initialChange.medicationId,
        initialChange.medicationName,
        initialChange.changeType,
        initialChange.effectiveDate,
        initialChange.previousDosage,
        initialChange.newDosage,
        initialChange.previousSchedule ?? null,
        initialChange.newSchedule ?? null,
        initialChange.reason,
        initialChange.recordedAt
      );
    }
  });
}

export function updateMedicationDetails(med: Medication): void {
  const db = getDb();
  db.prepare(
    `UPDATE medications SET
      name = ?, dosage = ?, purpose = ?, schedule_times_json = ?,
      instructions = ?, prescriber = ?, start_date = ?, status = ?
    WHERE id = ?`
  ).run(
    med.name,
    med.dosage,
    med.purpose,
    JSON.stringify(med.scheduleTimes),
    med.instructions,
    med.prescriber,
    med.startDate,
    med.status,
    med.id
  );
}

export function applyMedicationChangeTransaction(
  medicationId: string,
  updates: {
    name?: string;
    dosage: string;
    scheduleTimes: string[];
    status: Medication['status'];
  },
  change: MedicationChange
): void {
  runInTransaction((db) => {
    const current = db.prepare('SELECT * FROM medications WHERE id = ?').get(medicationId);
    if (!current) {
      throw new Error('Medication not found');
    }

    db.prepare(
      `UPDATE medications SET
        name = ?,
        dosage = ?,
        schedule_times_json = ?,
        status = ?
      WHERE id = ?`
    ).run(
      updates.name ?? String(current.name),
      updates.dosage,
      JSON.stringify(updates.scheduleTimes),
      updates.status,
      medicationId
    );

    db.prepare(
      `INSERT INTO medication_changes (
        id, medication_id, medication_name, change_type, effective_date,
        previous_dosage, new_dosage, previous_schedule, new_schedule, reason, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      change.id,
      change.medicationId,
      change.medicationName,
      change.changeType,
      change.effectiveDate,
      change.previousDosage,
      change.newDosage,
      change.previousSchedule ?? null,
      change.newSchedule ?? null,
      change.reason,
      change.recordedAt
    );
  });
}

export function removeMedication(id: string): void {
  runInTransaction((db) => {
    db.prepare('DELETE FROM medication_dose_logs WHERE medication_id = ?').run(id);
    db.prepare('DELETE FROM medications WHERE id = ?').run(id);
  });
}

export function removeMedicationChange(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM medication_changes WHERE id = ?').run(id);
}

export function toggleDoseLogEntry(
  medicationId: string,
  date: string,
  scheduledTime: string
): { taken: boolean; log?: MedicationDoseLog } {
  const db = getDb();
  const existing = db
    .prepare(
      'SELECT id FROM medication_dose_logs WHERE medication_id = ? AND date = ? AND scheduled_time = ?'
    )
    .get(medicationId, date, scheduledTime);

  if (existing) {
    db.prepare('DELETE FROM medication_dose_logs WHERE id = ?').run(String(existing.id));
    return { taken: false };
  }

  const log: MedicationDoseLog = {
    id: `dose-${medicationId}-${date}-${scheduledTime.replace(':', '')}-${Date.now()}`,
    medicationId,
    date,
    scheduledTime,
    takenAt: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO medication_dose_logs (id, medication_id, date, scheduled_time, taken_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(log.id, log.medicationId, log.date, log.scheduledTime, log.takenAt);

  return { taken: true, log };
}

export function saveProfile(profile: PatientProfile): PatientProfile {
  const db = getDb();
  db.prepare(
    `UPDATE patient_profile SET
      name = ?,
      gender = ?,
      date_of_birth = ?,
      doctor_name = ?,
      clinic_name = ?,
      doctor_phone = ?,
      target_systolic = ?,
      target_diastolic = ?,
      large_text_mode = ?,
      dark_mode = ?,
      theme_mode = ?,
      accent_color = ?,
      monitor_type = ?,
      monitor_model = ?,
      cuff_size = ?,
      default_arm = ?,
      default_posture = ?,
      monitor_calibrated_date = ?,
      is_sample_data = ?
    WHERE id = 1`
  ).run(
    profile.name,
    profile.gender ?? 'unspecified',
    profile.dateOfBirth,
    profile.doctorName,
    profile.clinicName,
    profile.doctorPhone,
    profile.targetSystolic,
    profile.targetDiastolic,
    profile.largeTextMode ? 1 : 0,
    profile.darkMode ? 1 : 0,
    profile.themeMode ?? 'system',
    profile.accentColor ?? 'teal',
    profile.monitorType,
    profile.monitorModel,
    profile.cuffSize,
    profile.defaultArm,
    profile.defaultPosture,
    profile.monitorCalibratedDate,
    profile.isSampleData ? 1 : 0
  );
  return profile;
}

export function bulkImportReadings(
  incoming: BPReading[],
  mode: 'merge' | 'replace',
  incomingMedications: { name: string; dosage: string; scheduleTimes?: string[] }[] = []
): {
  importedCount: number;
  importedMedicationsCount: number;
  skippedDuplicates: number;
  state: AppDataState;
} {
  let importedCount = 0;
  let importedMedicationsCount = 0;
  let skippedDuplicates = 0;

  runInTransaction((db) => {
    if (mode === 'replace') {
      db.exec('DELETE FROM bp_readings');
    }

    const existingRows = db
      .prepare('SELECT timestamp, systolic, diastolic, pulse FROM bp_readings')
      .all();

    const fingerprintSet = new Set<string>();
    const makeKey = (ts: string, sys: number, dia: number, pulse: number) =>
      `${ts.slice(0, 16)}|${sys}|${dia}|${pulse}`;

    for (const row of existingRows) {
      fingerprintSet.add(
        makeKey(
          String(row.timestamp),
          Number(row.systolic),
          Number(row.diastolic),
          Number(row.pulse)
        )
      );
    }

    const insertReading = db.prepare(
      `INSERT OR REPLACE INTO bp_readings (
        id, timestamp, systolic, diastolic, pulse, arm, posture, period,
        after_medication, symptoms_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const r of incoming) {
      const fp = makeKey(r.timestamp, r.systolic, r.diastolic, r.pulse);
      if (mode === 'merge' && fingerprintSet.has(fp)) {
        skippedDuplicates += 1;
        continue;
      }
      fingerprintSet.add(fp);
      insertReading.run(
        r.id,
        r.timestamp,
        r.systolic,
        r.diastolic,
        r.pulse,
        r.arm,
        r.posture,
        r.period,
        r.afterMedication ? 1 : 0,
        JSON.stringify(r.symptoms),
        r.notes
      );
      importedCount += 1;
    }

    if (incomingMedications.length > 0) {
      const existingMedRows = db.prepare('SELECT name, dosage FROM medications').all();
      const medKeys = new Set<string>(
        existingMedRows.map(
          (row) => `${String(row.name).trim().toLowerCase()}|${String(row.dosage).trim().toLowerCase()}`
        )
      );
      const insertMed = db.prepare(
        `INSERT INTO medications (
          id, name, dosage, purpose, schedule_times_json, instructions,
          prescriber, start_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertChange = db.prepare(
        `INSERT INTO medication_changes (
          id, medication_id, medication_name, change_type, effective_date,
          previous_dosage, new_dosage, previous_schedule, new_schedule, reason, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const todayKey = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();

      for (const m of incomingMedications) {
        const key = `${m.name.trim().toLowerCase()}|${m.dosage.trim().toLowerCase()}`;
        if (!m.name.trim() || medKeys.has(key)) continue;
        medKeys.add(key);

        const medId = `med-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const scheduleTimes = m.scheduleTimes && m.scheduleTimes.length > 0 ? m.scheduleTimes : ['08:00'];
        insertMed.run(
          medId,
          m.name.trim(),
          m.dosage.trim() || 'As prescribed',
          'Imported medication',
          JSON.stringify(scheduleTimes),
          '',
          '',
          todayKey,
          'active'
        );
        insertChange.run(
          `chg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          medId,
          m.name.trim(),
          'started',
          todayKey,
          'None',
          m.dosage.trim() || 'As prescribed',
          null,
          scheduleTimes.join(', '),
          'Extracted from imported file',
          nowIso
        );
        importedMedicationsCount += 1;
      }
    }

    if (importedCount > 0 || importedMedicationsCount > 0) {
      db.prepare('UPDATE patient_profile SET is_sample_data = 0 WHERE id = 1').run();
    }
  });

  return {
    importedCount,
    importedMedicationsCount,
    skippedDuplicates,
    state: getFullState(),
  };
}
