<script lang="ts">
  import { onMount } from 'svelte';
  import type {
    ActiveTab,
    BPReading,
    Medication,
    MedicationDoseLog,
    PatientProfile,
  } from '../types/health';
  import {
    calcMAP,
    calcPulsePressure,
    classifyBP,
    computeAdherenceStats,
    computeClinicalSummary,
    filterReadingsByRange,
    formatDisplayDate,
    formatMonitorTypeLabel,
    formatTime12h,
    toLocalDateKey,
  } from '../utils/clinical';
  import { sentinelOnEnter, sentinelReactive, sentinelScene } from '../utils/sentinel';
  import Icon from './Icon.svelte';
  import TermTip from './TermTip.svelte';

  interface Props {
    profile: PatientProfile;
    readings: BPReading[];
    medications: Medication[];
    doseLogs: MedicationDoseLog[];
    onOpenLogModal: (reading?: BPReading) => void;
    onDeleteReading: (id: string) => Promise<void>;
    onToggleDose: (medicationId: string, date: string, scheduledTime: string) => Promise<void>;
    onNavigate: (tab: ActiveTab) => void;
  }

  let {
    profile,
    readings,
    medications,
    doseLogs,
    onOpenLogModal,
    onDeleteReading,
    onToggleDose,
    onNavigate,
  }: Props = $props();

  let searchQuery = $state('');
  let periodFilter = $state<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  let confirmingDeleteId = $state<string | null>(null);
  let togglingDoseKey = $state<string | null>(null);
  let visibleRowCount = $state(25);
  let dismissedSampleNotice = $state(false);

  let now = $state(new Date());
  const todayKey = $derived(toLocalDateKey(now));
  const todayReadable = $derived(now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }));
  const lastWeekKey = $derived.by(() => {
    const date = new Date(now.getTime());
    date.setDate(date.getDate() - 7);
    return toLocalDateKey(date);
  });
  const lastWeekReading = $derived.by(() => {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    let closestReading: BPReading | undefined;
    let closestDistance = Infinity;

    for (const reading of readings) {
      const date = new Date(reading.timestamp);
      if (toLocalDateKey(date) !== lastWeekKey) continue;

      const distance = Math.abs(date.getHours() * 60 + date.getMinutes() - currentMinutes);
      if (distance < closestDistance) {
        closestReading = reading;
        closestDistance = distance;
      }
    }

    return closestReading;
  });

  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(timer);
  });

  function getGreeting(): string {
    const h = now.getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  interface TodayDoseItem {
    key: string;
    medication: Medication;
    scheduledTime: string;
    takenLog: MedicationDoseLog | undefined;
    isTaken: boolean;
    isDueOrOverdue: boolean;
  }

  let todayDoses = $derived.by(() => {
    const activeMeds = medications.filter((m) => m.status === 'active');
    const items: TodayDoseItem[] = [];

    for (const med of activeMeds) {
      for (const time of med.scheduleTimes) {
        const takenLog = doseLogs.find(
          (l) => l.medicationId === med.id && l.date === todayKey && l.scheduledTime === time
        );
        const [h, m] = time.split(':').map(Number);
        const schedDate = new Date(now.getTime());
        schedDate.setHours(h, m, 0, 0);
        items.push({
          key: `${med.id}-${time}`,
          medication: med,
          scheduledTime: time,
          takenLog,
          isTaken: Boolean(takenLog),
          isDueOrOverdue: !takenLog && now >= schedDate,
        });
      }
    }

    return items.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
  });

  let overdueDoses = $derived(todayDoses.filter((d) => d.isDueOrOverdue));
  let takenCountToday = $derived(todayDoses.filter((d) => d.isTaken).length);
  let todayProgressPct = $derived(
    todayDoses.length > 0 ? Math.round((takenCountToday / todayDoses.length) * 100) : 0
  );

  let last14Readings = $derived(filterReadingsByRange(readings, '14d'));
  let summary14 = $derived(
    computeClinicalSummary(last14Readings, profile.targetSystolic, profile.targetDiastolic)
  );
  let adherence14 = $derived(computeAdherenceStats(medications, doseLogs, 14));
  let latestReading = $derived(readings.length > 0 ? readings[0] : null);
  let latestCategory = $derived(
    latestReading ? classifyBP(latestReading.systolic, latestReading.diastolic) : null
  );
  let avgCategory14 = $derived(
    summary14.count > 0 ? classifyBP(summary14.avgSystolic, summary14.avgDiastolic) : null
  );

  let filteredReadings = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    return readings.filter((r) => {
      if (periodFilter !== 'all' && r.period !== periodFilter) return false;
      if (!q) return true;
      const cat = classifyBP(r.systolic, r.diastolic).label.toLowerCase();
      return (
        r.notes.toLowerCase().includes(q) ||
        r.symptoms.some((s) => s.toLowerCase().includes(q)) ||
        cat.includes(q) ||
        `${r.systolic}/${r.diastolic}`.includes(q) ||
        formatDisplayDate(r.timestamp).toLowerCase().includes(q)
      );
    });
  });

  // Precompute display rows to avoid deprecated Svelte {@const} tags
  let visibleReadingRows = $derived(
    filteredReadings.slice(0, visibleRowCount).map((r) => ({
      reading: r,
      category: classifyBP(r.systolic, r.diastolic),
      symptomsList: r.symptoms.filter((s) => s !== 'None'),
      pp: calcPulsePressure(r.systolic, r.diastolic),
      map: calcMAP(r.systolic, r.diastolic),
    }))
  );

  $effect(() => {
    // Reset pagination when search or period filter changes
    searchQuery;
    periodFilter;
    visibleRowCount = 25;
  });

  function loadMoreRows() {
    if (visibleRowCount < filteredReadings.length) {
      visibleRowCount = Math.min(filteredReadings.length, visibleRowCount + 25);
    }
  }

  async function handleToggleDoseClick(item: TodayDoseItem) {
    togglingDoseKey = item.key;
    try {
      await onToggleDose(item.medication.id, todayKey, item.scheduledTime);
    } finally {
      togglingDoseKey = null;
    }
  }

  async function handleConfirmDelete(id: string) {
    await onDeleteReading(id);
    confirmingDeleteId = null;
  }
</script>

{#snippet readingActions(reading: BPReading)}
  {#if confirmingDeleteId === reading.id}
    <div class="inline-flex items-center gap-2">
      <button
        type="button"
        onclick={() => handleConfirmDelete(reading.id)}
        class="min-h-[44px] lg:min-h-[36px] px-3 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-md cursor-pointer"
      >
        Delete
      </button>
      <button
        type="button"
        onclick={() => (confirmingDeleteId = null)}
        class="min-h-[44px] lg:min-h-[36px] px-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white cursor-pointer"
      >
        Cancel
      </button>
    </div>
  {:else}
    <div class="inline-flex items-center gap-1">
      <button
        type="button"
        onclick={() => onOpenLogModal(reading)}
        aria-label="Edit reading"
        class="min-h-[44px] min-w-[44px] lg:min-h-[40px] lg:min-w-[40px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#0F5C6E] dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
      >
        <Icon name="edit" size={16} />
      </button>
      <button
        type="button"
        onclick={() => (confirmingDeleteId = reading.id)}
        aria-label="Delete reading"
        class="min-h-[44px] min-w-[44px] lg:min-h-[40px] lg:min-w-[40px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#B91C1C] dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
      >
        <Icon name="trash" size={16} />
      </button>
    </div>
  {/if}
{/snippet}

<div class="space-y-8">
  <!-- Hero Greeting Row -->
  <section class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
    <div>
      <p class="text-sm font-medium text-slate-500 dark:text-slate-400">{todayReadable}</p>
      <h1 class="text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-slate-100 tracking-tight mt-1">
        {getGreeting()}, {profile.name}
      </h1>
      <p class="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
        Goal blood pressure set with {profile.doctorName || 'your doctor'}:
        <span class="font-mono tabular-nums font-medium text-[#111C22] dark:text-slate-100">
          below {profile.targetSystolic}/{profile.targetDiastolic} <TermTip term="mmHg" />
        </span>
      </p>
    </div>
  </section>

  <!-- Sample data notice -->
  {#if profile.isSampleData && !dismissedSampleNotice}
    <section
      class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <strong class="font-semibold text-[#111C22] dark:text-slate-100">Sample 28-day log loaded.</strong>
        Update your profile or clear sample readings in Settings.
      </p>
      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onclick={() => onNavigate('settings')}
          class="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#0F5C6E] dark:text-teal-400 bg-[#F7F9FA] dark:bg-[#0B1217] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Open Settings
        </button>
        <button
          type="button"
          onclick={() => (dismissedSampleNotice = true)}
          aria-label="Dismiss sample data notice"
          class="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    </section>
  {/if}

  <!-- Overdue medication reminder (shown when a scheduled dose time has passed) -->
  {#if overdueDoses.length > 0}
    <section
      class="bg-[#FFFBEB] dark:bg-amber-950/35 border border-[#FDE68A] dark:border-amber-800/70 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      role="status"
    >
      <div class="flex items-start gap-3">
        <div class="mt-0.5 text-[#B45309] dark:text-amber-400 shrink-0">
          <Icon name="clock" size={22} />
        </div>
        <div>
          <h2 class="text-base font-bold text-[#92400E] dark:text-amber-300">
            Medication Reminder · {overdueDoses.length}
            {overdueDoses.length === 1 ? 'dose due' : 'doses due'}
          </h2>
          <p class="text-[15px] text-[#78350F] dark:text-amber-200/90 mt-0.5">
            {overdueDoses
              .map((d) => `${d.medication.name} ${d.medication.dosage} (${formatTime12h(d.scheduledTime)})`)
              .join(' · ')}
          </p>
        </div>
      </div>

      {#if overdueDoses.length === 1}
        <button
          type="button"
          onclick={() => handleToggleDoseClick(overdueDoses[0])}
          disabled={togglingDoseKey !== null}
          class="min-h-[44px] px-5 py-2.5 bg-[#B45309] hover:bg-[#92400E] dark:bg-amber-600 dark:hover:bg-amber-500 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Mark {overdueDoses[0].medication.name} Taken
        </button>
      {/if}
    </section>
  {/if}

  <!-- Primary 2-Column Workspace: Latest Reading first on mobile, side-by-side on desktop -->
  <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
    <!-- Left 7 Cols (Desktop) / Second (Mobile): Today's Medication Checklist -->
    <div
      {@attach sentinelReactive()}
      class="order-2 lg:order-1 lg:col-span-7 bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl min-w-0 p-4 sm:p-6 flex flex-col"
    >
      <div class="pb-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
        <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <div>
            <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">Today's Heart Medications</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {takenCountToday} of {todayDoses.length} doses taken today
              {#if adherence14.scheduled > 0}
                <span class="mx-1.5" aria-hidden="true">·</span>
                {adherence14.percentage}% adherence (14 days)
              {/if}
            </p>
          </div>
          <button
            type="button"
            onclick={() => onNavigate('medications')}
            class="text-sm font-medium text-[#0F5C6E] dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage &amp; Changes
          </button>
        </div>

        {#if todayDoses.length > 0}
          <div
            class="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={todayProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily medication progress"
          >
            <div
              class="h-full rounded-full transition-all duration-300 {todayProgressPct === 100
                ? 'bg-[#15803D] dark:bg-emerald-400'
                : 'bg-[#0F5C6E] dark:bg-teal-400'}"
              style="width: {todayProgressPct}%"
            ></div>
          </div>
        {/if}
      </div>

      {#if todayDoses.length === 0}
        <div class="py-10 text-center flex-1 flex flex-col items-center justify-center">
          <p class="text-base font-medium text-slate-700 dark:text-slate-200">
            No daily medications scheduled yet
          </p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
            Add daily heart or blood pressure prescriptions to get simple one-tap reminders.
          </p>
          <button
            type="button"
            onclick={() => onNavigate('medications')}
            class="mt-4 min-h-[44px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Add Medication
          </button>
        </div>
      {:else}
        <ul class="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
          {#each todayDoses as item (item.key)}
            <li class="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span class="text-base font-bold text-[#111C22] dark:text-slate-100">
                    {item.medication.name}
                  </span>
                  <span class="text-sm font-mono tabular-nums font-medium text-[#0F5C6E] dark:text-teal-400">
                    {item.medication.dosage}
                  </span>
                </div>
                <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  <span class="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                    {formatTime12h(item.scheduledTime)}
                  </span>
                  {#if item.medication.instructions}
                    <span class="mx-1.5" aria-hidden="true">·</span>
                    <span>{item.medication.instructions}</span>
                  {/if}
                </p>
              </div>

              <button
                type="button"
                role="checkbox"
                aria-checked={item.isTaken}
                onclick={() => handleToggleDoseClick(item)}
                disabled={togglingDoseKey !== null}
                class="min-h-[48px] px-4 py-2.5 rounded-lg text-[15px] font-semibold transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer border {item.isTaken
                  ? 'bg-[#F0FDF4] dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-300 border-[#BBF7D0] dark:border-emerald-800 hover:bg-[#DCFCE7] dark:hover:bg-emerald-950/80'
                  : item.isDueOrOverdue
                    ? 'bg-[#0F5C6E] dark:bg-teal-600 text-white border-[#0F5C6E] dark:border-teal-500 hover:bg-[#0B4654] dark:hover:bg-teal-500'
                    : 'bg-white dark:bg-[#0B1217] text-[#111C22] dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}"
              >
                <span
                  class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {item.isTaken
                    ? 'bg-[#15803D] dark:bg-emerald-400 border-[#15803D] dark:border-emerald-400 text-white dark:text-[#0B1217]'
                    : item.isDueOrOverdue
                      ? 'border-white/80 bg-transparent'
                      : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
                >
                  {#if item.isTaken}
                    <Icon name="check" size={12} />
                  {/if}
                </span>
                {#if item.isTaken && item.takenLog}
                  <span>Taken · {formatTime12h(item.takenLog.takenAt)}</span>
                {:else}
                  <span>Mark Taken</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <!-- Right 5 Cols (Desktop) / First (Mobile): Latest Reading Focal Card -->
    <div
      {@attach sentinelReactive()}
      class="order-1 lg:order-2 lg:col-span-5 bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl min-w-0 p-4 sm:p-6 flex flex-col justify-between"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">Latest Reading</h2>
        {#if latestReading}
          <span class="text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatDisplayDate(latestReading.timestamp)} · {formatTime12h(latestReading.timestamp)}
          </span>
        {/if}
      </div>

      {#if latestReading && latestCategory}
        <div class="py-6 space-y-5 flex-1 flex flex-col justify-center">
          <div>
            <div class="flex flex-wrap items-baseline gap-x-2">
              <span class="text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight text-[#111C22] dark:text-white">
                {latestReading.systolic}/{latestReading.diastolic}
              </span>
              <span class="text-base font-medium text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
            </div>
            <p class="mt-2 text-base font-bold {latestCategory.textColor}">
              {latestCategory.label}
            </p>
            <p class="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {latestCategory.guidance}
            </p>
          </div>

          <div class="grid grid-cols-3 gap-2 sm:gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p class="text-xs text-slate-500 dark:text-slate-400">Heart Rate</p>
              <p class="text-lg font-semibold font-mono tabular-nums text-[#111C22] dark:text-white mt-0.5">
                {latestReading.pulse}
                <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="BPM" /></span>
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-500 dark:text-slate-400">Pulse Pressure</p>
              <p class="text-lg font-semibold font-mono tabular-nums text-[#111C22] dark:text-white mt-0.5">
                {calcPulsePressure(latestReading.systolic, latestReading.diastolic)}
                <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-500 dark:text-slate-400">Mean Arterial</p>
              <p class="text-lg font-semibold font-mono tabular-nums text-[#111C22] dark:text-white mt-0.5">
                {calcMAP(latestReading.systolic, latestReading.diastolic)}
                <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
              </p>
            </div>
          </div>

          <p class="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {latestReading.arm === 'left' ? 'Left arm' : 'Right arm'}
            <span class="mx-1.5" aria-hidden="true">·</span>
            <span class="capitalize">{latestReading.posture}</span>
            <span class="mx-1.5" aria-hidden="true">·</span>
            {latestReading.afterMedication ? 'After medication' : 'Before dose'}
            <span class="mx-1.5" aria-hidden="true">·</span>
            <span>{profile.monitorModel || formatMonitorTypeLabel(profile.monitorType)}</span>
          </p>
        </div>
      {:else}
        <div class="py-10 text-center flex-1 flex flex-col items-center justify-center">
          <p class="text-base font-medium text-slate-700 dark:text-slate-200">
            No blood pressure readings yet
          </p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Record a reading to see your blood pressure and pulse here.
          </p>
        </div>
      {/if}

      <section class="py-4 border-t border-slate-100 dark:border-slate-800">
        <h3 class="text-sm font-semibold text-[#111C22] dark:text-slate-100">This time last week</h3>
        {#if lastWeekReading}
          <p class="mt-1 flex flex-wrap items-baseline gap-x-2">
            <strong class="text-xl font-mono tabular-nums text-[#111C22] dark:text-white">
              {lastWeekReading.systolic}/{lastWeekReading.diastolic}
            </strong>
            <span class="text-sm text-slate-600 dark:text-slate-400"><TermTip term="mmHg" /></span>
          </p>
          <p class="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            <time datetime={lastWeekReading.timestamp}>
              {formatDisplayDate(lastWeekReading.timestamp)} · {formatTime12h(lastWeekReading.timestamp)}
            </time>
          </p>
        {:else}
          <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
            No reading on {formatDisplayDate(lastWeekKey)}.
          </p>
        {/if}
      </section>

      <div class="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onclick={() => onOpenLogModal()}
          class="flex-1 min-h-[48px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[15px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Icon name="plus" size={18} />
          <span>Record New Reading</span>
        </button>
        {#if latestReading}
          <button
            type="button"
            onclick={() => onOpenLogModal(latestReading)}
            aria-label="Edit latest reading"
            class="min-h-[48px] px-3.5 py-2.5 bg-white dark:bg-[#16222D] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111C22] dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Icon name="edit" size={16} />
            <span>Edit</span>
          </button>
        {/if}
      </div>
    </div>
  </section>

  <!-- 14-Day Clinical Metrics Strip (reactive + staggered scene via @staticcanvas/sentinel) -->
  <section
    {@attach sentinelReactive()}
    class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
      <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">14-Day Clinical Metrics</h2>
      <button
        type="button"
        onclick={() => onNavigate('trends')}
        class="text-sm font-medium text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
      >
        Explore Detailed Charts
      </button>
    </div>

    <div
      {@attach sentinelScene('[data-sentinel-item]', 55)}
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-5"
    >
      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">14-Day Average BP</p>
        {#if summary14.count > 0 && avgCategory14}
          <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            {summary14.avgSystolic}/{summary14.avgDiastolic}
            <span class="text-sm font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
          </p>
          <p class="text-sm mt-1">
            <span class="font-semibold {avgCategory14.textColor}">{avgCategory14.shortLabel}</span>
            <span class="text-slate-400 mx-1.5" aria-hidden="true">·</span>
            <span class="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              {summary14.count} readings
            </span>
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">No readings in last 14 days</p>
        {/if}
      </div>

      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Morning vs. Evening</p>
        {#if summary14.morningAvg || summary14.eveningAvg}
          <p class="text-lg font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1.5">
            AM {summary14.morningAvg ? `${summary14.morningAvg.systolic}/${summary14.morningAvg.diastolic}` : '—'}
          </p>
          <p class="text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
            PM {summary14.eveningAvg ? `${summary14.eveningAvg.systolic}/${summary14.eveningAvg.diastolic}` : '—'}
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">Log AM &amp; PM readings to compare</p>
        {/if}
      </div>

      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Heart Rate &amp; Vascular</p>
        {#if summary14.count > 0}
          <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            {summary14.avgPulse}
            <span class="text-sm font-normal text-slate-500 dark:text-slate-400"><TermTip term="BPM" /></span>
          </p>
          <p class="text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
            <TermTip term="PP" /> {summary14.avgPulsePressure} · <TermTip term="MAP" /> {summary14.avgMAP} <TermTip term="mmHg" />
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">Pulse, <TermTip term="PP" />, and <TermTip term="MAP" /></p>
        {/if}
      </div>

      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Readings Within Goal</p>
        {#if summary14.count > 0}
          <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            {summary14.inTargetPct}%
          </p>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary14.inTargetCount} of {summary14.count} below {profile.targetSystolic}/{profile.targetDiastolic}
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Target &lt;{profile.targetSystolic}/{profile.targetDiastolic}
          </p>
        {/if}
      </div>
    </div>
  </section>

  <!-- Reading history with incremental scroll loading -->
  <section
    {@attach sentinelReactive()}
    class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
  >
    <div class="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">Daily Readings Log</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Showing {visibleReadingRows.length} of {filteredReadings.length} matching readings
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <!-- Live Search -->
        <div class="relative flex-1 sm:flex-initial">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
            <Icon name="search" size={16} />
          </span>
          <input
            type="search"
            aria-label="Search readings"
            bind:value={searchQuery}
            placeholder="Search notes, status, date..."
            class="min-h-[44px] pl-10 pr-4 w-full sm:w-56 bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-[#111C22] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#111B24] focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>

        <!-- Period Filter Segmented Control -->
        <div class="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] border border-transparent dark:border-slate-800 rounded-lg">
          {#each [
            { id: 'all', label: 'All' },
            { id: 'morning', label: 'Morning' },
            { id: 'afternoon', label: 'Afternoon' },
            { id: 'evening', label: 'Evening' },
          ] as opt}
            <button
              type="button"
              onclick={() => (periodFilter = opt.id as typeof periodFilter)}
              aria-pressed={periodFilter === opt.id}
              class="min-h-[36px] px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer {periodFilter === opt.id
                ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
            >
              {opt.label}
            </button>
          {/each}
        </div>

      </div>
    </div>

    {#if filteredReadings.length === 0}
      <div class="p-12 text-center">
        <p class="text-base font-medium text-slate-700 dark:text-slate-200">
          {readings.length === 0 ? 'No blood pressure readings recorded yet' : 'No readings match your filter'}
        </p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {readings.length === 0
            ? 'Every logged or imported reading is saved safely to the local SQLite database.'
            : 'Try clearing the search box or switching back to All times of day.'}
        </p>
        {#if readings.length === 0}
          <div class="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onclick={() => onOpenLogModal()}
              class="min-h-[44px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Log First Reading
            </button>
          </div>
        {/if}
      </div>
    {:else}
      <ul class="divide-y divide-slate-100 dark:divide-slate-800 lg:hidden">
        {#each visibleReadingRows as row (row.reading.id)}
          <li class="min-w-0 space-y-3 px-4 py-4">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <time datetime={row.reading.timestamp} class="text-sm font-medium">
                {formatDisplayDate(row.reading.timestamp)}
                <span class="text-slate-600 dark:text-slate-400">· {formatTime12h(row.reading.timestamp)}</span>
              </time>
              <span class="text-sm font-semibold {row.category.textColor}">{row.category.shortLabel}</span>
            </div>

            <dl class="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt class="text-slate-600 dark:text-slate-400">Blood pressure</dt>
                <dd class="font-mono tabular-nums">
                  <strong class="text-lg">{row.reading.systolic}/{row.reading.diastolic}</strong>
                  <span class="text-xs text-slate-600 dark:text-slate-400"><TermTip term="mmHg" /></span>
                </dd>
              </div>
              <div>
                <dt class="text-slate-600 dark:text-slate-400">Pulse</dt>
                <dd class="font-mono tabular-nums">
                  <strong class="text-lg">{row.reading.pulse}</strong>
                  <span class="text-xs text-slate-600 dark:text-slate-400"><TermTip term="BPM" /></span>
                </dd>
              </div>
            </dl>

            <div class="relative">
              <details class="text-sm">
                <summary class="min-h-[44px] w-fit cursor-pointer rounded-md py-3 pr-2 font-medium text-[#0F5C6E] dark:text-teal-400">
                  Reading details
                </summary>
                <div class="space-y-2 pt-2 text-slate-700 dark:text-slate-300">
                  <p class="break-words">
                    <span class="capitalize">{row.reading.period}</span>
                    · {row.reading.arm === 'left' ? 'Left' : 'Right'} arm
                    · {row.reading.posture}
                    · {row.reading.afterMedication ? 'After medication' : 'Before dose'}
                  </p>
                  <p>
                    <TermTip term="PP" /> {row.pp} · <TermTip term="MAP" /> {row.map} <TermTip term="mmHg" />
                  </p>
                  {#if row.symptomsList.length > 0}
                    <p><strong>Symptoms</strong> {row.symptomsList.join(', ')}</p>
                  {/if}
                  {#if row.reading.notes}
                    <p class="whitespace-pre-wrap break-words"><strong>Notes</strong> {row.reading.notes}</p>
                  {/if}
                </div>
              </details>
              <div class={confirmingDeleteId === row.reading.id ? 'flex justify-end' : 'absolute right-0 top-0'}>
                {@render readingActions(row.reading)}
              </div>
            </div>
          </li>
        {/each}
      </ul>

      <div class="hidden overflow-x-auto lg:block">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] text-xs font-semibold text-slate-600 dark:text-slate-400">
              <th class="py-3.5 px-4 sm:px-6">Date &amp; Time</th>
              <th class="py-3.5 px-3 sm:px-4 text-right"><TermTip term="BP" /> (<TermTip term="mmHg" />)</th>
              <th class="py-3.5 px-3 sm:px-4 text-right">Pulse</th>
              <th class="py-3.5 px-4 text-right hidden sm:table-cell"><TermTip term="PP" /> / <TermTip term="MAP" /></th>
              <th class="py-3.5 px-3 sm:px-4">Category</th>
              <th class="py-3.5 px-4 hidden lg:table-cell">Context &amp; Notes</th>
              <th class="py-3.5 px-4 sm:px-6 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-[15px]">
            {#each visibleReadingRows as row (row.reading.id)}
              <tr class="hover:bg-[#F7F9FA]/80 dark:hover:bg-slate-800/40 transition-colors">
                <td class="py-4 px-4 sm:px-6 whitespace-nowrap">
                  <div class="font-medium text-[#111C22] dark:text-slate-100">
                    {formatDisplayDate(row.reading.timestamp)}
                  </div>
                  <div class="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 capitalize">
                    {formatTime12h(row.reading.timestamp)} · {row.reading.period}
                  </div>
                </td>
                <td class="py-4 px-3 sm:px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <span class="text-base font-bold text-[#111C22] dark:text-white">
                    {row.reading.systolic}/{row.reading.diastolic}
                  </span>
                </td>
                <td class="py-4 px-3 sm:px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {row.reading.pulse} <span class="text-xs text-slate-400"><TermTip term="BPM" /></span>
                </td>
                <td class="py-4 px-4 text-right font-mono tabular-nums text-sm text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                  {row.pp} / {row.map}
                </td>
                <td class="py-4 px-3 sm:px-4 whitespace-nowrap">
                  <span class="text-sm font-semibold {row.category.textColor}">
                    {row.category.shortLabel}
                  </span>
                </td>
                <td class="py-4 px-4 hidden lg:table-cell max-w-xs">
                  <div class="text-sm text-slate-700 dark:text-slate-300 truncate">
                    {row.reading.notes || `${row.reading.arm === 'left' ? 'Left' : 'Right'} arm · ${row.reading.posture} · ${row.reading.afterMedication ? 'After med' : 'Before dose'}`}
                  </div>
                  {#if row.symptomsList.length > 0}
                    <div class="text-xs text-[#C2410C] dark:text-orange-400 mt-0.5">
                      Symptoms: {row.symptomsList.join(', ')}
                    </div>
                  {/if}
                </td>
                <td class="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                  {@render readingActions(row.reading)}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      {#if visibleRowCount < filteredReadings.length}
        <div
          {@attach sentinelOnEnter(loadMoreRows)}
          class="py-4 px-6 border-t border-slate-100 dark:border-slate-800 text-center"
        >
          <button
            type="button"
            onclick={loadMoreRows}
            class="text-sm font-medium text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
          >
            Load more readings ({filteredReadings.length - visibleRowCount} remaining)
          </button>
        </div>
      {/if}
    {/if}
  </section>
</div>
