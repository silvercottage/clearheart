import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  applyMedicationChangeTransaction,
  bulkImportReadings,
  getFullState,
  initDatabase,
  insertMedicationWithStartChange,
  removeMedication,
  removeMedicationChange,
  removeReading,
  replaceAllData,
  saveProfile,
  toggleDoseLogEntry,
  updateMedicationDetails,
  upsertReading,
} from './server/db.ts';
import type {
  AppDataState,
  BPReading,
  CuffSize,
  Medication,
  MedicationChange,
  MedicationChangeType,
  MonitorType,
  PatientProfile,
  SymptomTag,
} from './src/types/health.ts';
import { createEmptyAppState, createInitialSeedData } from './src/utils/seedData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_SYMPTOMS = new Set<SymptomTag>([
  'None',
  'Lightheaded',
  'Headache',
  'Fatigue',
  'Short of breath',
  'Chest tightness',
  'Ankle swelling',
]);

const ALLOWED_CHANGE_TYPES = new Set<MedicationChangeType>([
  'started',
  'increased',
  'decreased',
  'schedule_changed',
  'switched',
  'stopped',
]);

const ALLOWED_MONITOR_TYPES = new Set<MonitorType>([
  'upper_arm_auto',
  'upper_arm_manual',
  'wrist',
  'wearable',
  'kiosk',
]);

const ALLOWED_CUFF_SIZES = new Set<CuffSize>(['standard', 'large', 'small', 'wrist', 'na']);

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function parseIntInRange(value: unknown, min: number, max: number): number | null {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

function validateScheduleTimes(input: unknown): string[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 6) return null;
  const valid: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string' || !TIME_PATTERN.test(item)) return null;
    if (!valid.includes(item)) valid.push(item);
  }
  return valid.sort();
}

function validateReadingPayload(body: Record<string, unknown>, idOverride?: string): BPReading | string {
  const systolic = parseIntInRange(body.systolic, 50, 300);
  const diastolic = parseIntInRange(body.diastolic, 30, 200);
  const pulse = parseIntInRange(body.pulse, 25, 240);

  if (systolic === null) return 'Systolic must be between 50 and 300 mmHg.';
  if (diastolic === null) return 'Diastolic must be between 30 and 200 mmHg.';
  if (pulse === null) return 'Heart rate must be between 25 and 240 BPM.';

  const timestamp =
    typeof body.timestamp === 'string' && !Number.isNaN(new Date(body.timestamp).getTime())
      ? new Date(body.timestamp).toISOString()
      : new Date().toISOString();

  const arm = body.arm === 'right' ? 'right' : 'left';
  const posture =
    body.posture === 'standing' || body.posture === 'lying' ? body.posture : 'seated';
  const period =
    body.period === 'afternoon' || body.period === 'evening' ? body.period : 'morning';
  const afterMedication = Boolean(body.afterMedication);

  const rawSymptoms = Array.isArray(body.symptoms) ? body.symptoms : ['None'];
  const symptoms = rawSymptoms.filter(
    (s): s is SymptomTag => typeof s === 'string' && ALLOWED_SYMPTOMS.has(s as SymptomTag)
  );

  const id =
    (idOverride ?? cleanString(body.id, 80)) ||
    `rd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    timestamp,
    systolic,
    diastolic,
    pulse,
    arm,
    posture,
    period,
    afterMedication,
    symptoms: symptoms.length > 0 ? symptoms : ['None'],
    notes: cleanString(body.notes, 500),
  };
}

function validateProfilePayload(body: Record<string, unknown>, current: PatientProfile): PatientProfile | string {
  const name = cleanString(body.name, 100);
  if (!name) return 'Patient name is required.';

  const dateOfBirth = cleanString(body.dateOfBirth, 20);
  if (dateOfBirth && !DATE_PATTERN.test(dateOfBirth)) {
    return 'Date of birth must be YYYY-MM-DD.';
  }

  const targetSystolic = parseIntInRange(body.targetSystolic ?? current.targetSystolic, 90, 180);
  const targetDiastolic = parseIntInRange(body.targetDiastolic ?? current.targetDiastolic, 50, 120);
  if (targetSystolic === null || targetDiastolic === null) {
    return 'Blood pressure targets are out of clinical range.';
  }

  const monitorTypeRaw = cleanString(body.monitorType, 40) as MonitorType;
  const monitorType: MonitorType = ALLOWED_MONITOR_TYPES.has(monitorTypeRaw)
    ? monitorTypeRaw
    : current.monitorType;

  const cuffSizeRaw = cleanString(body.cuffSize, 20) as CuffSize;
  const cuffSize: CuffSize = ALLOWED_CUFF_SIZES.has(cuffSizeRaw)
    ? cuffSizeRaw
    : current.cuffSize;

  const defaultArm =
    body.defaultArm === 'right'
      ? 'right'
      : body.defaultArm === 'left'
        ? 'left'
        : current.defaultArm;

  const defaultPosture =
    body.defaultPosture === 'standing' || body.defaultPosture === 'lying' || body.defaultPosture === 'seated'
      ? body.defaultPosture
      : current.defaultPosture;

  const monitorCalibratedDate = cleanString(body.monitorCalibratedDate, 20);
  if (monitorCalibratedDate && !DATE_PATTERN.test(monitorCalibratedDate)) {
    return 'Monitor calibration date must be YYYY-MM-DD.';
  }

  const themeMode =
    body.themeMode === 'light' || body.themeMode === 'dark' || body.themeMode === 'system'
      ? body.themeMode
      : current.themeMode ?? 'system';

  const gender =
    body.gender === 'female' ||
    body.gender === 'male' ||
    body.gender === 'unspecified'
      ? body.gender
      : current.gender ?? 'unspecified';

  const accentColor =
    body.accentColor === 'teal' ||
    body.accentColor === 'blue' ||
    body.accentColor === 'indigo' ||
    body.accentColor === 'emerald' ||
    body.accentColor === 'rose' ||
    body.accentColor === 'amber'
      ? body.accentColor
      : current.accentColor ?? 'teal';

  return {
    name,
    gender,
    dateOfBirth,
    doctorName: cleanString(body.doctorName, 120),
    clinicName: cleanString(body.clinicName, 140),
    doctorPhone: cleanString(body.doctorPhone, 40),
    targetSystolic,
    targetDiastolic,
    largeTextMode:
      typeof body.largeTextMode === 'boolean' ? body.largeTextMode : current.largeTextMode,
    darkMode:
      themeMode === 'dark'
        ? true
        : themeMode === 'light'
          ? false
          : typeof body.darkMode === 'boolean'
            ? body.darkMode
            : current.darkMode,
    themeMode,
    accentColor,
    monitorType,
    monitorModel: cleanString(body.monitorModel, 120),
    cuffSize,
    defaultArm,
    defaultPosture,
    monitorCalibratedDate,
    isSampleData:
      typeof body.isSampleData === 'boolean' ? body.isSampleData : current.isSampleData,
  };
}

async function startServer() {
  await initDatabase();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  // Health & full state
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, engine: typeof (globalThis as Record<string, unknown>).Bun !== 'undefined' ? 'bun:sqlite' : 'node:sqlite' });
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    try {
      res.json(getFullState());
    } catch {
      res.status(500).json({ error: 'Failed to load health records.' });
    }
  });

  // Blood pressure readings CRUD
  app.post('/api/readings', (req: Request, res: Response) => {
    try {
      const validated = validateReadingPayload((req.body ?? {}) as Record<string, unknown>);
      if (typeof validated === 'string') {
        res.status(400).json({ error: validated });
        return;
      }
      upsertReading(validated);
      res.status(201).json({ reading: validated, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not save blood pressure reading.' });
    }
  });

  app.put('/api/readings/:id', (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Missing reading ID.' });
        return;
      }
      const validated = validateReadingPayload((req.body ?? {}) as Record<string, unknown>, id);
      if (typeof validated === 'string') {
        res.status(400).json({ error: validated });
        return;
      }
      upsertReading(validated);
      res.json({ reading: validated, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not update blood pressure reading.' });
    }
  });

  app.delete('/api/readings/:id', (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Missing reading ID.' });
        return;
      }
      removeReading(id);
      res.json({ state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not delete blood pressure reading.' });
    }
  });

  // Bulk readings import (from CSV or JSON reading arrays)
  app.post('/api/readings/import', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        readings?: unknown[];
        medications?: unknown[];
        mode?: string;
      };
      if (!Array.isArray(body.readings) || body.readings.length === 0) {
        res.status(400).json({ error: 'No valid readings provided for import.' });
        return;
      }

      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const validated: BPReading[] = [];
      let rejectedCount = 0;

      for (const item of body.readings.slice(0, 5000)) {
        if (!item || typeof item !== 'object') {
          rejectedCount += 1;
          continue;
        }
        const checked = validateReadingPayload(item as Record<string, unknown>);
        if (typeof checked === 'string') {
          rejectedCount += 1;
        } else {
          validated.push(checked);
        }
      }

      if (validated.length === 0) {
        res.status(400).json({ error: 'All imported rows had invalid blood pressure values.' });
        return;
      }

      const validatedMeds: { name: string; dosage: string; scheduleTimes?: string[] }[] = [];
      if (Array.isArray(body.medications)) {
        for (const item of body.medications.slice(0, 200)) {
          if (!item || typeof item !== 'object') continue;
          const m = item as Record<string, unknown>;
          const name = cleanString(m.name, 100);
          const dosage = cleanString(m.dosage, 60) || 'As prescribed';
          if (!name) continue;
          const scheduleTimes = validateScheduleTimes(m.scheduleTimes) ?? undefined;
          validatedMeds.push({ name, dosage, scheduleTimes });
        }
      }

      const result = bulkImportReadings(validated, mode, validatedMeds);
      res.status(201).json({
        importedCount: result.importedCount,
        importedMedicationsCount: result.importedMedicationsCount,
        skippedDuplicates: result.skippedDuplicates,
        rejectedCount,
        state: result.state,
      });
    } catch {
      res.status(500).json({ error: 'Could not import readings.' });
    }
  });

  // Medications & Stateful Medication Changes
  app.post('/api/medications', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = cleanString(body.name, 100);
      const dosage = cleanString(body.dosage, 60);
      const scheduleTimes = validateScheduleTimes(body.scheduleTimes);
      const startDate = cleanString(body.startDate, 20);

      if (!name) {
        res.status(400).json({ error: 'Medication name is required.' });
        return;
      }
      if (!dosage) {
        res.status(400).json({ error: 'Dosage is required (for example, 10 mg).' });
        return;
      }
      if (!scheduleTimes) {
        res.status(400).json({ error: 'Please provide at least one valid HH:mm schedule time.' });
        return;
      }
      if (!DATE_PATTERN.test(startDate)) {
        res.status(400).json({ error: 'Start date must be YYYY-MM-DD.' });
        return;
      }

      const med: Medication = {
        id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        dosage,
        purpose: cleanString(body.purpose, 120),
        scheduleTimes,
        instructions: cleanString(body.instructions, 240),
        prescriber: cleanString(body.prescriber, 100),
        startDate,
        status: 'active',
      };

      const recordAsChange = body.recordInitialChange !== false;
      const initialChange: MedicationChange | undefined = recordAsChange
        ? {
            id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            medicationId: med.id,
            medicationName: med.name,
            changeType: 'started',
            effectiveDate: med.startDate,
            previousDosage: 'None',
            newDosage: med.dosage,
            newSchedule: med.scheduleTimes.join(', '),
            reason:
              cleanString(body.reason, 300) ||
              `Started ${med.name} ${med.dosage}${med.prescriber ? ` (${med.prescriber})` : ''}.`,
            recordedAt: new Date().toISOString(),
          }
        : undefined;

      insertMedicationWithStartChange(med, initialChange);
      res.status(201).json({ medication: med, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not add medication.' });
    }
  });

  app.put('/api/medications/:id', (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 80);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = cleanString(body.name, 100);
      const dosage = cleanString(body.dosage, 60);
      const scheduleTimes = validateScheduleTimes(body.scheduleTimes);
      const startDate = cleanString(body.startDate, 20);
      const status =
        body.status === 'paused' || body.status === 'stopped' ? body.status : 'active';

      if (!id || !name || !dosage || !scheduleTimes || !DATE_PATTERN.test(startDate)) {
        res.status(400).json({ error: 'Invalid medication details.' });
        return;
      }

      const existing = getFullState().medications.find((m) => m.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      const med: Medication = {
        id,
        name,
        dosage,
        purpose: cleanString(body.purpose, 120),
        scheduleTimes,
        instructions: cleanString(body.instructions, 240),
        prescriber: cleanString(body.prescriber, 100),
        startDate,
        status,
      };
      updateMedicationDetails(med);
      res.json({ medication: med, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not update medication.' });
    }
  });

  app.post('/api/medications/:id/change', (req: Request, res: Response) => {
    try {
      const medicationId = cleanString(req.params.id, 80);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const currentState = getFullState();
      const existing = currentState.medications.find((m) => m.id === medicationId);

      if (!existing) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      const changeType = cleanString(body.changeType, 40) as MedicationChangeType;
      if (!ALLOWED_CHANGE_TYPES.has(changeType)) {
        res.status(400).json({ error: 'Invalid medication change type.' });
        return;
      }

      const effectiveDate = cleanString(body.effectiveDate, 20);
      if (!DATE_PATTERN.test(effectiveDate)) {
        res.status(400).json({ error: 'Effective date must be YYYY-MM-DD.' });
        return;
      }

      const newName = cleanString(body.newName, 100) || existing.name;
      const newDosage =
        changeType === 'stopped'
          ? 'Stopped'
          : cleanString(body.newDosage, 60) || existing.dosage;

      const scheduleTimes =
        changeType === 'stopped'
          ? existing.scheduleTimes
          : validateScheduleTimes(body.newScheduleTimes ?? existing.scheduleTimes);

      if (!scheduleTimes) {
        res.status(400).json({ error: 'Schedule times must use HH:mm format.' });
        return;
      }

      const newStatus: Medication['status'] = changeType === 'stopped' ? 'stopped' : 'active';
      const reason = cleanString(body.reason, 400);

      const changeRecord: MedicationChange = {
        id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        medicationId,
        medicationName: changeType === 'switched' && newName !== existing.name ? `${existing.name} → ${newName}` : existing.name,
        changeType,
        effectiveDate,
        previousDosage: existing.dosage,
        newDosage,
        previousSchedule: existing.scheduleTimes.join(', '),
        newSchedule: scheduleTimes.join(', '),
        reason: reason || 'Updated medication regimen.',
        recordedAt: new Date().toISOString(),
      };

      applyMedicationChangeTransaction(
        medicationId,
        {
          name: newName,
          dosage: changeType === 'stopped' ? existing.dosage : newDosage,
          scheduleTimes,
          status: newStatus,
        },
        changeRecord
      );

      res.status(201).json({ change: changeRecord, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not record medication change.' });
    }
  });

  app.delete('/api/medications/:id', (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Missing medication ID.' });
        return;
      }
      removeMedication(id);
      res.json({ state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not delete medication.' });
    }
  });

  app.delete('/api/medication-changes/:id', (req: Request, res: Response) => {
    try {
      const id = cleanString(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Missing change ID.' });
        return;
      }
      removeMedicationChange(id);
      res.json({ state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not delete medication change entry.' });
    }
  });

  // Daily medication dose check-off
  app.post('/api/dose-logs/toggle', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const medicationId = cleanString(body.medicationId, 80);
      const date = cleanString(body.date, 20);
      const scheduledTime = cleanString(body.scheduledTime, 10);

      if (!medicationId || !DATE_PATTERN.test(date) || !TIME_PATTERN.test(scheduledTime)) {
        res.status(400).json({ error: 'Invalid dose log request.' });
        return;
      }

      const result = toggleDoseLogEntry(medicationId, date, scheduledTime);
      res.json({ ...result, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not update medication checklist.' });
    }
  });

  // Profile & preferences
  app.put('/api/profile', (req: Request, res: Response) => {
    try {
      const current = getFullState().profile;
      const validated = validateProfilePayload((req.body ?? {}) as Record<string, unknown>, current);
      if (typeof validated === 'string') {
        res.status(400).json({ error: validated });
        return;
      }
      saveProfile(validated);
      res.json({ profile: validated, state: getFullState() });
    } catch {
      res.status(500).json({ error: 'Could not update profile.' });
    }
  });

  // Reset (start fresh or reload sample data)
  app.post('/api/reset', (req: Request, res: Response) => {
    try {
      const mode = (req.body as { mode?: string } | undefined)?.mode;
      const nextState = mode === 'sample' ? createInitialSeedData() : createEmptyAppState();
      const saved = replaceAllData(nextState);
      res.json({ state: saved });
    } catch {
      res.status(500).json({ error: 'Could not reset database.' });
    }
  });

  // JSON Backup Import
  app.post('/api/import', (req: Request, res: Response) => {
    try {
      const payload = req.body as Partial<AppDataState> | undefined;
      if (
        !payload ||
        typeof payload !== 'object' ||
        !payload.profile ||
        !Array.isArray(payload.readings) ||
        !Array.isArray(payload.medications) ||
        !Array.isArray(payload.medicationChanges) ||
        !Array.isArray(payload.doseLogs)
      ) {
        res.status(400).json({ error: 'Invalid backup file format.' });
        return;
      }

      const validatedProfile = validateProfilePayload(
        payload.profile as unknown as Record<string, unknown>,
        createEmptyAppState().profile
      );
      if (typeof validatedProfile === 'string') {
        res.status(400).json({ error: validatedProfile });
        return;
      }

      const validatedReadings: BPReading[] = [];
      for (const item of payload.readings.slice(0, 5000)) {
        const v = validateReadingPayload(item as unknown as Record<string, unknown>);
        if (typeof v !== 'string') validatedReadings.push(v);
      }

      const sanitizedMeds: Medication[] = payload.medications
        .slice(0, 200)
        .filter((m) => m && typeof m.name === 'string' && typeof m.dosage === 'string')
        .map((m) => ({
          id: cleanString(m.id, 80) || `med-${Math.random().toString(36).slice(2, 8)}`,
          name: cleanString(m.name, 100),
          dosage: cleanString(m.dosage, 60),
          purpose: cleanString(m.purpose, 120),
          scheduleTimes: validateScheduleTimes(m.scheduleTimes) ?? ['08:00'],
          instructions: cleanString(m.instructions, 240),
          prescriber: cleanString(m.prescriber, 100),
          startDate: DATE_PATTERN.test(cleanString(m.startDate, 20))
            ? cleanString(m.startDate, 20)
            : new Date().toISOString().slice(0, 10),
          status: m.status === 'paused' || m.status === 'stopped' ? m.status : 'active',
        }));

      const sanitizedChanges: MedicationChange[] = payload.medicationChanges
        .slice(0, 500)
        .filter((c) => c && typeof c.medicationName === 'string')
        .map((c) => ({
          id: cleanString(c.id, 80) || `chg-${Math.random().toString(36).slice(2, 8)}`,
          medicationId: cleanString(c.medicationId, 80),
          medicationName: cleanString(c.medicationName, 120),
          changeType: ALLOWED_CHANGE_TYPES.has(c.changeType) ? c.changeType : 'increased',
          effectiveDate: DATE_PATTERN.test(cleanString(c.effectiveDate, 20))
            ? cleanString(c.effectiveDate, 20)
            : new Date().toISOString().slice(0, 10),
          previousDosage: cleanString(c.previousDosage, 60) || 'Previous',
          newDosage: cleanString(c.newDosage, 60) || 'Updated',
          previousSchedule: cleanString(c.previousSchedule, 60) || undefined,
          newSchedule: cleanString(c.newSchedule, 60) || undefined,
          reason: cleanString(c.reason, 400),
          recordedAt:
            typeof c.recordedAt === 'string' && !Number.isNaN(new Date(c.recordedAt).getTime())
              ? new Date(c.recordedAt).toISOString()
              : new Date().toISOString(),
        }));

      const sanitizedDoses: AppDataState['doseLogs'] = payload.doseLogs
        .slice(0, 10000)
        .filter(
          (l) =>
            l &&
            typeof l.medicationId === 'string' &&
            DATE_PATTERN.test(cleanString(l.date, 20)) &&
            TIME_PATTERN.test(cleanString(l.scheduledTime, 10))
        )
        .map((l) => ({
          id: cleanString(l.id, 100) || `dose-${Math.random().toString(36).slice(2, 9)}`,
          medicationId: cleanString(l.medicationId, 80),
          date: cleanString(l.date, 20),
          scheduledTime: cleanString(l.scheduledTime, 10),
          takenAt:
            typeof l.takenAt === 'string' && !Number.isNaN(new Date(l.takenAt).getTime())
              ? new Date(l.takenAt).toISOString()
              : new Date().toISOString(),
        }));

      const saved = replaceAllData({
        profile: { ...validatedProfile, isSampleData: false },
        readings: validatedReadings,
        medications: sanitizedMeds,
        medicationChanges: sanitizedChanges,
        doseLogs: sanitizedDoses,
      });

      res.json({ state: saved });
    } catch {
      res.status(500).json({ error: 'Could not restore backup file.' });
    }
  });

  // Frontend serving: Vite middleware in development, built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClearHeart server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClearHeart server:', err);
  process.exit(1);
});
