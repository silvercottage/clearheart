<script lang="ts">
  import type { AppDataState } from '../types/health';
  import { downloadBackupJson } from '../utils/api';
  import { filterReadingsByCustomDates } from '../utils/clinical';
  import { downloadDoctorCsv, downloadDoctorPdf } from '../utils/exportReport';
  import Icon from './Icon.svelte';
  import ReportDateRange, { type ReportRange } from './ReportDateRange.svelte';

  interface Props {
    appState: AppDataState;
    range: ReportRange;
    isSaving: boolean;
    onPrint: () => void;
    onResetData: (mode: 'empty' | 'sample') => Promise<void>;
    onOpenImportModal: () => void;
  }

  let { appState, range = $bindable(), isSaving, onPrint, onResetData, onOpenImportModal }: Props = $props();
  let confirmingResetMode = $state(false);
  let statusNotice = $state('');
  let isDownloadingPdf = $state(false);
  const rangeValid = $derived(Boolean(range.startDate && range.endDate && range.startDate <= range.endDate));
  const reportReadings = $derived(filterReadingsByCustomDates(appState.readings, range.startDate, range.endDate));

  async function resetData(mode: 'empty' | 'sample') {
    statusNotice = '';
    try {
      await onResetData(mode);
      confirmingResetMode = false;
    } catch (err) {
      statusNotice = err instanceof Error ? err.message : 'Could not update stored data.';
    }
  }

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
        medicationChanges: appState.medicationChanges,
        doseLogs: appState.doseLogs,
        startDate: range.startDate,
        endDate: range.endDate,
      });
      statusNotice = 'Doctor PDF report downloaded.';
    } catch {
      statusNotice = 'Could not download the PDF. Try again.';
    } finally {
      isDownloadingPdf = false;
    }
  }

  function handleCsvDownload() {
    downloadDoctorCsv(appState.profile, reportReadings, range.startDate, range.endDate);
    statusNotice = 'Spreadsheet CSV downloaded.';
  }

</script>

<section id="data-exports" class="scroll-mt-20 space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111B24] sm:p-6">
  <h2 class="text-lg font-bold">Export &amp; print</h2>
  <p class="text-sm text-slate-600 dark:text-slate-400">Choose the dates for your doctor report and reading exports.</p>
  <ReportDateRange readings={appState.readings} bind:range />
  {#if !rangeValid}
    <p role="alert" class="text-sm text-red-700 dark:text-red-400">Enter a start date and an end date in order.</p>
  {/if}
  <div class="flex flex-wrap items-center gap-2.5">
    <button
      type="button"
      onclick={handlePdfDownload}
      disabled={isDownloadingPdf || !rangeValid}
      class="min-h-[44px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
    >
      <Icon name="download" size={17} />
      <span>{isDownloadingPdf ? 'Preparing PDF…' : 'Download Doctor PDF'}</span>
    </button>
    <button
      type="button"
      onclick={handleCsvDownload}
      disabled={!rangeValid}
      class="min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#16222D] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111C22] dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
    >
      <Icon name="file" size={17} />
      <span>Export CSV</span>
    </button>
    <button
      type="button"
      onclick={onPrint}
      disabled={!rangeValid}
      class="min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#16222D] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111C22] dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
    >
      <Icon name="printer" size={17} />
      <span>Print</span>
    </button>
  </div>
</section>

<!-- SQLite Import, Backup & Data Management (hidden when printing) -->
<section
  class="no-print bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
>
  <div>
    <h2 class="text-base font-bold text-[#111C22] dark:text-slate-100">
      Import &amp; Backup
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

    {#if confirmingResetMode}
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm text-[#B91C1C] dark:text-red-400 font-medium">Clear all entries?</span>
        <button
          type="button"
          disabled={isSaving}
          onclick={() => resetData('empty')}
          class="min-h-[38px] px-3 bg-[#B91C1C] text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          Yes, Start Fresh
        </button>
        <button
          type="button"
          onclick={() => (confirmingResetMode = false)}
          class="min-h-[38px] px-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    {:else}
      <button
        type="button"
        onclick={() => (confirmingResetMode = true)}
        class="min-h-[42px] px-4 py-2 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 hover:border-red-300 dark:hover:border-red-800 hover:text-[#B91C1C] dark:hover:text-red-400 text-sm font-medium text-slate-600 dark:text-slate-300 rounded-lg cursor-pointer"
      >
        Start Fresh (Clear Data)
      </button>
    {/if}

    {#if !appState.profile.isSampleData}
      <button
        type="button"
        disabled={isSaving}
        onclick={() => resetData('sample')}
        class="min-h-[42px] px-4 py-2 text-sm font-medium text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
      >
        Load Sample Data
      </button>
    {/if}
  </div>
</section>

<p class="text-sm font-medium text-[#0F5C6E] dark:text-teal-400" role="status">{statusNotice}</p>
