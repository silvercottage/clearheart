import type {
  AppDataState,
  ArmUsed,
  BPReading,
  PostureUsed,
  ReadingPeriod,
  SymptomTag,
} from '../types/health';
import { detectPeriodFromHour } from './clinical';

const ALLOWED_SYMPTOMS: SymptomTag[] = [
  'None',
  'Lightheaded',
  'Headache',
  'Fatigue',
  'Short of breath',
  'Chest tightness',
  'Ankle swelling',
];

export interface ExtractedMedication {
  name: string;
  dosage: string;
  scheduleTimes?: string[];
}

export interface ParsedImportResult {
  kind: 'full-backup' | 'readings-json' | 'readings-csv';
  fileName: string;
  fullBackup?: AppDataState;
  readings: (Omit<BPReading, 'id'> & { id?: string })[];
  medications?: ExtractedMedication[];
  skippedRows: number;
  warnings: string[];
}

const MED_BOOLEAN_TOKENS = new Set([
  'yes',
  'no',
  'true',
  'false',
  '1',
  '0',
  'after',
  'before',
  'before dose',
  'post',
  'none',
  '-',
  'n/a',
]);

function parseMedicationNameAndDosage(
  rawName: unknown,
  rawDosage: unknown
): ExtractedMedication | null {
  const nameInput = typeof rawName === 'string' ? rawName.replace(/^'/, '').trim() : '';
  const dosageInput = typeof rawDosage === 'string' ? rawDosage.replace(/^'/, '').trim() : '';
  if (!nameInput || MED_BOOLEAN_TOKENS.has(nameInput.toLowerCase())) {
    return null;
  }

  if (dosageInput && !MED_BOOLEAN_TOKENS.has(dosageInput.toLowerCase())) {
    return {
      name: nameInput.slice(0, 100),
      dosage: dosageInput.slice(0, 60),
    };
  }

  const combinedMatch = nameInput.match(
    /^(.*?)\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?))$/i
  );
  if (combinedMatch && combinedMatch[1].trim()) {
    return {
      name: combinedMatch[1].trim().slice(0, 100),
      dosage: combinedMatch[2].trim().slice(0, 60),
    };
  }

  return {
    name: nameInput.slice(0, 100),
    dosage: 'As prescribed',
  };
}

function addUniqueMedication(
  target: Map<string, ExtractedMedication>,
  med: ExtractedMedication | null
): void {
  if (!med) return;
  const key = `${med.name.toLowerCase()}|${med.dosage.toLowerCase()}`;
  if (!target.has(key)) {
    target.set(key, med);
  }
}

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, escaped quotes, and CRLF/LF.
 */
function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const cleaned = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function parseTimestamp(dateStr: string, timeStr: string): string | null {
  const cleanDate = dateStr.replace(/^'/, '').trim();
  const cleanTime = timeStr.replace(/^'/, '').trim();

  if (!cleanDate) return null;

  // Already an ISO string or full datetime
  if (cleanDate.includes('T') || (cleanDate.includes(':') && !cleanTime)) {
    const d = new Date(cleanDate);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  const combined = cleanTime ? `${cleanDate} ${cleanTime}` : `${cleanDate} 08:00`;
  const parsed = new Date(combined);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  // Fallback for YYYY-MM-DD + 12h time like "8:15 AM"
  const match12 = cleanTime.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (match12 && /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    const ampm = match12[3].toLowerCase();
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    const d = new Date(`${cleanDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  return null;
}

function parseSymptoms(raw: unknown): SymptomTag[] {
  if (Array.isArray(raw)) {
    const valid = raw.filter(
      (s): s is SymptomTag => typeof s === 'string' && ALLOWED_SYMPTOMS.includes(s as SymptomTag)
    );
    return valid.length > 0 ? valid : ['None'];
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parts = raw
      .split(/[;|,]/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    const matched = ALLOWED_SYMPTOMS.filter((tag) =>
      parts.some((p) => tag.toLowerCase() === p)
    );
    return matched.length > 0 ? matched : ['None'];
  }
  return ['None'];
}

export function parseImportFile(fileName: string, content: string): ParsedImportResult {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();

  if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as unknown;

    // Full ClearHeart SQLite Backup
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      'profile' in parsed &&
      'readings' in parsed &&
      Array.isArray((parsed as AppDataState).readings) &&
      Array.isArray((parsed as AppDataState).medications)
    ) {
      const backup = parsed as AppDataState;
      return {
        kind: 'full-backup',
        fileName,
        fullBackup: backup,
        readings: backup.readings,
        skippedRows: 0,
        warnings: [],
      };
    }

    // Plain JSON array of reading objects (or { readings: [...] })
    const rawArray = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { readings?: unknown[] }).readings)
        ? (parsed as { readings: unknown[] }).readings
        : null;

    if (!rawArray) {
      throw new Error('JSON file must be a ClearHeart backup or an array of blood pressure readings.');
    }

    const readings: (Omit<BPReading, 'id'> & { id?: string })[] = [];
    const extractedMeds = new Map<string, ExtractedMedication>();
    let skippedRows = 0;

    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as { medications?: unknown[] }).medications)
    ) {
      for (const m of (parsed as { medications: unknown[] }).medications) {
        if (!m || typeof m !== 'object') continue;
        const mObj = m as Record<string, unknown>;
        const extracted = parseMedicationNameAndDosage(
          mObj.name ?? mObj.medication ?? mObj.medicationName,
          mObj.dosage ?? mObj.dose
        );
        if (extracted && Array.isArray(mObj.scheduleTimes)) {
          extracted.scheduleTimes = mObj.scheduleTimes.filter(
            (t): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
          );
        }
        addUniqueMedication(extractedMeds, extracted);
      }
    }

    for (const item of rawArray) {
      if (!item || typeof item !== 'object') {
        skippedRows += 1;
        continue;
      }
      const obj = item as Record<string, unknown>;
      addUniqueMedication(
        extractedMeds,
        parseMedicationNameAndDosage(
          obj.medicationName ?? obj.medName ?? obj.medication,
          obj.dosage ?? obj.dose
        )
      );
      const sys = Math.round(Number(obj.systolic ?? obj.sys ?? obj.SYS));
      const dia = Math.round(Number(obj.diastolic ?? obj.dia ?? obj.DIA));
      const pulse = Math.round(Number(obj.pulse ?? obj.heartRate ?? obj.bpm ?? 70));
      const tsRaw = String(obj.timestamp ?? obj.date ?? '');
      const ts = parseTimestamp(tsRaw, String(obj.time ?? ''));

      if (
        !ts ||
        !Number.isFinite(sys) ||
        sys < 50 ||
        sys > 300 ||
        !Number.isFinite(dia) ||
        dia < 30 ||
        dia > 200 ||
        !Number.isFinite(pulse) ||
        pulse < 25 ||
        pulse > 240
      ) {
        skippedRows += 1;
        continue;
      }

      const d = new Date(ts);
      const rawPeriod = String(obj.period ?? '').toLowerCase();
      const period: ReadingPeriod =
        rawPeriod === 'morning' || rawPeriod === 'afternoon' || rawPeriod === 'evening'
          ? (rawPeriod as ReadingPeriod)
          : detectPeriodFromHour(d.getHours());

      const rawArm = String(obj.arm ?? '').toLowerCase();
      const arm: ArmUsed = rawArm === 'right' ? 'right' : 'left';
      const rawPosture = String(obj.posture ?? '').toLowerCase();
      const posture: PostureUsed =
        rawPosture === 'standing' || rawPosture === 'lying' ? (rawPosture as PostureUsed) : 'seated';

      readings.push({
        timestamp: ts,
        systolic: sys,
        diastolic: dia,
        pulse,
        arm,
        posture,
        period,
        afterMedication: Boolean(obj.afterMedication ?? true),
        symptoms: parseSymptoms(obj.symptoms),
        notes: typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 500) : '',
      });
    }

    return {
      kind: 'readings-json',
      fileName,
      readings,
      medications: Array.from(extractedMeds.values()),
      skippedRows,
      warnings: skippedRows > 0 ? [`${skippedRows} rows skipped due to missing or out-of-range values.`] : [],
    };
  }

  // CSV parsing
  const matrix = parseCsvMatrix(content);
  if (matrix.length < 2) {
    throw new Error('CSV file needs a header row and at least one blood pressure reading row.');
  }

  const headers = matrix[0].map(normalizeHeader);
  const findCol = (aliases: string[]) =>
    headers.findIndex((h) => aliases.some((a) => h === a || h.startsWith(a)));

  const dateCol = findCol(['date', 'timestamp', 'datetime', 'recordedat', 'day']);
  const timeCol = findCol(['time', 'readingtime']);
  const sysCol = findCol(['systolic', 'sys', 'top', 'sbp']);
  const diaCol = findCol(['diastolic', 'dia', 'bottom', 'dbp']);
  const bpCombinedCol = findCol(['bp', 'bloodpressure', 'reading']);
  const pulseCol = findCol(['pulse', 'heartrate', 'hr', 'bpm']);
  const armCol = findCol(['arm', 'side']);
  const postureCol = findCol(['posture', 'position']);
  const periodCol = findCol(['period', 'timeofday']);
  const medCol = findCol(['aftermedication', 'aftermed', 'medtiming']);
  const medNameCol = findCol(['medicationname', 'medname', 'drug', 'medicine', 'rx', 'medication']);
  const dosageCol = findCol(['dosage', 'dose', 'strength']);
  const symCol = findCol(['symptoms', 'symptom']);
  const notesCol = findCol(['notes', 'note', 'comment', 'comments']);

  if (dateCol < 0 || (sysCol < 0 && bpCombinedCol < 0) || (diaCol < 0 && bpCombinedCol < 0)) {
    throw new Error(
      'Could not find required CSV columns. Expected Date, Systolic, and Diastolic (or BP like 124/78).'
    );
  }

  const readings: (Omit<BPReading, 'id'> & { id?: string })[] = [];
  const extractedMeds = new Map<string, ExtractedMedication>();
  let skippedRows = 0;

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const dateVal = row[dateCol] ?? '';
    const timeVal = timeCol >= 0 ? row[timeCol] ?? '' : '';
    const ts = parseTimestamp(dateVal, timeVal);

    let sys = sysCol >= 0 ? Number((row[sysCol] ?? '').replace(/[^\d.]/g, '')) : NaN;
    let dia = diaCol >= 0 ? Number((row[diaCol] ?? '').replace(/[^\d.]/g, '')) : NaN;

    if ((!Number.isFinite(sys) || !Number.isFinite(dia)) && bpCombinedCol >= 0) {
      const m = (row[bpCombinedCol] ?? '').match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
      if (m) {
        sys = Number(m[1]);
        dia = Number(m[2]);
      }
    }

    const rawPulse = pulseCol >= 0 ? (row[pulseCol] ?? '').replace(/[^\d.]/g, '') : '';
    const pulse = rawPulse ? Math.round(Number(rawPulse)) : 70;

    if (
      !ts ||
      !Number.isFinite(sys) ||
      sys < 50 ||
      sys > 300 ||
      !Number.isFinite(dia) ||
      dia < 30 ||
      dia > 200 ||
      !Number.isFinite(pulse) ||
      pulse < 25 ||
      pulse > 240
    ) {
      skippedRows += 1;
      continue;
    }

    const d = new Date(ts);
    const rawPeriod = periodCol >= 0 ? (row[periodCol] ?? '').toLowerCase() : '';
    const period: ReadingPeriod =
      rawPeriod.includes('morn')
        ? 'morning'
        : rawPeriod.includes('after')
          ? 'afternoon'
          : rawPeriod.includes('even') || rawPeriod.includes('night')
            ? 'evening'
            : detectPeriodFromHour(d.getHours());

    const rawArm = armCol >= 0 ? (row[armCol] ?? '').toLowerCase() : '';
    const arm: ArmUsed = rawArm.includes('right') || rawArm === 'r' ? 'right' : 'left';

    const rawPosture = postureCol >= 0 ? (row[postureCol] ?? '').toLowerCase() : '';
    const posture: PostureUsed = rawPosture.includes('stand')
      ? 'standing'
      : rawPosture.includes('ly') || rawPosture.includes('supine')
        ? 'lying'
        : 'seated';

    const rawMed = medCol >= 0 ? (row[medCol] ?? '').toLowerCase() : '';
    const afterMedication =
      rawMed === '' ? true : rawMed.includes('yes') || rawMed.includes('true') || rawMed.includes('after') || rawMed.includes('post');

    const rawNotes = notesCol >= 0 ? (row[notesCol] ?? '').replace(/^'/, '').trim() : '';

    if (medNameCol >= 0) {
      addUniqueMedication(
        extractedMeds,
        parseMedicationNameAndDosage(row[medNameCol], dosageCol >= 0 ? row[dosageCol] : '')
      );
    }

    readings.push({
      timestamp: ts,
      systolic: Math.round(sys),
      diastolic: Math.round(dia),
      pulse,
      arm,
      posture,
      period,
      afterMedication,
      symptoms: parseSymptoms(symCol >= 0 ? row[symCol] : 'None'),
      notes: rawNotes.slice(0, 500),
    });
  }

  return {
    kind: 'readings-csv',
    fileName,
    readings,
    medications: Array.from(extractedMeds.values()),
    skippedRows,
    warnings:
      skippedRows > 0
        ? [`${skippedRows} CSV rows skipped due to invalid date or out-of-range numbers.`]
        : [],
  };
}

export function downloadCsvTemplate(): void {
  const sample = [
    'Date,Time,Systolic (mmHg),Diastolic (mmHg),Heart Rate (BPM),Arm,Posture,After Medication,Medication,Dosage,Symptoms,Notes',
    '2026-12-20,08:15 AM,124,78,70,left,seated,Yes,Lisinopril,20 mg,None,Rested 5 minutes before reading',
    '2026-12-20,07:45 PM,120,76,68,left,seated,Before Dose,Amlodipine,5 mg,None,Quiet evening after walk',
  ].join('\n');

  const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'clearheart-import-template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
