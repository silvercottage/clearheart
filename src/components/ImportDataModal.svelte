<script lang="ts">
  import type { AppDataState, BPReading } from '../types/health';
  import { classifyBP, formatDisplayDate, formatTime12h } from '../utils/clinical';
  import {
    downloadCsvTemplate,
    parseImportFile,
    type ExtractedMedication,
    type ParsedImportResult,
  } from '../utils/importParser';
  import Icon from './Icon.svelte';

  interface Props {
    isSaving: boolean;
    onClose: () => void;
    onImportReadings: (
      readings: (Omit<BPReading, 'id'> & { id?: string })[],
      mode: 'merge' | 'replace',
      medications?: ExtractedMedication[]
    ) => Promise<{
      importedCount: number;
      importedMedicationsCount: number;
      skippedDuplicates: number;
      rejectedCount: number;
    }>;
    onImportFullBackup: (backup: AppDataState) => Promise<void>;
  }

  let { isSaving, onClose, onImportReadings, onImportFullBackup }: Props = $props();

  let fileInputEl = $state<HTMLInputElement | null>(null);
  let isDragging = $state(false);
  let parsedResult = $state<ParsedImportResult | null>(null);
  let importMode = $state<'merge' | 'replace'>('merge');
  let parseError = $state('');
  let successSummary = $state('');

  async function processFile(file: File) {
    parseError = '';
    successSummary = '';
    parsedResult = null;

    if (file.size > 4 * 1024 * 1024) {
      parseError = 'File is too large (max 4 MB).';
      return;
    }

    try {
      const text = await file.text();
      const result = parseImportFile(file.name, text);
      if (result.kind !== 'full-backup' && result.readings.length === 0) {
        parseError = 'No valid blood pressure readings were found in that file.';
        return;
      }
      parsedResult = result;
      importMode = result.kind === 'full-backup' ? 'replace' : 'merge';
    } catch (err) {
      parseError = err instanceof Error ? err.message : 'Unable to parse that file.';
    }
  }

  function handleFileSelect(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      void processFile(file);
    }
    input.value = '';
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    isDragging = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  async function handleConfirmImport() {
    if (!parsedResult) return;
    parseError = '';

    try {
      if (parsedResult.kind === 'full-backup' && parsedResult.fullBackup && importMode === 'replace') {
        await onImportFullBackup(parsedResult.fullBackup);
        successSummary = `Restored full backup (${parsedResult.fullBackup.readings.length} readings and ${parsedResult.fullBackup.medications.length} medications).`;
      } else {
        const res = await onImportReadings(
          parsedResult.readings,
          importMode,
          parsedResult.medications
        );
        const dupNote =
          res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} duplicates skipped)` : '';
        const medNote =
          res.importedMedicationsCount > 0
            ? ` and ${res.importedMedicationsCount} medication${res.importedMedicationsCount === 1 ? '' : 's'}`
            : '';
        successSummary = `Imported ${res.importedCount} readings${medNote} into SQLite${dupNote}.`;
      }
      parsedResult = null;
    } catch (err) {
      parseError = err instanceof Error ? err.message : 'Import failed.';
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }

  let dateSpanText = $derived.by(() => {
    if (!parsedResult || parsedResult.readings.length === 0) return '';
    const times = parsedResult.readings
      .map((r) => new Date(r.timestamp).getTime())
      .filter((t) => !Number.isNaN(t))
      .sort((a, b) => a - b);
    if (times.length === 0) return '';
    return `${formatDisplayDate(new Date(times[0]).toISOString())} — ${formatDisplayDate(new Date(times[times.length - 1]).toISOString())}`;
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div
  class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
  role="dialog"
  aria-modal="true"
  aria-labelledby="import-modal-title"
>
  <button
    type="button"
    tabindex="-1"
    aria-label="Close dialog"
    onclick={onClose}
    class="modal-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-default"
  ></button>
  <div
    class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
  >
    <!-- Header -->
    <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
      <div>
        <h2 id="import-modal-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
          Import Readings (CSV or JSON)
        </h2>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Bring in historical monitor exports, spreadsheets, or ClearHeart JSON backups.
        </p>
      </div>
      <button
        type="button"
        onclick={onClose}
        aria-label="Close modal"
        class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
      >
        <Icon name="close" size={20} />
      </button>
    </div>

    <div class="p-6 overflow-y-auto space-y-5">
      <!-- Dropzone -->
      <input
        bind:this={fileInputEl}
        type="file"
        accept=".csv,.json,text/csv,application/json"
        onchange={handleFileSelect}
        class="hidden"
      />
      <div
        role="button"
        tabindex="0"
        onclick={() => fileInputEl?.click()}
        onkeydown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputEl?.click();
          }
        }}
        ondragover={(e) => {
          e.preventDefault();
          isDragging = true;
        }}
        ondragleave={() => (isDragging = false)}
        ondrop={handleDrop}
        class="rounded-xl border-2 border-dashed p-7 text-center transition-colors cursor-pointer {isDragging
          ? 'border-[#0F5C6E] bg-[#0F5C6E]/5 dark:border-teal-400 dark:bg-teal-400/10'
          : 'border-slate-300 dark:border-slate-700 bg-[#F7F9FA] dark:bg-[#0B1217] hover:border-[#0F5C6E] dark:hover:border-teal-400'}"
      >
        <div class="mx-auto w-11 h-11 rounded-full bg-white dark:bg-[#16222D] border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#0F5C6E] dark:text-teal-400 mb-3">
          <Icon name="upload" size={20} />
        </div>
        <p class="text-base font-semibold text-[#111C22] dark:text-slate-100">
          Drop a CSV or JSON file here, or click to browse
        </p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Supports ClearHeart exports, Omron / monitor CSVs (Date, Time, Systolic, Diastolic, Pulse), and JSON backups.
        </p>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span class="text-slate-500 dark:text-slate-400">Need a clean spreadsheet format?</span>
        <button
          type="button"
          onclick={downloadCsvTemplate}
          class="inline-flex items-center gap-1.5 font-semibold text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
        >
          <Icon name="download" size={15} />
          <span>Download Sample CSV Template</span>
        </button>
      </div>

      {#if parseError}
        <div class="p-4 rounded-xl bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900 text-sm font-medium text-[#B91C1C] dark:text-red-300" role="alert">
          {parseError}
        </div>
      {/if}

      {#if successSummary}
        <div class="p-4 rounded-xl bg-[#F0FDF4] dark:bg-emerald-950/40 border border-[#BBF7D0] dark:border-emerald-900 text-sm font-medium text-[#15803D] dark:text-emerald-300" role="status">
          {successSummary}
        </div>
      {/if}

      <!-- Live Parsed Preview -->
      {#if parsedResult}
        <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F9FA] dark:bg-[#0B1217] p-5 space-y-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p class="text-sm font-bold text-[#111C22] dark:text-slate-100">
                Ready to import: {parsedResult.fileName}
              </p>
              <p class="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {parsedResult.readings.length} valid readings
                {#if parsedResult.kind === 'full-backup' && parsedResult.fullBackup}
                  · {parsedResult.fullBackup.medications.length} medications · {parsedResult.fullBackup.medicationChanges.length} dosage changes
                {:else if parsedResult.medications && parsedResult.medications.length > 0}
                  · {parsedResult.medications.length} extracted medication{parsedResult.medications.length === 1 ? '' : 's'}
                {/if}
                {#if dateSpanText}
                  · {dateSpanText}
                {/if}
              </p>
            </div>
            {#if parsedResult.skippedRows > 0}
              <span class="text-xs font-medium text-[#B45309] dark:text-amber-400">
                {parsedResult.skippedRows} rows skipped
              </span>
            {/if}
          </div>

          <!-- Merge vs Replace Radio Selection with Clear Checked Circles -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onclick={() => (importMode = 'merge')}
              class="p-3.5 rounded-lg border text-left flex items-start gap-3 transition-colors cursor-pointer {importMode === 'merge'
                ? 'bg-white dark:bg-[#16222D] border-[#0F5C6E] dark:border-teal-400'
                : 'bg-white/60 dark:bg-[#111B24] border-slate-200 dark:border-slate-800'}"
            >
              <span
                class="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors {importMode === 'merge'
                  ? 'bg-[#0F5C6E] dark:bg-teal-500 border-[#0F5C6E] dark:border-teal-500 text-white'
                  : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
              >
                {#if importMode === 'merge'}
                  <Icon name="check" size={12} />
                {/if}
              </span>
              <div>
                <p class="text-sm font-semibold text-[#111C22] dark:text-slate-100">
                  Merge Readings
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add to existing history and automatically skip duplicate timestamps.
                </p>
              </div>
            </button>

            <button
              type="button"
              onclick={() => (importMode = 'replace')}
              class="p-3.5 rounded-lg border text-left flex items-start gap-3 transition-colors cursor-pointer {importMode === 'replace'
                ? 'bg-white dark:bg-[#16222D] border-[#0F5C6E] dark:border-teal-400'
                : 'bg-white/60 dark:bg-[#111B24] border-slate-200 dark:border-slate-800'}"
            >
              <span
                class="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors {importMode === 'replace'
                  ? 'bg-[#0F5C6E] dark:bg-teal-500 border-[#0F5C6E] dark:border-teal-500 text-white'
                  : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
              >
                {#if importMode === 'replace'}
                  <Icon name="check" size={12} />
                {/if}
              </span>
              <div>
                <p class="text-sm font-semibold text-[#111C22] dark:text-slate-100">
                  {parsedResult.kind === 'full-backup' ? 'Restore Full Backup' : 'Replace Readings'}
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {parsedResult.kind === 'full-backup'
                    ? 'Restore profile, medications, change log, and readings.'
                    : 'Clear current readings and replace with this file.'}
                </p>
              </div>
            </button>
          </div>

          {#if parsedResult.medications && parsedResult.medications.length > 0}
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <span class="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Medications detected:
              </span>
              {#each parsedResult.medications as med}
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-teal-50 dark:bg-teal-950/50 text-[#0F5C6E] dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  <span>{med.name}</span>
                  <span class="opacity-75">{med.dosage}</span>
                </span>
              {/each}
            </div>
          {/if}

          <!-- First 5 rows preview -->
          {#if parsedResult.readings.length > 0}
            <div class="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B24]">
              <table class="w-full text-left text-xs border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th class="py-2 px-3">Date &amp; Time</th>
                    <th class="py-2 px-3 text-right">BP</th>
                    <th class="py-2 px-3 text-right">Pulse</th>
                    <th class="py-2 px-3">Status</th>
                    <th class="py-2 px-3">Notes</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  {#each parsedResult.readings.slice(0, 5) as row}
                    <tr>
                      <td class="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatDisplayDate(row.timestamp)} · {formatTime12h(row.timestamp)}
                      </td>
                      <td class="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#111C22] dark:text-white whitespace-nowrap">
                        {row.systolic}/{row.diastolic}
                      </td>
                      <td class="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.pulse}
                      </td>
                      <td class="py-2 px-3 font-semibold whitespace-nowrap {classifyBP(row.systolic, row.diastolic).textColor}">
                        {classifyBP(row.systolic, row.diastolic).shortLabel}
                      </td>
                      <td class="py-2 px-3 text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                        {row.notes || '—'}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <div class="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex justify-end gap-3">
      <button
        type="button"
        onclick={onClose}
        class="min-h-[44px] px-5 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
      >
        {successSummary ? 'Done' : 'Cancel'}
      </button>
      {#if parsedResult}
        <button
          type="button"
          onclick={handleConfirmImport}
          disabled={isSaving}
          class="min-h-[44px] px-5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {isSaving ? 'Importing...' : `Import ${parsedResult.readings.length} Readings`}
        </button>
      {/if}
    </div>
  </div>
</div>
