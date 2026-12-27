export type ArmUsed = 'left' | 'right';
export type PostureUsed = 'seated' | 'standing' | 'lying';
export type ReadingPeriod = 'morning' | 'afternoon' | 'evening';

export type SymptomTag =
  | 'None'
  | 'Lightheaded'
  | 'Headache'
  | 'Fatigue'
  | 'Short of breath'
  | 'Chest tightness'
  | 'Ankle swelling';

export interface BPReading {
  id: string;
  timestamp: string; // ISO string
  systolic: number; // mmHg
  diastolic: number; // mmHg
  pulse: number; // BPM
  arm: ArmUsed;
  posture: PostureUsed;
  period: ReadingPeriod;
  afterMedication: boolean;
  symptoms: SymptomTag[];
  notes: string;
}

export type MedicationStatus = 'active' | 'paused' | 'stopped';

export interface Medication {
  id: string;
  name: string;
  dosage: string; // e.g., "20 mg"
  purpose: string; // e.g., "ACE Inhibitor · Blood Pressure"
  scheduleTimes: string[]; // 24h HH:mm strings e.g. ["08:00"]
  instructions: string; // e.g., "Take with water after breakfast"
  prescriber: string;
  startDate: string; // YYYY-MM-DD
  status: MedicationStatus;
}

export type MedicationChangeType =
  | 'started'
  | 'increased'
  | 'decreased'
  | 'schedule_changed'
  | 'switched'
  | 'stopped';

export interface MedicationChange {
  id: string;
  medicationId: string;
  medicationName: string;
  changeType: MedicationChangeType;
  effectiveDate: string; // YYYY-MM-DD
  previousDosage: string;
  newDosage: string;
  previousSchedule?: string;
  newSchedule?: string;
  reason: string;
  recordedAt: string; // ISO string
}

export interface MedicationDoseLog {
  id: string;
  medicationId: string;
  date: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  takenAt: string; // ISO string
}

export type MonitorType =
  | 'upper_arm_auto'
  | 'upper_arm_manual'
  | 'wrist'
  | 'wearable'
  | 'kiosk';

export type CuffSize = 'standard' | 'large' | 'small' | 'wrist' | 'na';

export type ThemeMode = 'system' | 'light' | 'dark';

export type AccentColor = 'teal' | 'blue' | 'indigo' | 'emerald' | 'rose' | 'amber';

export type PatientGender = 'unspecified' | 'female' | 'male';

export interface PatientProfile {
  name: string;
  gender: PatientGender;
  dateOfBirth: string; // YYYY-MM-DD
  doctorName: string;
  clinicName: string;
  doctorPhone: string;
  targetSystolic: number;
  targetDiastolic: number;
  largeTextMode: boolean;
  darkMode: boolean;
  themeMode: ThemeMode;
  accentColor: AccentColor;
  monitorType: MonitorType;
  monitorModel: string;
  cuffSize: CuffSize;
  defaultArm: ArmUsed;
  defaultPosture: PostureUsed;
  monitorCalibratedDate: string; // YYYY-MM-DD or ''
  isSampleData: boolean;
}

export interface AppDataState {
  profile: PatientProfile;
  readings: BPReading[];
  medications: Medication[];
  medicationChanges: MedicationChange[];
  doseLogs: MedicationDoseLog[];
}

export type TimeRangeKey = '7d' | '14d' | '30d' | '90d' | 'all' | 'custom';

export type ActiveTab = 'today' | 'trends' | 'medications' | 'report' | 'settings';

export type BPCategoryKey = 'normal' | 'elevated' | 'stage1' | 'stage2' | 'crisis';

export interface BPCategoryInfo {
  key: BPCategoryKey;
  label: string;
  shortLabel: string;
  guidance: string;
  textColor: string;
  accentHex: string;
  softBg: string;
  borderHex: string;
}
