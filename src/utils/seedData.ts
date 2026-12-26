import { AppDataState, BPReading, Medication, MedicationChange, MedicationDoseLog } from '../types/health';
import { toLocalDateKey } from './clinical';

function daysAgoDate(daysAgo: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export function createInitialSeedData(): AppDataState {
  const lisinoprilId = 'med-lisinopril';
  const amlodipineId = 'med-amlodipine';
  const startDateStr = toLocalDateKey(daysAgoDate(60, 8, 0));
  const changeDateStr = toLocalDateKey(daysAgoDate(12, 8, 0));

  const medications: Medication[] = [
    {
      id: lisinoprilId,
      name: 'Lisinopril',
      dosage: '20 mg',
      purpose: 'ACE Inhibitor · Blood Pressure',
      scheduleTimes: ['08:00'],
      instructions: 'Take 1 tablet every morning with a glass of water.',
      prescriber: 'Dr. Elena Vance',
      startDate: startDateStr,
      status: 'active',
    },
    {
      id: amlodipineId,
      name: 'Amlodipine',
      dosage: '5 mg',
      purpose: 'Calcium Channel Blocker · Heart & BP',
      scheduleTimes: ['20:00'],
      instructions: 'Take 1 tablet in the evening after dinner.',
      prescriber: 'Dr. Elena Vance',
      startDate: startDateStr,
      status: 'active',
    },
  ];

  const medicationChanges: MedicationChange[] = [
    {
      id: 'chg-lisinopril-inc',
      medicationId: lisinoprilId,
      medicationName: 'Lisinopril',
      changeType: 'increased',
      effectiveDate: changeDateStr,
      previousDosage: '10 mg',
      newDosage: '20 mg',
      previousSchedule: '08:00',
      newSchedule: '08:00',
      reason: 'Dr. Vance increased morning Lisinopril from 10 mg to 20 mg after persistent Stage 1–2 morning readings.',
      recordedAt: daysAgoDate(12, 14, 30).toISOString(),
    },
    {
      id: 'chg-amlodipine-start',
      medicationId: amlodipineId,
      medicationName: 'Amlodipine',
      changeType: 'started',
      effectiveDate: toLocalDateKey(daysAgoDate(24, 20, 0)),
      previousDosage: 'None',
      newDosage: '5 mg',
      newSchedule: '20:00',
      reason: 'Added evening low-dose Amlodipine to smooth overnight blood pressure.',
      recordedAt: daysAgoDate(24, 16, 15).toISOString(),
    },
  ];

  // Deterministic gentle clinical curve:
  // Days 27..13 ago (before Lisinopril increase): Morning ~142/88, Evening ~136/84
  // Days 12..0 ago (after Lisinopril increase): Steadily settles down to ~123/77 morning, ~119/75 evening
  const readings: BPReading[] = [];
  const sampleNotesBefore = [
    'Slept lightly, felt slightly tired',
    'Before morning tea, rested 5 minutes',
    'Quiet evening after short walk',
    'Had soup for lunch today',
    'Feeling calm, seated at kitchen table',
    '',
  ];
  const sampleNotesAfter = [
    'Feeling much steadier this morning',
    'Rested 5 minutes before measuring',
    'Walked in the garden for 20 minutes',
    'Took morning dose with water',
    'Good energy all afternoon',
    '',
  ];

  for (let d = 26; d >= 0; d--) {
    const isAfterChange = d <= 12;
    const progressAfter = isAfterChange ? Math.min(1, (12 - d) / 8) : 0;

    // Slight deterministic variation
    const wave = ((d * 7) % 5) - 2; // -2 to +2
    const wave2 = ((d * 3) % 5) - 2;

    const baseMorningSys = isAfterChange
      ? Math.round(138 - progressAfter * 14 + wave * 2)
      : Math.round(143 + wave * 2.5);
    const baseMorningDia = isAfterChange
      ? Math.round(85 - progressAfter * 8 + wave2)
      : Math.round(88 + wave2 * 1.5);
    const morningPulse = Math.round(72 + wave);

    // Morning reading (every day)
    const morningTime = daysAgoDate(d, 8, 12 + (d % 15));
    // Only add if not in the future for today
    if (d > 0 || morningTime.getTime() <= Date.now()) {
      readings.push({
        id: `rd-am-${d}`,
        timestamp: morningTime.toISOString(),
        systolic: baseMorningSys,
        diastolic: baseMorningDia,
        pulse: morningPulse,
        arm: 'left',
        posture: 'seated',
        period: 'morning',
        afterMedication: true,
        symptoms: !isAfterChange && d === 18 ? ['Headache'] : ['None'],
        notes: isAfterChange
          ? sampleNotesAfter[d % sampleNotesAfter.length]
          : sampleNotesBefore[d % sampleNotesBefore.length],
      });
    }

    // Evening reading (most days, skip today if before evening)
    const eveningTime = daysAgoDate(d, 19, 45 + (d % 12));
    if (d > 0 && d % 5 !== 0) {
      const baseEveningSys = isAfterChange
        ? Math.round(132 - progressAfter * 12 + wave2 * 2)
        : Math.round(137 + wave2 * 2);
      const baseEveningDia = isAfterChange
        ? Math.round(82 - progressAfter * 7 + wave)
        : Math.round(84 + wave);
      readings.push({
        id: `rd-pm-${d}`,
        timestamp: eveningTime.toISOString(),
        systolic: baseEveningSys,
        diastolic: baseEveningDia,
        pulse: Math.round(69 + wave2),
        arm: 'left',
        posture: 'seated',
        period: 'evening',
        afterMedication: false,
        symptoms: ['None'],
        notes: d % 4 === 0 ? 'Measured before evening medication' : '',
      });
    }
  }

  // Adherence logs for the past 14 days (missed 1 evening dose 6 days ago for realism; leave today unchecked so user can tap it!)
  const doseLogs: MedicationDoseLog[] = [];
  for (let d = 14; d >= 1; d--) {
    const dateKey = toLocalDateKey(daysAgoDate(d, 8, 0));
    doseLogs.push({
      id: `dose-${lisinoprilId}-${dateKey}`,
      medicationId: lisinoprilId,
      date: dateKey,
      scheduledTime: '08:00',
      takenAt: daysAgoDate(d, 8, 5 + (d % 10)).toISOString(),
    });
    if (d !== 6) {
      doseLogs.push({
        id: `dose-${amlodipineId}-${dateKey}`,
        medicationId: amlodipineId,
        date: dateKey,
        scheduledTime: '20:00',
        takenAt: daysAgoDate(d, 20, 4 + (d % 12)).toISOString(),
      });
    }
  }

  return {
    profile: {
      name: 'Margaret Lin',
      gender: 'female',
      dateOfBirth: '1951-05-14',
      doctorName: 'Dr. Elena Vance, MD',
      clinicName: 'Oakridge Cardiology Clinic',
      doctorPhone: '(555) 234-8910',
      targetSystolic: 130,
      targetDiastolic: 80,
      largeTextMode: false,
      darkMode: false,
      themeMode: 'system',
      accentColor: 'teal',
      monitorType: 'upper_arm_auto',
      monitorModel: 'Omron Platinum Upper Arm',
      cuffSize: 'standard',
      defaultArm: 'left',
      defaultPosture: 'seated',
      monitorCalibratedDate: '',
      isSampleData: true,
    },
    readings,
    medications,
    medicationChanges,
    doseLogs,
  };
}

export function createEmptyAppState(): AppDataState {
  return {
    profile: {
      name: 'Patient',
      gender: 'unspecified',
      dateOfBirth: '',
      doctorName: '',
      clinicName: '',
      doctorPhone: '',
      targetSystolic: 130,
      targetDiastolic: 80,
      largeTextMode: false,
      darkMode: false,
      themeMode: 'system',
      accentColor: 'teal',
      monitorType: 'upper_arm_auto',
      monitorModel: '',
      cuffSize: 'standard',
      defaultArm: 'left',
      defaultPosture: 'seated',
      monitorCalibratedDate: '',
      isSampleData: false,
    },
    readings: [],
    medications: [],
    medicationChanges: [],
    doseLogs: [],
  };
}
