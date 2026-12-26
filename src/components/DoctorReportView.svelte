<script lang="ts">
  import type {
    AppDataState,
    BPReading,
    Medication,
    MedicationChange,
    MedicationDoseLog,
  } from '../types/health';
  import { downloadBackupJson } from '../utils/api';
  import {
    calcMAP,
    calcPulsePressure,
    classifyBP,
    computeAdherenceStats,
    computeClinicalSummary,
    computeMedChangeImpact,
    filterReadingsByCustomDates,
    formatChangeTypeLabel,
    formatCuffSizeLabel,
    formatDisplayDate,
    formatGenderLabel,
    formatMonitorTypeLabel,
    formatTime12h,
    toLocalDateKey,
  } from '../utils/clinical';
  import { downloadDoctorCsv, downloadDoctorPdf } from '../utils/exportReport';
  import { sentinelReactive } from '../utils/sentinel';
  import ClearHeartLogo from './ClearHeartLogo.svelte';
  import Icon from './Icon.svelte';
  import TermTip from './TermTip.svelte';

  interface Props {
    appState: AppDataState;
    onResetData: (mode: 'empty' | 'sample') => Promise<void>;
    onOpenImportModal: () => void;
    onOpenSettings: () => void;
  }

  let { appState, onResetData, onOpenImportModal, onOpenSettings }: Props = $props();

  function daysAgoKey(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return toLocalDateKey(d);
  }

  let startDate = $state(daysAgoKey(29));
  let endDate = $state(toLocalDateKey(new Date()));
  let activeQuickRange = $state<'14' | '30' | '90' | 'all' | 'custom'>('30');
  let confirmingResetMode = $state<'empty' | 'sample' | null>(null);
  let statusNotice = $state('');
  let isDownloadingPdf = $state(false);

  function applyQuickRange(days: 14 | 30 | 90) {
    startDate = daysAgoKey(days - 1);
    endDate = toLocalDateKey(new Date());
    activeQuickRange = String(days) as '14' | '30' | '90';
  }

  function applyAllHistory() {
    if (appState.readings.length === 0) return;
    const dates = appState.readings.map((r) => toLocalDateKey(new Date(r.timestamp))).sort();
    startDate = dates[0];
    endDate = dates[dates.length - 1];
    activeQuickRange = 'all';
  }

  let reportReadings = $derived<BPReading[]>(
    filterReadingsByCustomDates(appState.readings, startDate, endDate)
  );
  let reportRows = $derived(
    reportReadings.map((r) => ({
      reading: r,
      category: classifyBP(r.systolic, r.diastolic),
      pp: calcPulsePressure(r.systolic, r.diastolic),
      map: calcMAP(r.systolic, r.diastolic),
    }))
  );
  let changeSummaryRows = $derived(
    (appState.medicationChanges as MedicationChange[]).map((chg) => ({
      change: chg,
      impact: computeMedChangeImpact(appState.readings, chg, 14),
    }))
  );

  let summary = $derived(
    computeClinicalSummary(
      reportReadings,
      appState.profile.targetSystolic,
      appState.profile.targetDiastolic
    )
  );
  let avgCategory = $derived(
    summary.count > 0 ? classifyBP(summary.avgSystolic, summary.avgDiastolic) : null
  );
  let activeMeds = $derived<Medication[]>(
    appState.medications.filter((m) => m.status === 'active')
  );
  let adherence = $derived(
    computeAdherenceStats(appState.medications, appState.doseLogs as MedicationDoseLog[], 14)
  );

  async function handlePdfDownload() {
    if (isDownloadingPdf) return;
    isDownloadingPdf = true;
    statusNotice = '';
    try {
      await downloadDoctorPdf({
        profile: appState.profile,
        readings: reportReadings,
        allReadings: appState.readings,
        medications: appState.medications,
        medicationChanges: appState.medicationChanges as MedicationChange[],
        doseLogs: appState.doseLogs,
        startDate,
        endDate,
      });
      statusNotice = 'Doctor PDF report downloaded.';
    } catch {
      statusNotice = 'Could not download the PDF. Try again.';
    } finally {
      isDownloadingPdf = false;
    }
  }

  function handleCsvDownload() {
    downloadDoctorCsv(appState.profile, reportReadings, startDate, endDate);
    statusNotice = 'Spreadsheet CSV downloaded.';
  }

  function handlePrint() {
    window.print();
  }
</script>

<div class="space-y-8">
  <!-- Controls Header (hidden when printing) -->
  <section class="no-print space-y-5">
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-slate-100 tracking-tight">
          Doctor Report &amp; Data Export
        </h1>
        <p class="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
          Generate a clean clinical PDF, CSV spreadsheet, or printed sheet for the next cardiology appointment.
        </p>
      </div>

      <button
        type="button"
        onclick={onOpenSettings}
        class="min-h-[44px] px-4 py-2 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-[#111C22] dark:text-slate-100 rounded-lg transition-colors self-start md:self-end cursor-pointer whitespace-nowrap inline-flex items-center gap-2"
      >
        <Icon name="settings" size={16} />
        <span>User &amp; Monitor Settings</span>
      </button>
    </div>

    <!-- Date Range & Export Toolbar -->
    <div class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div class="flex flex-wrap items-center gap-3 min-w-0">
        <div class="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] border border-transparent dark:border-slate-800 rounded-lg overflow-x-auto max-w-full">
          <button
            type="button"
            onclick={() => applyQuickRange(14)}
            class="min-h-[36px] px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeQuickRange === '14'
              ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
          >
            14 Days
          </button>
          <button
            type="button"
            onclick={() => applyQuickRange(30)}
            class="min-h-[36px] px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeQuickRange === '30'
              ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
          >
            30 Days
          </button>
          <button
            type="button"
            onclick={() => applyQuickRange(90)}
            class="min-h-[36px] px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeQuickRange === '90'
              ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
          >
            90 Days
          </button>
          <button
            type="button"
            onclick={applyAllHistory}
            class="min-h-[36px] px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeQuickRange === 'all'
              ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
          >
            All
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-sm w-full sm:w-auto min-w-0">
          <input
            type="date"
            bind:value={startDate}
            oninput={() => (activeQuickRange = 'custom')}
            aria-label="Report start date"
            class="flex-1 sm:flex-initial min-w-[136px] max-w-full min-h-[40px] px-3 bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg font-mono text-sm text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
          <span class="text-slate-400 shrink-0">to</span>
          <input
            type="date"
            bind:value={endDate}
            oninput={() => (activeQuickRange = 'custom')}
            aria-label="Report end date"
            class="flex-1 sm:flex-initial min-w-[136px] max-w-full min-h-[40px] px-3 bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg font-mono text-sm text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onclick={handlePdfDownload}
          disabled={isDownloadingPdf}
          class="min-h-[44px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="download" size={17} />
          <span>{isDownloadingPdf ? 'Preparing PDF…' : 'Download Doctor PDF'}</span>
        </button>
        <button
          type="button"
          onclick={handleCsvDownload}
          class="min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#16222D] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111C22] dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="file" size={17} />
          <span>Export CSV</span>
        </button>
        <button
          type="button"
          onclick={handlePrint}
          class="min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#16222D] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111C22] dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="printer" size={17} />
          <span>Print</span>
        </button>
      </div>
    </div>

    {#if statusNotice}
      <p class="text-sm font-medium text-[#0F5C6E] dark:text-teal-400" role="status">{statusNotice}</p>
    {/if}
  </section>

  <!-- Printable Clinical Report Sheet Preview -->
  <article
    {@attach sentinelReactive()}
    class="print-sheet bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-8"
  >
    <!-- Clinical Header -->
    <div class="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div class="flex items-start gap-3">
        <ClearHeartLogo size={34} class="shrink-0 mt-0.5" />
        <div>
          <p class="text-xs font-semibold text-[#0F5C6E] dark:text-teal-400 tracking-wide">
            ClearHeart · Patient Blood Pressure &amp; Medication Report
          </p>
          <h2 class="text-2xl font-bold text-[#111C22] dark:text-white mt-1">{appState.profile.name}</h2>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {#if formatGenderLabel(appState.profile.gender)}
              {formatGenderLabel(appState.profile.gender)}
              <span class="mx-1.5" aria-hidden="true">·</span>
            {/if}
            {#if appState.profile.dateOfBirth}
              <TermTip term="DOB" />: {formatDisplayDate(appState.profile.dateOfBirth)}
              <span class="mx-1.5" aria-hidden="true">·</span>
            {/if}
            Goal <TermTip term="BP" />: &lt;{appState.profile.targetSystolic}/{appState.profile.targetDiastolic} <TermTip term="mmHg" />
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitor: {formatMonitorTypeLabel(appState.profile.monitorType)}{#if appState.profile.monitorModel} ({appState.profile.monitorModel}){/if}{#if appState.profile.cuffSize !== 'na'}<span class="mx-1.5" aria-hidden="true">·</span>Cuff: {formatCuffSizeLabel(appState.profile.cuffSize)}{/if}{#if appState.profile.monitorCalibratedDate}<span class="mx-1.5" aria-hidden="true">·</span>Checked {formatDisplayDate(appState.profile.monitorCalibratedDate)}{/if}
          </p>
        </div>
      </div>

      <div class="sm:text-right text-sm text-slate-600 dark:text-slate-400 space-y-0.5">
        <p class="font-semibold text-[#111C22] dark:text-slate-100">
          {appState.profile.doctorName || 'Primary Physician'}
        </p>
        {#if appState.profile.clinicName}
          <p>{appState.profile.clinicName}</p>
        {/if}
        {#if appState.profile.doctorPhone}
          <p class="font-mono text-xs">{appState.profile.doctorPhone}</p>
        {/if}
        <p class="text-xs text-slate-500 dark:text-slate-400 pt-1 font-mono tabular-nums">
          Period: {formatDisplayDate(startDate)} — {formatDisplayDate(endDate)}
        </p>
      </div>
    </div>

    <!-- Clinical Averages Grid -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-5 pb-6 border-b border-slate-200 dark:border-slate-800">
      <div>
        <p class="text-xs text-slate-500 dark:text-slate-400">Period Average BP</p>
        <p class="text-xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
          {summary.count > 0 ? `${summary.avgSystolic}/${summary.avgDiastolic}` : '—'}
          {#if summary.count > 0}
            <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
          {/if}
        </p>
        <p class="text-xs mt-0.5 {avgCategory?.textColor ?? 'text-slate-500'} font-semibold">
          {avgCategory ? `${avgCategory.label} (n=${summary.count})` : 'No readings'}
        </p>
      </div>

      <div>
        <p class="text-xs text-slate-500 dark:text-slate-400">Morning vs. Evening</p>
        <p class="text-base font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
          AM {summary.morningAvg ? `${summary.morningAvg.systolic}/${summary.morningAvg.diastolic}` : '—'}
        </p>
        <p class="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-0.5">
          PM {summary.eveningAvg ? `${summary.eveningAvg.systolic}/${summary.eveningAvg.diastolic}` : '—'}
        </p>
      </div>

      <div>
        <p class="text-xs text-slate-500 dark:text-slate-400">Pulse / <TermTip term="PP" /> / <TermTip term="MAP" /></p>
        <p class="text-base font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
          {summary.count > 0 ? summary.avgPulse : '—'}
          {#if summary.count > 0}
            <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="BPM" /></span>
          {/if}
        </p>
        <p class="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-0.5">
          {#if summary.count > 0}
            <TermTip term="PP" /> {summary.avgPulsePressure} · <TermTip term="MAP" /> {summary.avgMAP} <TermTip term="mmHg" />
          {:else}
            —
          {/if}
        </p>
      </div>

      <div>
        <p class="text-xs text-slate-500 dark:text-slate-400">Control &amp; Adherence</p>
        <p class="text-base font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
          {summary.inTargetPct}% in target
        </p>
        <p class="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-0.5">
          {adherence.percentage}% med adherence (14d)
        </p>
      </div>
    </div>

    <!-- Active Medications & Change History -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 pb-6 border-b border-slate-200 dark:border-slate-800">
      <div>
        <h3 class="text-base font-bold text-[#111C22] dark:text-slate-100 mb-3">Active Medications</h3>
        {#if activeMeds.length === 0}
          <p class="text-sm text-slate-500 dark:text-slate-400">No active medications recorded.</p>
        {:else}
          <ul class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {#each activeMeds as med}
              <li class="py-2.5 flex justify-between gap-3">
                <div>
                  <span class="font-semibold text-[#111C22] dark:text-slate-100">{med.name}</span>
                  <span class="font-mono text-[#0F5C6E] dark:text-teal-400 ml-1.5">{med.dosage}</span>
                  {#if med.instructions}
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{med.instructions}</p>
                  {/if}
                </div>
                <span class="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {med.scheduleTimes.map(formatTime12h).join(', ')}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <div>
        <h3 class="text-base font-bold text-[#111C22] dark:text-slate-100 mb-3">
          Medication Changes &amp; 14-Day Outcome
        </h3>
        {#if changeSummaryRows.length === 0}
          <p class="text-sm text-slate-500 dark:text-slate-400">No medication adjustments recorded.</p>
        {:else}
          <ul class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {#each changeSummaryRows as item}
              <li class="py-2.5 space-y-0.5">
                <div class="flex flex-wrap justify-between gap-2">
                  <span class="font-semibold text-[#111C22] dark:text-slate-100">
                    {item.change.medicationName} ({item.change.previousDosage} → {item.change.newDosage})
                  </span>
                  <span class="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {formatDisplayDate(item.change.effectiveDate)}
                  </span>
                </div>
                <p class="text-xs text-slate-600 dark:text-slate-400">
                  {formatChangeTypeLabel(item.change.changeType)}
                  {#if item.impact.beforeAvgSys !== null && item.impact.afterAvgSys !== null}
                    <span class="mx-1" aria-hidden="true">·</span>
                    <span class="font-mono font-medium text-[#111C22] dark:text-slate-200">
                      Pre {item.impact.beforeAvgSys}/{item.impact.beforeAvgDia} → Post {item.impact.afterAvgSys}/{item.impact.afterAvgDia}
                    </span>
                  {/if}
                </p>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>

    <!-- Readings Table Preview -->
    <div>
      <h3 class="text-base font-bold text-[#111C22] dark:text-slate-100 mb-3">
        Detailed Readings ({reportRows.length} entries)
      </h3>
      {#if reportRows.length === 0}
        <p class="text-sm text-slate-500 dark:text-slate-400 py-4">
          No blood pressure readings fall within the selected dates.
        </p>
      {:else}
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th class="py-2.5 pr-4">Date &amp; Time</th>
                <th class="py-2.5 px-3 text-right"><TermTip term="SYS" /> / <TermTip term="DIA" /></th>
                <th class="py-2.5 px-3 text-right">Pulse</th>
                <th class="py-2.5 px-3 text-right"><TermTip term="PP" /> / <TermTip term="MAP" /></th>
                <th class="py-2.5 px-3"><TermTip term="AHA" /> Status</th>
                <th class="py-2.5 pl-3">Notes &amp; Context</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              {#each reportRows as row (row.reading.id)}
                <tr>
                  <td class="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatDisplayDate(row.reading.timestamp)} · {formatTime12h(row.reading.timestamp)}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#111C22] dark:text-white whitespace-nowrap">
                    {row.reading.systolic}/{row.reading.diastolic}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.reading.pulse}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.pp} / {row.map}
                  </td>
                  <td class="py-2.5 px-3 text-xs font-semibold {row.category.textColor} whitespace-nowrap">
                    {row.category.shortLabel}
                  </td>
                  <td class="py-2.5 pl-3 text-xs text-slate-600 dark:text-slate-400">
                    {row.reading.notes || `${row.reading.arm} arm, ${row.reading.posture}, ${row.reading.afterMedication ? 'after med' : 'before dose'}`}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  </article>

  <!-- SQLite Import, Backup & Data Management (hidden when printing) -->
  <section
    {@attach sentinelReactive()}
    class="no-print bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
  >
    <div>
      <h2 class="text-base font-bold text-[#111C22] dark:text-slate-100">
        Local SQLite Database · Import &amp; Backup
      </h2>
      <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
        All readings, medications, and dosage changes live locally in SQLite. Import CSV spreadsheets or JSON backups anytime.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onclick={onOpenImportModal}
        class="min-h-[42px] px-4 py-2 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-sm font-semibold text-white rounded-lg flex items-center gap-2 cursor-pointer"
      >
        <Icon name="upload" size={16} />
        <span>Import CSV or JSON</span>
      </button>

      <button
        type="button"
        onclick={() => {
          downloadBackupJson(appState);
          statusNotice = 'JSON database backup downloaded.';
        }}
        class="min-h-[42px] px-4 py-2 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-[#111C22] dark:text-slate-100 rounded-lg flex items-center gap-2 cursor-pointer"
      >
        <Icon name="download" size={16} />
        <span>Backup JSON</span>
      </button>

      {#if confirmingResetMode === 'empty'}
        <div class="flex items-center gap-2 pl-2">
          <span class="text-sm text-[#B91C1C] dark:text-red-400 font-medium">Clear all entries?</span>
          <button
            type="button"
            onclick={async () => {
              await onResetData('empty');
              confirmingResetMode = null;
              statusNotice = 'Started fresh with an empty log.';
            }}
            class="min-h-[38px] px-3 bg-[#B91C1C] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Yes, Start Fresh
          </button>
          <button
            type="button"
            onclick={() => (confirmingResetMode = null)}
            class="min-h-[38px] px-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      {:else}
        <button
          type="button"
          onclick={() => (confirmingResetMode = 'empty')}
          class="min-h-[42px] px-4 py-2 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 hover:border-red-300 dark:hover:border-red-800 hover:text-[#B91C1C] dark:hover:text-red-400 text-sm font-medium text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
        >
          Start Fresh (Clear Data)
        </button>
      {/if}

      {#if !appState.profile.isSampleData}
        <button
          type="button"
          onclick={async () => {
            await onResetData('sample');
            statusNotice = 'Sample 28-day dataset loaded.';
          }}
          class="min-h-[42px] px-4 py-2 text-sm font-medium text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
        >
          Load Sample Data
        </button>
      {/if}
    </div>
  </section>
</div>
