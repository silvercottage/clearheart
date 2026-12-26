import {
  AccentColor,
  BPCategoryInfo,
  BPCategoryKey,
  BPReading,
  CuffSize,
  Medication,
  MedicationChange,
  MedicationDoseLog,
  MonitorType,
  PatientGender,
  ReadingPeriod,
  TimeRangeKey,
} from '../types/health';

export const BP_CATEGORIES: Record<BPCategoryKey, BPCategoryInfo> = {
  normal: {
    key: 'normal',
    label: 'Normal',
    shortLabel: 'Normal',
    guidance: 'Within the healthy blood pressure range (<120 and <80 mmHg).',
    textColor: 'text-[#15803D] dark:text-emerald-400',
    accentHex: '#15803D',
    softBg: 'bg-[#F0FDF4] dark:bg-emerald-950/40',
    borderHex: '#BBF7D0',
  },
  elevated: {
    key: 'elevated',
    label: 'Elevated',
    shortLabel: 'Elevated',
    guidance: 'Slightly above normal (120–129 and <80 mmHg). Keep monitoring daily.',
    textColor: 'text-[#B45309] dark:text-amber-400',
    accentHex: '#D97706',
    softBg: 'bg-[#FFFBEB] dark:bg-amber-950/35',
    borderHex: '#FDE68A',
  },
  stage1: {
    key: 'stage1',
    label: 'High · Stage 1',
    shortLabel: 'Stage 1',
    guidance: 'Stage 1 hypertension (130–139 or 80–89 mmHg). Track trends for your doctor.',
    textColor: 'text-[#C2410C] dark:text-orange-400',
    accentHex: '#EA580C',
    softBg: 'bg-[#FFF7ED] dark:bg-orange-950/35',
    borderHex: '#FED7AA',
  },
  stage2: {
    key: 'stage2',
    label: 'High · Stage 2',
    shortLabel: 'Stage 2',
    guidance: 'Stage 2 hypertension (≥140 or ≥90 mmHg). Share these logs with your physician.',
    textColor: 'text-[#B91C1C] dark:text-red-400',
    accentHex: '#DC2626',
    softBg: 'bg-[#FEF2F2] dark:bg-red-950/40',
    borderHex: '#FECACA',
  },
  crisis: {
    key: 'crisis',
    label: 'Hypertensive Crisis',
    shortLabel: 'Crisis',
    guidance:
      'Reading exceeds 180/120 mmHg. Rest quietly for 5 minutes and re-test. Contact your doctor immediately if it stays high or if experiencing chest pain or shortness of breath.',
    textColor: 'text-[#7F1D1D] dark:text-rose-300',
    accentHex: '#991B1B',
    softBg: 'bg-[#FEF2F2] dark:bg-rose-950/50',
    borderHex: '#FCA5A5',
  },
};

export function classifyBP(systolic: number, diastolic: number): BPCategoryInfo {
  if (systolic > 180 || diastolic > 120) {
    return BP_CATEGORIES.crisis;
  }
  if (systolic >= 140 || diastolic >= 90) {
    return BP_CATEGORIES.stage2;
  }
  if (systolic >= 130 || diastolic >= 80) {
    return BP_CATEGORIES.stage1;
  }
  if (systolic >= 120 && diastolic < 80) {
    return BP_CATEGORIES.elevated;
  }
  return BP_CATEGORIES.normal;
}

export function calcPulsePressure(systolic: number, diastolic: number): number {
  return Math.max(0, Math.round(systolic - diastolic));
}

export function calcMAP(systolic: number, diastolic: number): number {
  return Math.round(diastolic + (systolic - diastolic) / 3);
}

export function detectPeriodFromHour(hour: number): ReadingPeriod {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoOrDate: string): string {
  const d = isoOrDate.length === 10 ? new Date(`${isoOrDate}T12:00:00`) : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(isoOrDate: string): string {
  const d = isoOrDate.length === 10 ? new Date(`${isoOrDate}T12:00:00`) : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime12h(timeOrIso: string): string {
  if (timeOrIso.length === 5 && timeOrIso.includes(':')) {
    const [hStr, mStr] = timeOrIso.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${mStr} ${suffix}`;
  }
  const d = new Date(timeOrIso);
  if (Number.isNaN(d.getTime())) return timeOrIso;
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getDaysForRange(range: TimeRangeKey): number | null {
  switch (range) {
    case '7d':
      return 7;
    case '14d':
      return 14;
    case '30d':
      return 30;
    case '90d':
      return 90;
    case 'all':
    case 'custom':
      return null;
  }
}

export function filterReadingsByRange(readings: BPReading[], range: TimeRangeKey): BPReading[] {
  const days = getDaysForRange(range);
  const sorted = [...readings].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  if (!days) return sorted;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (days - 1));
  return sorted.filter((r) => new Date(r.timestamp).getTime() >= cutoff.getTime());
}

export function filterReadingsByCustomDates(
  readings: BPReading[],
  startDate: string,
  endDate: string
): BPReading[] {
  const start = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0;
  const end = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : Number.MAX_SAFE_INTEGER;
  return [...readings]
    .filter((r) => {
      const t = new Date(r.timestamp).getTime();
      return t >= start && t <= end;
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export interface ClinicalSummary {
  count: number;
  avgSystolic: number;
  avgDiastolic: number;
  avgPulse: number;
  avgPulsePressure: number;
  avgMAP: number;
  minSystolic: number;
  maxSystolic: number;
  minDiastolic: number;
  maxDiastolic: number;
  minPulse: number;
  maxPulse: number;
  inTargetCount: number;
  inTargetPct: number;
  morningAvg: { systolic: number; diastolic: number; count: number } | null;
  eveningAvg: { systolic: number; diastolic: number; count: number } | null;
  categoryCounts: Record<BPCategoryKey, number>;
}

export function computeClinicalSummary(
  readings: BPReading[],
  targetSystolic: number,
  targetDiastolic: number
): ClinicalSummary {
  const emptyCounts: Record<BPCategoryKey, number> = {
    normal: 0,
    elevated: 0,
    stage1: 0,
    stage2: 0,
    crisis: 0,
  };

  if (readings.length === 0) {
    return {
      count: 0,
      avgSystolic: 0,
      avgDiastolic: 0,
      avgPulse: 0,
      avgPulsePressure: 0,
      avgMAP: 0,
      minSystolic: 0,
      maxSystolic: 0,
      minDiastolic: 0,
      maxDiastolic: 0,
      minPulse: 0,
      maxPulse: 0,
      inTargetCount: 0,
      inTargetPct: 0,
      morningAvg: null,
      eveningAvg: null,
      categoryCounts: emptyCounts,
    };
  }

  let sumSys = 0;
  let sumDia = 0;
  let sumPulse = 0;
  let sumPP = 0;
  let sumMAP = 0;
  let minSys = Infinity;
  let maxSys = -Infinity;
  let minDia = Infinity;
  let maxDia = -Infinity;
  let minPulse = Infinity;
  let maxPulse = -Infinity;
  let inTargetCount = 0;

  let mSys = 0;
  let mDia = 0;
  let mCount = 0;
  let eSys = 0;
  let eDia = 0;
  let eCount = 0;

  for (const r of readings) {
    sumSys += r.systolic;
    sumDia += r.diastolic;
    sumPulse += r.pulse;
    sumPP += calcPulsePressure(r.systolic, r.diastolic);
    sumMAP += calcMAP(r.systolic, r.diastolic);

    if (r.systolic < minSys) minSys = r.systolic;
    if (r.systolic > maxSys) maxSys = r.systolic;
    if (r.diastolic < minDia) minDia = r.diastolic;
    if (r.diastolic > maxDia) maxDia = r.diastolic;
    if (r.pulse < minPulse) minPulse = r.pulse;
    if (r.pulse > maxPulse) maxPulse = r.pulse;

    if (r.systolic < targetSystolic && r.diastolic < targetDiastolic) {
      inTargetCount += 1;
    }

    const cat = classifyBP(r.systolic, r.diastolic).key;
    emptyCounts[cat] += 1;

    if (r.period === 'morning') {
      mSys += r.systolic;
      mDia += r.diastolic;
      mCount += 1;
    } else if (r.period === 'evening') {
      eSys += r.systolic;
      eDia += r.diastolic;
      eCount += 1;
    }
  }

  const n = readings.length;
  return {
    count: n,
    avgSystolic: Math.round(sumSys / n),
    avgDiastolic: Math.round(sumDia / n),
    avgPulse: Math.round(sumPulse / n),
    avgPulsePressure: Math.round(sumPP / n),
    avgMAP: Math.round(sumMAP / n),
    minSystolic: minSys,
    maxSystolic: maxSys,
    minDiastolic: minDia,
    maxDiastolic: maxDia,
    minPulse,
    maxPulse,
    inTargetCount,
    inTargetPct: Math.round((inTargetCount / n) * 100),
    morningAvg:
      mCount > 0
        ? { systolic: Math.round(mSys / mCount), diastolic: Math.round(mDia / mCount), count: mCount }
        : null,
    eveningAvg:
      eCount > 0
        ? { systolic: Math.round(eSys / eCount), diastolic: Math.round(eDia / eCount), count: eCount }
        : null,
    categoryCounts: emptyCounts,
  };
}

export interface MedChangeImpact {
  beforeCount: number;
  afterCount: number;
  beforeAvgSys: number | null;
  beforeAvgDia: number | null;
  beforeAvgPulse: number | null;
  afterAvgSys: number | null;
  afterAvgDia: number | null;
  afterAvgPulse: number | null;
  deltaSys: number | null;
  deltaDia: number | null;
}

export function computeMedChangeImpact(
  readings: BPReading[],
  change: MedicationChange,
  windowDays = 14
): MedChangeImpact {
  const changeDate = new Date(`${change.effectiveDate}T00:00:00`).getTime();
  const windowMs = windowDays * 24 * 60 * 60 * 1000;

  const before = readings.filter((r) => {
    const t = new Date(r.timestamp).getTime();
    return t >= changeDate - windowMs && t < changeDate;
  });

  const after = readings.filter((r) => {
    const t = new Date(r.timestamp).getTime();
    return t >= changeDate && t <= changeDate + windowMs;
  });

  const avg = (list: BPReading[], key: 'systolic' | 'diastolic' | 'pulse') =>
    list.length > 0 ? Math.round(list.reduce((acc, item) => acc + item[key], 0) / list.length) : null;

  const beforeAvgSys = avg(before, 'systolic');
  const beforeAvgDia = avg(before, 'diastolic');
  const beforeAvgPulse = avg(before, 'pulse');
  const afterAvgSys = avg(after, 'systolic');
  const afterAvgDia = avg(after, 'diastolic');
  const afterAvgPulse = avg(after, 'pulse');

  return {
    beforeCount: before.length,
    afterCount: after.length,
    beforeAvgSys,
    beforeAvgDia,
    beforeAvgPulse,
    afterAvgSys,
    afterAvgDia,
    afterAvgPulse,
    deltaSys: beforeAvgSys !== null && afterAvgSys !== null ? afterAvgSys - beforeAvgSys : null,
    deltaDia: beforeAvgDia !== null && afterAvgDia !== null ? afterAvgDia - beforeAvgDia : null,
  };
}

export function computeAdherenceStats(
  medications: Medication[],
  doseLogs: MedicationDoseLog[],
  days = 14
): { taken: number; scheduled: number; percentage: number } {
  const activeMeds = medications.filter((m) => m.status === 'active');
  if (activeMeds.length === 0) {
    return { taken: 0, scheduled: 0, percentage: 100 };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let scheduled = 0;
  let taken = 0;

  for (let i = 0; i < days; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateKey = toLocalDateKey(d);

    for (const med of activeMeds) {
      if (med.startDate && dateKey < med.startDate) continue;
      for (const time of med.scheduleTimes) {
        // For today, only count doses whose scheduled time has passed or already been logged
        const isLogged = doseLogs.some(
          (log) =>
            log.medicationId === med.id &&
            log.date === dateKey &&
            log.scheduledTime === time
        );

        if (i === 0) {
          const [h, m] = time.split(':').map(Number);
          const now = new Date();
          const doseTime = new Date();
          doseTime.setHours(h, m, 0, 0);
          if (now >= doseTime || isLogged) {
            scheduled += 1;
            if (isLogged) taken += 1;
          }
        } else {
          scheduled += 1;
          if (isLogged) taken += 1;
        }
      }
    }
  }

  return {
    taken,
    scheduled,
    percentage: scheduled > 0 ? Math.round((taken / scheduled) * 100) : 100,
  };
}

export function formatChangeTypeLabel(type: MedicationChange['changeType']): string {
  switch (type) {
    case 'started':
      return 'Started Medication';
    case 'increased':
      return 'Dosage Increased';
    case 'decreased':
      return 'Dosage Decreased';
    case 'schedule_changed':
      return 'Schedule Updated';
    case 'switched':
      return 'Medication Switched';
    case 'stopped':
      return 'Stopped Medication';
  }
}

export const MONITOR_TYPE_OPTIONS: {
  id: MonitorType;
  label: string;
  shortLabel: string;
  note: string;
}[] = [
  {
    id: 'upper_arm_auto',
    label: 'Upper Arm Cuff (Automatic)',
    shortLabel: 'Upper Arm Automatic',
    note: 'AHA-recommended standard for home monitoring. Sit with arm supported at heart level.',
  },
  {
    id: 'upper_arm_manual',
    label: 'Upper Arm Cuff (Manual / Aneroid)',
    shortLabel: 'Upper Arm Manual',
    note: 'Manual squeeze-bulb cuff with stethoscope or gauge.',
  },
  {
    id: 'wrist',
    label: 'Wrist Monitor',
    shortLabel: 'Wrist Monitor',
    note: 'Keep wrist relaxed and raised strictly to heart level during every reading.',
  },
  {
    id: 'wearable',
    label: 'Smartwatch / Optical Cuffless',
    shortLabel: 'Optical Wearable',
    note: 'Helpful for spotting general trends; periodically confirm with an upper-arm cuff.',
  },
  {
    id: 'kiosk',
    label: 'Pharmacy / Clinic Kiosk',
    shortLabel: 'Clinic / Pharmacy Kiosk',
    note: 'Stationary public or clinic cuff; rest 5 minutes before measuring.',
  },
];

export const CUFF_SIZE_OPTIONS: { id: CuffSize; label: string }[] = [
  { id: 'standard', label: 'Standard Adult (22–32 cm)' },
  { id: 'large', label: 'Wide / Large Adult (32–42 cm)' },
  { id: 'small', label: 'Small Adult (17–22 cm)' },
  { id: 'wrist', label: 'Wrist Cuff' },
  { id: 'na', label: 'Not Applicable' },
];

export interface AccentPaletteOption {
  id: AccentColor;
  label: string;
  lightHex: string;
  hoverHex: string;
  darkHex: string;
  darkTextHex: string;
}

export const ACCENT_COLOR_OPTIONS: AccentPaletteOption[] = [
  {
    id: 'teal',
    label: 'Teal',
    lightHex: '#0F5C6E',
    hoverHex: '#0B4654',
    darkHex: '#0D9488',
    darkTextHex: '#2DD4BF',
  },
  {
    id: 'blue',
    label: 'Ocean Blue',
    lightHex: '#1D4ED8',
    hoverHex: '#1E40AF',
    darkHex: '#2563EB',
    darkTextHex: '#60A5FA',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    lightHex: '#4338CA',
    hoverHex: '#3730A3',
    darkHex: '#4F46E5',
    darkTextHex: '#818CF8',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    lightHex: '#047857',
    hoverHex: '#065F46',
    darkHex: '#059669',
    darkTextHex: '#34D399',
  },
  {
    id: 'rose',
    label: 'Rose',
    lightHex: '#BE123C',
    hoverHex: '#9F1239',
    darkHex: '#E11D48',
    darkTextHex: '#FB7185',
  },
  {
    id: 'amber',
    label: 'Amber',
    lightHex: '#B45309',
    hoverHex: '#92400E',
    darkHex: '#D97706',
    darkTextHex: '#FBBF24',
  },
];

export function getAccentPalette(color?: AccentColor): AccentPaletteOption {
  return ACCENT_COLOR_OPTIONS.find((opt) => opt.id === color) ?? ACCENT_COLOR_OPTIONS[0];
}

export function formatGenderLabel(gender?: PatientGender): string {
  switch (gender) {
    case 'female':
      return 'Female';
    case 'male':
      return 'Male';
    default:
      return '';
  }
}

export function formatMonitorTypeLabel(type: MonitorType): string {
  return MONITOR_TYPE_OPTIONS.find((o) => o.id === type)?.label ?? 'Upper Arm Cuff (Automatic)';
}

export function formatMonitorNote(type: MonitorType): string {
  return MONITOR_TYPE_OPTIONS.find((o) => o.id === type)?.note ?? '';
}

export function formatCuffSizeLabel(size: CuffSize): string {
  return CUFF_SIZE_OPTIONS.find((o) => o.id === size)?.label ?? 'Standard Adult';
}
