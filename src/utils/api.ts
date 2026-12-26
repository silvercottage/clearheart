import type {
  AppDataState,
  BPReading,
  Medication,
  MedicationChangeType,
  PatientProfile,
} from '../types/health';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchAppState(): Promise<AppDataState> {
  return requestJson<AppDataState>('/api/state');
}

export async function saveReadingApi(
  reading: Omit<BPReading, 'id'> & { id?: string }
): Promise<AppDataState> {
  if (reading.id) {
    const res = await requestJson<{ state: AppDataState }>(
      `/api/readings/${encodeURIComponent(reading.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(reading),
      }
    );
    return res.state;
  }

  const res = await requestJson<{ state: AppDataState }>('/api/readings', {
    method: 'POST',
    body: JSON.stringify(reading),
  });
  return res.state;
}

export async function deleteReadingApi(id: string): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>(
    `/api/readings/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.state;
}

export async function addMedicationApi(payload: {
  name: string;
  dosage: string;
  purpose: string;
  scheduleTimes: string[];
  instructions: string;
  prescriber: string;
  startDate: string;
  reason?: string;
}): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>('/api/medications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.state;
}

export async function updateMedicationApi(med: Medication): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>(
    `/api/medications/${encodeURIComponent(med.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(med),
    }
  );
  return res.state;
}

export async function recordMedicationChangeApi(
  medicationId: string,
  payload: {
    changeType: MedicationChangeType;
    effectiveDate: string;
    newName?: string;
    newDosage: string;
    newScheduleTimes: string[];
    reason: string;
  }
): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>(
    `/api/medications/${encodeURIComponent(medicationId)}/change`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.state;
}

export async function deleteMedicationApi(id: string): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>(
    `/api/medications/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.state;
}

export async function deleteMedicationChangeApi(id: string): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>(
    `/api/medication-changes/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.state;
}

export async function toggleDoseLogApi(
  medicationId: string,
  date: string,
  scheduledTime: string
): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>('/api/dose-logs/toggle', {
    method: 'POST',
    body: JSON.stringify({ medicationId, date, scheduledTime }),
  });
  return res.state;
}

export async function updateProfileApi(profile: PatientProfile): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
  return res.state;
}

export async function resetDatabaseApi(mode: 'empty' | 'sample'): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>('/api/reset', {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
  return res.state;
}

export async function importBackupApi(data: AppDataState): Promise<AppDataState> {
  const res = await requestJson<{ state: AppDataState }>('/api/import', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.state;
}

export async function importReadingsApi(
  readings: (Omit<BPReading, 'id'> & { id?: string })[],
  mode: 'merge' | 'replace',
  medications?: { name: string; dosage: string; scheduleTimes?: string[] }[]
): Promise<{
  importedCount: number;
  importedMedicationsCount: number;
  skippedDuplicates: number;
  rejectedCount: number;
  state: AppDataState;
}> {
  return requestJson('/api/readings/import', {
    method: 'POST',
    body: JSON.stringify({ readings, mode, medications }),
  });
}

export function downloadBackupJson(data: AppDataState): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `clearheart-sqlite-backup-${today}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
