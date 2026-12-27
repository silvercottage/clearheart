<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { Lume } from '@staticcanvas/lume';
  import DoctorReportView from './components/DoctorReportView.svelte';
  import Header from './components/Header.svelte';
  import Icon from './components/Icon.svelte';
  import ImportDataModal from './components/ImportDataModal.svelte';
  import LogReadingModal from './components/LogReadingModal.svelte';
  import MedicationsView from './components/MedicationsView.svelte';
  import TodayView from './components/TodayView.svelte';
  import SettingsForm from './components/SettingsForm.svelte';
  import SettingsData from './components/SettingsData.svelte';
  import { reportRangeForDays } from './components/ReportDateRange.svelte';
  import type {
    ActiveTab,
    AppDataState,
    BPReading,
    Medication,
    MedicationChangeType,
    PatientProfile,
  } from './types/health';
  import {
    addMedicationApi,
    deleteMedicationApi,
    deleteMedicationChangeApi,
    deleteReadingApi,
    fetchAppState,
    importBackupApi,
    importReadingsApi,
    recordMedicationChangeApi,
    resetDatabaseApi,
    saveReadingApi,
    toggleDoseLogApi,
    updateMedicationApi,
    updateProfileApi,
  } from './utils/api';
  import { sentinelScrollAnchor } from './utils/sentinel';

  let activeTab = $state<ActiveTab>('today');
  let appState = $state<AppDataState | null>(null);
  let isLoading = $state(true);
  let isSaving = $state(false);
  let errorBanner = $state('');
  let toastMessage = $state('');
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let showLogModal = $state(false);
  let showImportModal = $state(false);
  let reportRange = $state(reportRangeForDays(30));
  let editingReading = $state<BPReading | null>(null);
  let isPageScrolled = $state(false);
  let systemPrefersDark = $state(false);

  const themeMode = $derived(appState?.profile.themeMode ?? 'system');
  const resolvedDark = $derived(
    themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark)
  );

  function showToast(message: string) {
    toastMessage = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMessage = '';
      toastTimer = null;
    }, 3400);
  }

  function switchTab(tab: ActiveTab) {
    activeTab = tab;
    if (typeof window !== 'undefined' && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function printReport() {
    switchTab('report');
    await tick();
    window.print();
  }

  onMount(() => {
    const lume = new Lume({
      selector: ':is([data-lume], [data-lume-content]):not(#log-reading-dialog *)',
      offset: 10,
      smart: true,
      motion: 'lift',
      showDelay: 60,
      hideDelay: 50,
    });

    const mediaQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    if (mediaQuery) {
      systemPrefersDark = mediaQuery.matches;
      const handleThemeChange = (e: MediaQueryListEvent) => {
        systemPrefersDark = e.matches;
      };
      mediaQuery.addEventListener('change', handleThemeChange);
      void (async () => {
        try {
          appState = await fetchAppState();
        } catch (err) {
          errorBanner =
            err instanceof Error
              ? err.message
              : 'Could not load health records from the local SQLite database.';
        } finally {
          isLoading = false;
        }
      })();
      return () => {
        lume.destroy();
        mediaQuery.removeEventListener('change', handleThemeChange);
      };
    }

    void (async () => {
      try {
        appState = await fetchAppState();
      } catch (err) {
        errorBanner =
          err instanceof Error
            ? err.message
            : 'Could not load health records from the local SQLite database.';
      } finally {
        isLoading = false;
      }
    })();

    return () => {
      lume.destroy();
    };
  });

  $effect(() => {
    const isLarge = appState?.profile.largeTextMode ?? false;
    document.documentElement.classList.toggle('large-text', isLarge);
  });

  $effect(() => {
    document.documentElement.classList.toggle('dark', resolvedDark);
    const accent = appState?.profile.accentColor ?? 'teal';
    document.documentElement.setAttribute('data-accent', accent);
    if (!appState) return;
    try {
      window.localStorage.setItem('clearheart_theme_mode', themeMode);
      window.localStorage.setItem('clearheart_dark_mode', resolvedDark ? '1' : '0');
      window.localStorage.setItem('clearheart_accent_color', accent);
    } catch {
      // Ignore storage errors
    }
  });

  function openLogModal(reading?: BPReading) {
    editingReading = reading ?? null;
    showLogModal = true;
  }

  let mutationQueue: Promise<unknown> = Promise.resolve();
  let pendingMutations = 0;

  async function enqueueMutation<T>(action: () => Promise<T>) {
    pendingMutations += 1;
    isSaving = true;
    const result = mutationQueue.then(async () => {
      errorBanner = '';
      return action();
    });
    mutationQueue = result.catch(() => {});

    try {
      return await result;
    } catch (err) {
      errorBanner = err instanceof Error ? err.message : 'Unable to save changes.';
      throw err;
    } finally {
      pendingMutations -= 1;
      isSaving = pendingMutations > 0;
    }
  }

  function runMutation(action: () => Promise<AppDataState>) {
    return enqueueMutation(async () => {
      appState = await action();
    });
  }

  async function handleSaveReading(payload: Omit<BPReading, 'id'> & { id?: string }) {
    const isEdit = Boolean(payload.id);
    await runMutation(() => saveReadingApi(payload));
    showLogModal = false;
    editingReading = null;
    showToast(
      isEdit
        ? `Updated reading to ${payload.systolic}/${payload.diastolic} mmHg`
        : `Saved reading: ${payload.systolic}/${payload.diastolic} mmHg`
    );
  }

  async function handleDeleteReading(id: string) {
    await runMutation(() => deleteReadingApi(id));
    showToast('Reading removed from log.');
  }

  async function handleToggleDose(medicationId: string, date: string, scheduledTime: string) {
    const med = appState?.medications.find((m) => m.id === medicationId);
    const wasTaken = appState?.doseLogs.some(
      (l) => l.medicationId === medicationId && l.date === date && l.scheduledTime === scheduledTime
    );
    await runMutation(() => toggleDoseLogApi(medicationId, date, scheduledTime));
    if (med) {
      showToast(wasTaken ? `Unchecked ${med.name}` : `Marked ${med.name} ${med.dosage} as taken`);
    }
  }

  async function handleAddMedication(payload: {
    name: string;
    dosage: string;
    purpose: string;
    scheduleTimes: string[];
    instructions: string;
    prescriber: string;
    startDate: string;
    reason?: string;
  }) {
    await runMutation(() => addMedicationApi(payload));
    showToast(`Added ${payload.name} ${payload.dosage}.`);
  }

  async function handleUpdateMedication(med: Medication) {
    await runMutation(() => updateMedicationApi(med));
    showToast(`Updated ${med.name} ${med.dosage}.`);
  }

  async function handleRecordMedicationChange(
    medicationId: string,
    payload: {
      changeType: MedicationChangeType;
      effectiveDate: string;
      newName?: string;
      newDosage: string;
      newScheduleTimes: string[];
      reason: string;
    }
  ) {
    await runMutation(() => recordMedicationChangeApi(medicationId, payload));
    showToast('Medication change recorded on timeline and trend charts.');
  }

  async function handleDeleteMedication(id: string) {
    await runMutation(() => deleteMedicationApi(id));
    showToast('Medication removed.');
  }

  async function handleDeleteChange(id: string) {
    await runMutation(() => deleteMedicationChangeApi(id));
    showToast('Change history entry removed.');
  }

  async function handleSaveProfile(profile: PatientProfile) {
    await runMutation(() => updateProfileApi(profile));
    showToast('User & monitor settings saved.');
  }

  async function handleResetData(mode: 'empty' | 'sample') {
    await runMutation(() => resetDatabaseApi(mode));
    showToast(mode === 'sample' ? 'Sample 28-day dataset loaded.' : 'Started fresh with a clean log.');
  }

  async function handleImportFullBackup(data: AppDataState) {
    await runMutation(() => importBackupApi(data));
    showToast('Full backup restored to SQLite.');
  }

  async function handleImportReadings(
    readings: (Omit<BPReading, 'id'> & { id?: string })[],
    mode: 'merge' | 'replace',
    medications?: { name: string; dosage: string; scheduleTimes?: string[] }[]
  ) {
    return enqueueMutation(async () => {
      const res = await importReadingsApi(readings, mode, medications);
      appState = res.state;
      return {
        importedCount: res.importedCount,
        importedMedicationsCount: res.importedMedicationsCount,
        skippedDuplicates: res.skippedDuplicates,
        rejectedCount: res.rejectedCount,
      };
    });
  }
</script>

<div class="min-h-screen overflow-x-clip bg-[#F7F9FA] dark:bg-[#0B1217] text-[#111C22] dark:text-slate-100 flex flex-col transition-colors">
  <!-- 1px Sentinel scroll anchor to drive sticky header elevation without window scroll listeners -->
  <div
    aria-hidden="true"
    class="h-px w-full pointer-events-none"
    {@attach sentinelScrollAnchor((scrolled) => (isPageScrolled = scrolled))}
  ></div>

  <Header
    {activeTab}
    scrolled={isPageScrolled}
    onSelectTab={switchTab}
    onOpenLogModal={() => openLogModal()}
  />

  <main class="flex-1 w-full px-4 sm:px-6 lg:px-8 pt-5 pb-8 lg:pb-12">
    {#if errorBanner}
      <div
        class="no-print mb-6 p-4 rounded-xl bg-[#FEF2F2] dark:bg-red-950/50 border border-[#FECACA] dark:border-red-900 text-sm font-medium text-[#B91C1C] dark:text-red-300 flex items-center justify-between gap-4"
        role="alert"
      >
        <span>{errorBanner}</span>
        <button
          type="button"
          onclick={() => (errorBanner = '')}
          class="text-xs font-semibold underline cursor-pointer shrink-0"
        >
          Dismiss
        </button>
      </div>
    {/if}

    {#if isLoading}
      <div class="space-y-6 animate-pulse">
        <div class="h-10 w-64 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 h-64 bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl"></div>
          <div class="lg:col-span-5 h-64 bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl"></div>
        </div>
        <div class="h-32 bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl"></div>
      </div>
    {:else if appState}
      {#if activeTab === 'today'}
        <TodayView
          profile={appState.profile}
          readings={appState.readings}
          medications={appState.medications}
          doseLogs={appState.doseLogs}
          onOpenLogModal={openLogModal}
          onDeleteReading={handleDeleteReading}
          onToggleDose={handleToggleDose}
          onNavigate={switchTab}
        />
      {:else if activeTab === 'trends'}
        {#await import('./components/TrendsView.svelte')}
          <p role="status">Loading trends…</p>
        {:then { default: TrendsView }}
          <TrendsView
            profile={appState.profile}
            readings={appState.readings}
            medications={appState.medications}
            medicationChanges={appState.medicationChanges}
            doseLogs={appState.doseLogs}
            isDark={resolvedDark}
            onOpenLogModal={() => openLogModal()}
          />
        {:catch}
          <p role="alert">Could not load trends. Reload the page and try again.</p>
        {/await}
      {:else if activeTab === 'medications'}
        <MedicationsView
          medications={appState.medications}
          medicationChanges={appState.medicationChanges}
          readings={appState.readings}
          {isSaving}
          onAddMedication={handleAddMedication}
          onUpdateMedication={handleUpdateMedication}
          onRecordChange={handleRecordMedicationChange}
          onDeleteMedication={handleDeleteMedication}
          onDeleteChange={handleDeleteChange}
        />
      {:else if activeTab === 'report'}
        <DoctorReportView {appState} bind:range={reportRange} />
      {:else if activeTab === 'settings'}
        <div class="mx-auto max-w-4xl space-y-6">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>
            <a href="#data-exports" class="text-sm font-medium text-[#0F5C6E] underline dark:text-teal-400">Data &amp; exports</a>
          </div>
          <SettingsForm profile={appState.profile} {isSaving} onSave={handleSaveProfile} />
          <SettingsData
            {appState}
            bind:range={reportRange}
            {isSaving}
            onResetData={handleResetData}
            onOpenImportModal={() => (showImportModal = true)}
            onPrint={printReport}
          />
        </div>
      {/if}
    {/if}
  </main>

  <footer class="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F171E] mt-auto mb-[calc(4rem+env(safe-area-inset-bottom))] lg:mb-0 transition-colors">
    <div class="w-full px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span>ClearHeart · Personal Blood Pressure &amp; Heart Medication Log</span>
      <span>For home tracking &amp; doctor visits — always consult a physician before changing medication.</span>
    </div>
  </footer>
</div>

{#if showLogModal && appState}
  <LogReadingModal
    profile={appState.profile}
    {editingReading}
    {isSaving}
    onClose={() => {
      showLogModal = false;
      editingReading = null;
    }}
    onSave={handleSaveReading}
  />
{/if}

{#if showImportModal}
  <ImportDataModal
    {isSaving}
    onClose={() => (showImportModal = false)}
    onImportReadings={handleImportReadings}
    onImportFullBackup={handleImportFullBackup}
  />
{/if}

{#if toastMessage}
  <div
    role="status"
    aria-live="polite"
    class="no-print toast-enter fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm bg-[#111C22] dark:bg-slate-100 text-white dark:text-[#0B1217] px-4 py-3 rounded-xl shadow-lg shadow-slate-900/20 border border-slate-800 dark:border-slate-300 flex items-center gap-3 text-sm font-medium"
  >
    <span class="w-5 h-5 rounded-full bg-emerald-500 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
      <Icon name="check" size={12} />
    </span>
    <span class="leading-snug">{toastMessage}</span>
    <button
      type="button"
      onclick={() => (toastMessage = '')}
      aria-label="Dismiss notification"
      class="ml-auto p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer shrink-0"
    >
      <Icon name="close" size={14} />
    </button>
  </div>
{/if}
