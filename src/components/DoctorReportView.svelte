<script lang="ts">
  import type {
    AppDataState,
    BPReading,
    Medication,
    MedicationChange,
    MedicationDoseLog,
  } from '../types/health';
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
  } from '../utils/clinical';
  import { sentinelReactive } from '../utils/sentinel';
  import ClearHeartLogo from './ClearHeartLogo.svelte';
  import ReportDateRange, { type ReportRange } from './ReportDateRange.svelte';
  import TermTip from './TermTip.svelte';

  let { appState, range = $bindable() }: { appState: AppDataState; range: ReportRange } = $props();
  const { startDate, endDate } = $derived(range);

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

</script>

<div class="space-y-8">
  <section class="no-print space-y-5">
    <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Doctor Report</h1>
    <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111B24] sm:p-5">
      <ReportDateRange readings={appState.readings} bind:range />
    </div>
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

</div>
