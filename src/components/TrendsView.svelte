<script lang="ts">
  import ApexCharts, { type ApexOptions } from 'apexcharts';
  import type {
    BPReading,
    Medication,
    MedicationChange,
    MedicationDoseLog,
    PatientProfile,
    TimeRangeKey,
  } from '../types/health';
  import {
    BP_CATEGORIES,
    calcMAP,
    calcPulsePressure,
    classifyBP,
    computeAdherenceStats,
    computeClinicalSummary,
    computeMedChangeImpact,
    filterReadingsByCustomDates,
    formatChangeTypeLabel,
    formatDisplayDate,
    formatShortDate,
    getAccentPalette,
    toLocalDateKey,
  } from '../utils/clinical';
  import { sentinelReactive, sentinelScene } from '../utils/sentinel';
  import Icon from './Icon.svelte';
  import TermTip from './TermTip.svelte';

  interface Props {
    profile: PatientProfile;
    readings: BPReading[];
    medications: Medication[];
    medicationChanges: MedicationChange[];
    doseLogs: MedicationDoseLog[];
    isDark?: boolean;
    onOpenLogModal: () => void;
    onOpenImportModal: () => void;
  }

  let {
    profile,
    readings,
    medications,
    medicationChanges,
    doseLogs,
    isDark,
    onOpenLogModal,
    onOpenImportModal,
  }: Props = $props();

  type ChartViewMode = 'timeline' | 'am_pm' | 'vascular' | 'zones';

  function shiftDateKey(dateKey: string, deltaDays: number): string {
    const d = new Date(`${dateKey}T12:00:00`);
    d.setDate(d.getDate() + deltaDays);
    return toLocalDateKey(d);
  }

  function daysBetweenInclusive(start: string, end: string): number {
    const s = new Date(`${start}T12:00:00`).getTime();
    const e = new Date(`${end}T12:00:00`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
    return Math.max(1, Math.round((e - s) / (24 * 60 * 60 * 1000)) + 1);
  }

  const todayKey = toLocalDateKey(new Date());

  let timeRange = $state<TimeRangeKey>('30d');
  let startDate = $state(shiftDateKey(todayKey, -29));
  let endDate = $state(todayKey);
  let chartMode = $state<ChartViewMode>('timeline');
  let selectedChangeId = $state<string>('');
  let chartHostEl = $state<HTMLDivElement | null>(null);

  // Explicit interactive series check-circle state
  let showSystolic = $state(true);
  let showDiastolic = $state(true);
  let showGoalLines = $state(true);
  let showMedMarkers = $state(true);

  let showPulseSeries = $state(true);
  let showMapSeries = $state(true);
  let showPpSeries = $state(true);

  function selectPreset(preset: Exclude<TimeRangeKey, 'custom'>) {
    timeRange = preset;
    if (preset === 'all') {
      if (readings.length > 0) {
        const sortedTimes = readings
          .map((r) => toLocalDateKey(new Date(r.timestamp)))
          .sort();
        startDate = sortedTimes[0];
        endDate = sortedTimes[sortedTimes.length - 1] > todayKey ? sortedTimes[sortedTimes.length - 1] : todayKey;
      } else {
        startDate = shiftDateKey(todayKey, -29);
        endDate = todayKey;
      }
      return;
    }

    const span = preset === '7d' ? 7 : preset === '14d' ? 14 : preset === '30d' ? 30 : 90;
    endDate = todayKey;
    startDate = shiftDateKey(todayKey, -(span - 1));
  }

  function handleCustomStartChange(val: string) {
    if (!val) return;
    startDate = val;
    if (endDate < val) endDate = val;
    timeRange = 'custom';
  }

  function handleCustomEndChange(val: string) {
    if (!val) return;
    endDate = val;
    if (startDate > val) startDate = val;
    timeRange = 'custom';
  }

  function stepHistoricalWindow(direction: -1 | 1) {
    const span = daysBetweenInclusive(startDate, endDate);
    const nextStart = shiftDateKey(startDate, direction * span);
    const nextEnd = shiftDateKey(endDate, direction * span);
    startDate = nextStart;
    endDate = nextEnd;
    timeRange = 'custom';
  }

  function jumpToLatest() {
    const span = daysBetweenInclusive(startDate, endDate);
    endDate = todayKey;
    startDate = shiftDateKey(todayKey, -(span - 1));
    if (span === 7) timeRange = '7d';
    else if (span === 14) timeRange = '14d';
    else if (span === 30) timeRange = '30d';
    else if (span === 90) timeRange = '90d';
    else timeRange = 'custom';
  }

  $effect(() => {
    if (medicationChanges.length > 0 && !medicationChanges.some((c) => c.id === selectedChangeId)) {
      selectedChangeId = medicationChanges[0].id;
    }
  });

  let activeSpanDays = $derived(daysBetweenInclusive(startDate, endDate));
  let isViewingPast = $derived(endDate < todayKey);

  let filteredReadings = $derived(
    timeRange === 'all'
      ? [...readings].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      : filterReadingsByCustomDates(readings, startDate, endDate)
  );
  let chronologicalReadings = $derived([...filteredReadings].reverse());

  // Prior period comparison (equal length immediately before startDate)
  let priorReadings = $derived.by(() => {
    if (timeRange === 'all') return [];
    const prevEnd = shiftDateKey(startDate, -1);
    const prevStart = shiftDateKey(prevEnd, -(activeSpanDays - 1));
    return filterReadingsByCustomDates(readings, prevStart, prevEnd);
  });

  let summary = $derived(
    computeClinicalSummary(filteredReadings, profile.targetSystolic, profile.targetDiastolic)
  );
  let priorSummary = $derived(
    computeClinicalSummary(priorReadings, profile.targetSystolic, profile.targetDiastolic)
  );
  let periodDeltaSys = $derived(
    summary.count > 0 && priorSummary.count > 0
      ? summary.avgSystolic - priorSummary.avgSystolic
      : null
  );
  let periodDeltaDia = $derived(
    summary.count > 0 && priorSummary.count > 0
      ? summary.avgDiastolic - priorSummary.avgDiastolic
      : null
  );

  let avgCategory = $derived(
    summary.count > 0 ? classifyBP(summary.avgSystolic, summary.avgDiastolic) : null
  );
  let adherence = $derived(computeAdherenceStats(medications, doseLogs, Math.min(90, activeSpanDays)));

  let morningSurgeDiff = $derived(
    summary.morningAvg && summary.eveningAvg
      ? summary.morningAvg.systolic - summary.eveningAvg.systolic
      : null
  );

  let selectedChange = $derived(
    medicationChanges.find((c) => c.id === selectedChangeId) ?? null
  );
  let selectedChangeImpact = $derived(
    selectedChange ? computeMedChangeImpact(readings, selectedChange, 14) : null
  );
  let selectedChangeImproved = $derived(
    selectedChangeImpact?.deltaSys !== null && selectedChangeImpact?.deltaSys !== undefined
      ? selectedChangeImpact.deltaSys <= 0
      : false
  );

  // Earliest & latest historical dates available across all saved readings
  let historicalSpanText = $derived.by(() => {
    if (readings.length === 0) return '';
    const dates = readings.map((r) => toLocalDateKey(new Date(r.timestamp))).sort();
    return `${formatDisplayDate(dates[0])} — ${formatDisplayDate(dates[dates.length - 1])}`;
  });

  interface DailyPoint {
    dateKey: string;
    label: string;
    sys: number;
    dia: number;
    pulse: number;
    pp: number;
    map: number;
    count: number;
  }

  let dailySeries = $derived.by(() => {
    const byDay = new Map<string, BPReading[]>();
    for (const r of chronologicalReadings) {
      const key = toLocalDateKey(new Date(r.timestamp));
      const arr = byDay.get(key) ?? [];
      arr.push(r);
      byDay.set(key, arr);
    }

    const points: DailyPoint[] = [];
    for (const [dateKey, list] of byDay.entries()) {
      const avg = (vals: number[]) =>
        vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
      const sys = avg(list.map((r) => r.systolic));
      const dia = avg(list.map((r) => r.diastolic));

      points.push({
        dateKey,
        label: formatShortDate(dateKey),
        sys,
        dia,
        pulse: avg(list.map((r) => r.pulse)),
        pp: calcPulsePressure(sys, dia),
        map: calcMAP(sys, dia),
        count: list.length,
      });
    }
    return points;
  });

  let visibleChangeMarkers = $derived.by(() => {
    if (dailySeries.length === 0) return [];
    const firstKey = dailySeries[0].dateKey;
    const lastKey = dailySeries[dailySeries.length - 1].dateKey;
    const markers: { label: string; xCategory: string; detail: string; dateKey: string }[] = [];

    for (const chg of medicationChanges) {
      if (chg.effectiveDate >= firstKey && chg.effectiveDate <= lastKey) {
        const match = dailySeries.find((p) => p.dateKey >= chg.effectiveDate);
        if (match) {
          markers.push({
            xCategory: match.label,
            label: `${chg.medicationName} ${chg.newDosage}`,
            detail: `${formatChangeTypeLabel(chg.changeType)} (${chg.previousDosage} → ${chg.newDosage})`,
            dateKey: chg.effectiveDate,
          });
        }
      }
    }
    return markers;
  });

  // Render ApexCharts reactively whenever mode, series check toggles, dates, or dark mode changes
  $effect(() => {
    const container = chartHostEl;
    const seriesData = dailySeries;
    const mode = chartMode;
    const sum = summary;
    const markers = visibleChangeMarkers;
    const dark = isDark ?? profile.darkMode;
    const targetSys = profile.targetSystolic;
    const targetDia = profile.targetDiastolic;

    // Reactive dependencies for circle checkboxes
    const incSys = showSystolic;
    const incDia = showDiastolic;
    const incGoal = showGoalLines;
    const incMeds = showMedMarkers;
    const incPulse = showPulseSeries;
    const incMap = showMapSeries;
    const incPp = showPpSeries;

    if (!container || seriesData.length === 0) return;

    const textColor = dark ? '#94A3B8' : '#475569';
    const gridColor = dark ? '#1E293B' : '#E2E8F0';
    const accentPalette = getAccentPalette(profile.accentColor);
    const sysColor = dark ? accentPalette.darkTextHex : accentPalette.lightHex;
    const diaColor = dark ? '#94A3B8' : '#475569';
    const pulseColor = dark ? '#F87171' : '#B91C1C';
    const mapColor = dark ? '#38BDF8' : '#0369A1';
    const ppColor = dark ? '#FBBF24' : '#B45309';

    let options: ApexOptions;

    if (mode === 'timeline') {
      const activeSeries: { name: string; data: number[] }[] = [];
      const activeColors: string[] = [];

      if (incSys) {
        activeSeries.push({ name: 'Systolic (Top)', data: seriesData.map((p) => p.sys) });
        activeColors.push(sysColor);
      }
      if (incDia) {
        activeSeries.push({ name: 'Diastolic (Bottom)', data: seriesData.map((p) => p.dia) });
        activeColors.push(diaColor);
      }

      const yaxisAnnotations = incGoal
        ? [
            {
              y: targetSys,
              borderColor: sysColor,
              strokeDashArray: 5,
              label: {
                borderColor: sysColor,
                style: {
                  color: '#FFFFFF',
                  background: dark ? accentPalette.darkHex : accentPalette.lightHex,
                  fontSize: '11px',
                  fontFamily: 'IBM Plex Mono, monospace',
                },
                text: `Goal <${targetSys}`,
              },
            },
            {
              y: targetDia,
              borderColor: diaColor,
              strokeDashArray: 4,
              label: {
                borderColor: diaColor,
                style: {
                  color: '#FFFFFF',
                  background: dark ? '#334155' : '#475569',
                  fontSize: '11px',
                  fontFamily: 'IBM Plex Mono, monospace',
                },
                text: `Goal <${targetDia}`,
              },
            },
          ]
        : [];

      const xaxisAnnotations = incMeds
        ? markers.map((m) => ({
            x: m.xCategory,
            borderColor: '#D97706',
            strokeDashArray: 4,
            label: {
              borderColor: '#D97706',
              orientation: 'horizontal',
              style: {
                color: dark ? '#FEF3C7' : '#78350F',
                background: dark ? '#78350F' : '#FFFBEB',
                fontSize: '11px',
                fontWeight: 600,
                fontFamily: 'DM Sans, sans-serif',
              },
              text: m.label,
            },
          }))
        : [];

      options = {
        chart: {
          type: 'area',
          height: 365,
          background: 'transparent',
          fontFamily: 'DM Sans, sans-serif',
          toolbar: {
            show: true,
            tools: {
              download: true,
              selection: true,
              zoom: true,
              zoomin: true,
              zoomout: true,
              pan: true,
              reset: true,
            },
          },
          animations: { speed: 260 },
        },
        theme: { mode: dark ? 'dark' : 'light' },
        series: activeSeries,
        colors: activeColors,
        stroke: { curve: 'smooth', width: 2.75 },
        fill: {
          type: 'gradient',
          gradient: {
            shadeIntensity: 1,
            opacityFrom: dark ? 0.24 : 0.16,
            opacityTo: 0.02,
            stops: [0, 95, 100],
          },
        },
        markers: {
          size: 4,
          strokeWidth: 2,
          strokeColors: dark ? '#0F171E' : '#FFFFFF',
          hover: { size: 6 },
        },
        dataLabels: { enabled: false },
        legend: { show: false },
        grid: { borderColor: gridColor, strokeDashArray: 3 },
        xaxis: {
          categories: seriesData.map((p) => p.label),
          labels: {
            style: { colors: textColor, fontFamily: 'IBM Plex Mono, monospace', fontSize: '11px' },
          },
          axisBorder: { color: gridColor },
          axisTicks: { color: gridColor },
        },
        yaxis: {
          min: 50,
          max: Math.max(165, ...seriesData.map((p) => p.sys + 12)),
          title: {
            text: 'mmHg',
            style: { color: textColor, fontWeight: 500 },
          },
          labels: {
            style: { colors: textColor, fontFamily: 'IBM Plex Mono, monospace', fontSize: '11px' },
          },
        },
        annotations: {
          yaxis: yaxisAnnotations,
          xaxis: xaxisAnnotations,
        },
        tooltip: {
          theme: dark ? 'dark' : 'light',
          shared: true,
          y: {
            formatter: (val: number) => `${val} mmHg`,
          },
        },
        noData: {
          text: 'Select Systolic or Diastolic above to display the trend line.',
          style: { color: textColor, fontSize: '14px' },
        },
      };
    } else if (mode === 'am_pm') {
      const activeSeries: { name: string; data: number[] }[] = [];
      const activeColors: string[] = [];
      if (incSys) {
        activeSeries.push({
          name: 'Systolic (mmHg)',
          data: [sum.morningAvg?.systolic ?? 0, sum.eveningAvg?.systolic ?? 0],
        });
        activeColors.push(sysColor);
      }
      if (incDia) {
        activeSeries.push({
          name: 'Diastolic (mmHg)',
          data: [sum.morningAvg?.diastolic ?? 0, sum.eveningAvg?.diastolic ?? 0],
        });
        activeColors.push(diaColor);
      }

      options = {
        chart: {
          type: 'bar',
          height: 350,
          background: 'transparent',
          fontFamily: 'DM Sans, sans-serif',
          toolbar: { show: false },
        },
        theme: { mode: dark ? 'dark' : 'light' },
        series: activeSeries,
        colors: activeColors,
        plotOptions: {
          bar: {
            borderRadius: 7,
            columnWidth: '42%',
            dataLabels: { position: 'top' },
          },
        },
        dataLabels: {
          enabled: true,
          offsetY: -22,
          style: {
            fontSize: '12px',
            fontFamily: 'IBM Plex Mono, monospace',
            colors: [dark ? '#E2E8F0' : '#111C22'],
          },
        },
        legend: { show: false },
        grid: { borderColor: gridColor, strokeDashArray: 3 },
        xaxis: {
          categories: ['Morning Average', 'Evening Average'],
          labels: {
            style: {
              colors: dark ? '#E2E8F0' : '#111C22',
              fontSize: '13px',
              fontWeight: 600,
            },
          },
        },
        yaxis: {
          min: 0,
          max: Math.max(165, (sum.morningAvg?.systolic ?? 140) + 20, (sum.eveningAvg?.systolic ?? 140) + 20),
          title: { text: 'mmHg', style: { color: textColor } },
          labels: {
            style: { colors: textColor, fontFamily: 'IBM Plex Mono, monospace', fontSize: '11px' },
          },
        },
        tooltip: {
          theme: dark ? 'dark' : 'light',
          y: { formatter: (val: number) => `${val} mmHg` },
        },
        noData: {
          text: 'Select Systolic or Diastolic above to compare AM vs. PM.',
          style: { color: textColor, fontSize: '14px' },
        },
      };
    } else if (mode === 'vascular') {
      const activeSeries: { name: string; data: number[] }[] = [];
      const activeColors: string[] = [];
      const dashArray: number[] = [];

      if (incPulse) {
        activeSeries.push({ name: 'Heart Rate (BPM)', data: seriesData.map((p) => p.pulse) });
        activeColors.push(pulseColor);
        dashArray.push(0);
      }
      if (incMap) {
        activeSeries.push({ name: 'Mean Arterial Pressure (MAP)', data: seriesData.map((p) => p.map) });
        activeColors.push(mapColor);
        dashArray.push(0);
      }
      if (incPp) {
        activeSeries.push({ name: 'Pulse Pressure (SYS − DIA)', data: seriesData.map((p) => p.pp) });
        activeColors.push(ppColor);
        dashArray.push(5);
      }

      options = {
        chart: {
          type: 'line',
          height: 355,
          background: 'transparent',
          fontFamily: 'DM Sans, sans-serif',
          toolbar: { show: true },
        },
        theme: { mode: dark ? 'dark' : 'light' },
        series: activeSeries,
        colors: activeColors,
        stroke: { curve: 'smooth', width: 2.5, dashArray },
        markers: { size: 3.5, strokeWidth: 2, strokeColors: dark ? '#0F171E' : '#FFFFFF' },
        legend: { show: false },
        grid: { borderColor: gridColor, strokeDashArray: 3 },
        xaxis: {
          categories: seriesData.map((p) => p.label),
          labels: {
            style: { colors: textColor, fontFamily: 'IBM Plex Mono, monospace', fontSize: '11px' },
          },
        },
        yaxis: {
          min: 30,
          max: 125,
          labels: {
            style: { colors: textColor, fontFamily: 'IBM Plex Mono, monospace', fontSize: '11px' },
          },
        },
        tooltip: { theme: dark ? 'dark' : 'light', shared: true },
        noData: {
          text: 'Select a vascular metric above to view its trend.',
          style: { color: textColor, fontSize: '14px' },
        },
      };
    } else {
      const zoneKeys = ['normal', 'elevated', 'stage1', 'stage2', 'crisis'] as const;
      options = {
        chart: {
          type: 'bar',
          height: 330,
          background: 'transparent',
          fontFamily: 'DM Sans, sans-serif',
          toolbar: { show: false },
        },
        theme: { mode: dark ? 'dark' : 'light' },
        series: [
          {
            name: 'Readings',
            data: zoneKeys.map((k) => sum.categoryCounts[k]),
          },
        ],
        colors: zoneKeys.map((k) => BP_CATEGORIES[k].accentHex),
        plotOptions: {
          bar: {
            horizontal: true,
            distributed: true,
            borderRadius: 6,
            barHeight: '55%',
          },
        },
        dataLabels: {
          enabled: true,
          formatter: (val: number) => {
            const pct = sum.count > 0 ? Math.round((val / sum.count) * 100) : 0;
            return `${val} (${pct}%)`;
          },
          style: {
            fontFamily: 'IBM Plex Mono, monospace',
            fontSize: '12px',
          },
        },
        legend: { show: false },
        grid: { borderColor: gridColor, strokeDashArray: 3 },
        xaxis: {
          categories: zoneKeys.map((k) => BP_CATEGORIES[k].label),
          labels: {
            style: { colors: textColor, fontFamily: 'IBM Plex Mono, monospace', fontSize: '11px' },
          },
        },
        yaxis: {
          labels: {
            style: {
              colors: dark ? '#E2E8F0' : '#111C22',
              fontSize: '13px',
              fontWeight: 600,
            },
          },
        },
        tooltip: {
          theme: dark ? 'dark' : 'light',
          y: {
            formatter: (val: number) => {
              const pct = sum.count > 0 ? Math.round((val / sum.count) * 100) : 0;
              return `${val} readings (${pct}%)`;
            },
          },
        },
      };
    }

    const chart = new ApexCharts(container, options);
    void chart.render();

    return () => {
      chart.destroy();
    };
  });

  const presets: { id: Exclude<TimeRangeKey, 'custom'>; label: string }[] = [
    { id: '7d', label: '7 Days' },
    { id: '14d', label: '14 Days' },
    { id: '30d', label: '30 Days' },
    { id: '90d', label: '90 Days' },
    { id: 'all', label: 'All History' },
  ];

  const chartViews: { id: ChartViewMode; label: string }[] = [
    { id: 'timeline', label: 'BP Timeline' },
    { id: 'am_pm', label: 'Morning vs. Evening' },
    { id: 'vascular', label: 'Pulse & Vascular' },
    { id: 'zones', label: 'AHA Zones' },
  ];
</script>

<div class="space-y-8">
  <!-- Header & Timeframe Presets -->
  <section class="space-y-4">
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-slate-100 tracking-tight">
          Trends &amp; Clinical Metrics
        </h1>
        <p class="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
          Scope into any timeframe, toggle individual metrics, and compare readings around medication changes.
        </p>
      </div>

      <div class="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#111B24] border border-transparent dark:border-slate-800 rounded-lg self-start md:self-end overflow-x-auto max-w-full">
        {#each presets as p}
          <button
            type="button"
            onclick={() => selectPreset(p.id)}
            class="min-h-[38px] px-3.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer {timeRange === p.id
              ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Dedicated Historical Date Range Scoping Bar -->
    <div class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div class="flex flex-wrap items-center gap-3">
        <div class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111C22] dark:text-slate-200">
          <Icon name="calendar" size={16} class="text-[#0F5C6E] dark:text-teal-400" />
          <span>Scope Window:</span>
        </div>

        <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
          <input
            type="date"
            value={startDate}
            oninput={(e) => handleCustomStartChange(e.currentTarget.value)}
            aria-label="Start date"
            class="flex-1 sm:flex-initial min-w-[136px] max-w-full min-h-[40px] px-3 bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg font-mono text-sm text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
          <span class="text-sm text-slate-400 shrink-0">to</span>
          <input
            type="date"
            value={endDate}
            oninput={(e) => handleCustomEndChange(e.currentTarget.value)}
            aria-label="End date"
            class="flex-1 sm:flex-initial min-w-[136px] max-w-full min-h-[40px] px-3 bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg font-mono text-sm text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>

        <span class="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {activeSpanDays} {activeSpanDays === 1 ? 'day' : 'days'} · {filteredReadings.length} readings
        </span>
      </div>

      <!-- Historical Period Step Controls -->
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={() => stepHistoricalWindow(-1)}
          class="min-h-[40px] px-3 bg-[#F7F9FA] dark:bg-[#0B1217] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-[#111C22] dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Icon name="chevron-left" size={16} />
          <span>Previous {activeSpanDays}d</span>
        </button>

        <button
          type="button"
          onclick={() => stepHistoricalWindow(1)}
          disabled={!isViewingPast}
          class="min-h-[40px] px-3 bg-[#F7F9FA] dark:bg-[#0B1217] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-[#111C22] dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
        >
          <span>Next {activeSpanDays}d</span>
          <Icon name="chevron-right" size={16} />
        </button>

        {#if isViewingPast}
          <button
            type="button"
            onclick={jumpToLatest}
            class="min-h-[40px] px-3 text-sm font-semibold text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Jump to Latest
          </button>
        {/if}
      </div>
    </div>

    {#if historicalSpanText}
      <p class="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
        Available historical data in SQLite: {historicalSpanText} ({readings.length} total entries)
      </p>
    {/if}
  </section>

  <!-- 4-Column Metric Breakdown Strip (staggered scene + reactive scroll) -->
  <section
    {@attach sentinelReactive()}
    class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
  >
    <div
      {@attach sentinelScene('[data-sentinel-item]', 55)}
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
    >
      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Scoped Average <TermTip term="BP" /></p>
        {#if summary.count > 0 && avgCategory}
          <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            {summary.avgSystolic}/{summary.avgDiastolic}
            <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
          </p>
          <p class="text-sm mt-1">
            <span class="font-semibold {avgCategory.textColor}">{avgCategory.shortLabel}</span>
            {#if periodDeltaSys !== null && periodDeltaDia !== null}
              <span class="text-slate-400 mx-1.5" aria-hidden="true">·</span>
              <span class="font-mono tabular-nums text-xs {periodDeltaSys <= 0 ? 'text-[#15803D] dark:text-emerald-400' : 'text-[#C2410C] dark:text-orange-400'}">
                {periodDeltaSys > 0 ? `+${periodDeltaSys}` : periodDeltaSys}/{periodDeltaDia > 0 ? `+${periodDeltaDia}` : periodDeltaDia} vs prior
              </span>
            {:else}
              <span class="text-slate-400 mx-1.5" aria-hidden="true">·</span>
              <span class="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                Range {summary.minSystolic}–{summary.maxSystolic}
              </span>
            {/if}
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
        {/if}
      </div>

      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Morning vs. Evening Split</p>
        {#if summary.morningAvg || summary.eveningAvg}
          <p class="text-lg font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            AM {summary.morningAvg ? `${summary.morningAvg.systolic}/${summary.morningAvg.diastolic}` : '—'}
          </p>
          <p class="text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
            PM {summary.eveningAvg ? `${summary.eveningAvg.systolic}/${summary.eveningAvg.diastolic}` : '—'}
            {#if morningSurgeDiff !== null}
              <span class="text-slate-400 mx-1" aria-hidden="true">·</span>
              <span>{morningSurgeDiff >= 0 ? `+${morningSurgeDiff}` : morningSurgeDiff} AM</span>
            {/if}
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
        {/if}
      </div>

      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Pulse Pressure &amp; <TermTip term="MAP" /></p>
        {#if summary.count > 0}
          <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            {summary.avgPulsePressure} <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="PP" /></span>
            <span class="text-slate-300 dark:text-slate-700 mx-1">/</span>
            {summary.avgMAP} <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="MAP" /></span>
          </p>
          <p class="text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
            Avg Pulse {summary.avgPulse} <TermTip term="BPM" /> ({summary.minPulse}–{summary.maxPulse})
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
        {/if}
      </div>

      <div data-sentinel-item>
        <p class="text-sm text-slate-500 dark:text-slate-400">Goal &amp; Med Adherence</p>
        {#if summary.count > 0}
          <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
            {summary.inTargetPct}%
            <span class="text-xs font-normal text-slate-500 dark:text-slate-400">in goal</span>
          </p>
          <p class="text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
            {adherence.percentage}% doses taken ({adherence.taken}/{adherence.scheduled})
          </p>
        {:else}
          <p class="text-2xl font-bold font-mono text-slate-400 mt-1">—</p>
        {/if}
      </div>
    </div>
  </section>

  <!-- Main ApexCharts chart and series toggles -->
  <section
    {@attach sentinelReactive()}
    class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
  >
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
      <div>
        <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">
          {#if chartMode === 'timeline'}
            Systolic &amp; Diastolic Trend
          {:else if chartMode === 'am_pm'}
            Morning vs. Evening Blood Pressure Comparison
          {:else if chartMode === 'vascular'}
            Heart Rate, Pulse Pressure &amp; Mean Arterial Pressure
          {:else}
            AHA Blood Pressure Category Distribution
          {/if}
        </h2>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          {#if chartMode === 'timeline'}
            Toggle Systolic, Diastolic, goal lines, or medication change markers below. Drag to zoom inside the chart.
          {:else if chartMode === 'am_pm'}
            Compare morning wake-up readings against evening readings to spot morning surges.
          {:else if chartMode === 'vascular'}
            Normal Pulse Pressure is around 40 <TermTip term="mmHg" />; normal <TermTip term="MAP" /> is typically 70–100 <TermTip term="mmHg" />.
          {:else}
            Breakdown of all {summary.count} readings in this scoped window by <TermTip term="AHA" /> guideline zone.
          {/if}
        </p>
      </div>

      <div class="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] border border-transparent dark:border-slate-800 rounded-lg overflow-x-auto max-w-full">
        {#each chartViews as view}
          <button
            type="button"
            onclick={() => (chartMode = view.id)}
            class="min-h-[38px] px-3.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer {chartMode === view.id
              ? 'bg-white dark:bg-[#1E2E3D] text-[#111C22] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
          >
            {view.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Explicit Interactive Circular Check Toggles for Chart Series -->
    {#if dailySeries.length > 0 && (chartMode === 'timeline' || chartMode === 'am_pm')}
      <div class="pt-4 flex flex-wrap items-center gap-2.5" role="group" aria-label="Chart series visibility">
        <button
          type="button"
          role="checkbox"
          aria-checked={showSystolic}
          onclick={() => (showSystolic = !showSystolic)}
          class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showSystolic
            ? 'bg-[#0F5C6E]/8 dark:bg-teal-500/15 border-[#0F5C6E] dark:border-teal-400 text-[#111C22] dark:text-white'
            : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'}"
        >
          <span
            class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showSystolic
              ? 'bg-[#0F5C6E] dark:bg-teal-400 border-[#0F5C6E] dark:border-teal-400 text-white dark:text-[#0B1217]'
              : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
          >
            {#if showSystolic}
              <Icon name="check" size={12} />
            {/if}
          </span>
          <span>Systolic (Top)</span>
        </button>

        <button
          type="button"
          role="checkbox"
          aria-checked={showDiastolic}
          onclick={() => (showDiastolic = !showDiastolic)}
          class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showDiastolic
            ? 'bg-slate-600/8 dark:bg-slate-400/15 border-slate-600 dark:border-slate-400 text-[#111C22] dark:text-white'
            : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'}"
        >
          <span
            class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showDiastolic
              ? 'bg-slate-600 dark:bg-slate-400 border-slate-600 dark:border-slate-400 text-white dark:text-[#0B1217]'
              : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
          >
            {#if showDiastolic}
              <Icon name="check" size={12} />
            {/if}
          </span>
          <span>Diastolic (Bottom)</span>
        </button>

        {#if chartMode === 'timeline'}
          <button
            type="button"
            role="checkbox"
            aria-checked={showGoalLines}
            onclick={() => (showGoalLines = !showGoalLines)}
            class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showGoalLines
              ? 'bg-emerald-700/8 dark:bg-emerald-500/15 border-emerald-700 dark:border-emerald-400 text-[#111C22] dark:text-white'
              : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'}"
          >
            <span
              class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showGoalLines
                ? 'bg-emerald-700 dark:bg-emerald-400 border-emerald-700 dark:border-emerald-400 text-white dark:text-[#0B1217]'
                : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
            >
              {#if showGoalLines}
                <Icon name="check" size={12} />
              {/if}
            </span>
            <span>Goal Lines (&lt;{profile.targetSystolic}/{profile.targetDiastolic})</span>
          </button>

          <button
            type="button"
            role="checkbox"
            aria-checked={showMedMarkers}
            onclick={() => (showMedMarkers = !showMedMarkers)}
            class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showMedMarkers
              ? 'bg-amber-600/10 dark:bg-amber-500/15 border-amber-600 dark:border-amber-400 text-[#111C22] dark:text-white'
              : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'}"
          >
            <span
              class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showMedMarkers
                ? 'bg-amber-600 dark:bg-amber-400 border-amber-600 dark:border-amber-400 text-white dark:text-[#0B1217]'
                : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
            >
              {#if showMedMarkers}
                <Icon name="check" size={12} />
              {/if}
            </span>
            <span>Medication Changes</span>
          </button>
        {/if}
      </div>
    {:else if dailySeries.length > 0 && chartMode === 'vascular'}
      <div class="pt-4 flex flex-wrap items-center gap-2.5" role="group" aria-label="Vascular series visibility">
        <button
          type="button"
          role="checkbox"
          aria-checked={showPulseSeries}
          onclick={() => (showPulseSeries = !showPulseSeries)}
          class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showPulseSeries
            ? 'bg-red-700/8 dark:bg-red-400/15 border-red-700 dark:border-red-400 text-[#111C22] dark:text-white'
            : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'}"
        >
          <span
            class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showPulseSeries
              ? 'bg-red-700 dark:bg-red-400 border-red-700 dark:border-red-400 text-white dark:text-[#0B1217]'
              : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
          >
            {#if showPulseSeries}
              <Icon name="check" size={12} />
            {/if}
          </span>
          <span>Heart Rate (BPM)</span>
        </button>

        <button
          type="button"
          role="checkbox"
          aria-checked={showMapSeries}
          onclick={() => (showMapSeries = !showMapSeries)}
          class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showMapSeries
            ? 'bg-sky-700/8 dark:bg-sky-400/15 border-sky-700 dark:border-sky-400 text-[#111C22] dark:text-white'
            : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'}"
        >
          <span
            class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showMapSeries
              ? 'bg-sky-700 dark:bg-sky-400 border-sky-700 dark:border-sky-400 text-white dark:text-[#0B1217]'
              : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
          >
            {#if showMapSeries}
              <Icon name="check" size={12} />
            {/if}
          </span>
          <span>Mean Arterial Pressure (MAP)</span>
        </button>

        <button
          type="button"
          role="checkbox"
          aria-checked={showPpSeries}
          onclick={() => (showPpSeries = !showPpSeries)}
          class="min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap {showPpSeries
            ? 'bg-amber-700/8 dark:bg-amber-400/15 border-amber-700 dark:border-amber-400 text-[#111C22] dark:text-white'
            : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'}"
        >
          <span
            class="w-5 h-5 rounded-full flex items-center justify-center border-2 transition-colors {showPpSeries
              ? 'bg-amber-700 dark:bg-amber-400 border-amber-700 dark:border-amber-400 text-white dark:text-[#0B1217]'
              : 'border-slate-300 dark:border-slate-600 bg-transparent'}"
          >
            {#if showPpSeries}
              <Icon name="check" size={12} />
            {/if}
          </span>
          <span>Pulse Pressure (SYS − DIA)</span>
        </button>
      </div>
    {/if}

    {#if dailySeries.length === 0}
      <div class="py-16 text-center">
        <p class="text-base font-medium text-slate-700 dark:text-slate-200">
          No readings between {formatDisplayDate(startDate)} and {formatDisplayDate(endDate)}
        </p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Adjust the date range above, import historical CSV/JSON readings, or log a new reading.
        </p>
        <div class="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onclick={() => selectPreset('all')}
            class="min-h-[44px] px-4 py-2 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-[#111C22] dark:text-slate-100 rounded-lg cursor-pointer"
          >
            Show All History
          </button>
          <button
            type="button"
            onclick={onOpenImportModal}
            class="min-h-[44px] px-4 py-2 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-[#0F5C6E] dark:text-teal-400 rounded-lg cursor-pointer"
          >
            Import CSV / JSON
          </button>
          <button
            type="button"
            onclick={onOpenLogModal}
            class="min-h-[44px] px-5 py-2 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Log Reading
          </button>
        </div>
      </div>
    {:else}
      <div class="pt-4 min-h-[365px] w-full">
        <div bind:this={chartHostEl} class="w-full"></div>
      </div>

      {#if chartMode === 'timeline' && visibleChangeMarkers.length > 0 && showMedMarkers}
        <div class="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
          <span class="font-semibold text-[#92400E] dark:text-amber-400">Medication events in range:</span>
          {#each visibleChangeMarkers as marker}
            <span>
              <strong class="text-[#111C22] dark:text-slate-100">{formatDisplayDate(marker.dateKey)}</strong>
              <span class="mx-1" aria-hidden="true">·</span>
              {marker.detail}
            </span>
          {/each}
        </div>
      {/if}
    {/if}
  </section>

  <!-- Before vs. After Medication Change Impact Analyzer (observed by @staticcanvas/sentinel) -->
  {#if medicationChanges.length > 0}
    <section
      {@attach sentinelReactive()}
      class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
    >
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
        <div class="min-w-0">
          <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">
            Before vs. After Medication Change Impact
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Compares average blood pressure during the 14 days before and 14 days after a recorded change.
          </p>
        </div>

        <label class="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-sm text-slate-600 dark:text-slate-300 w-full md:w-auto min-w-0 max-w-full shrink-0">
          <span class="whitespace-nowrap font-medium shrink-0">Inspect change:</span>
          <select
            bind:value={selectedChangeId}
            class="w-full sm:w-auto max-w-full min-w-0 truncate min-h-[42px] px-3 py-1.5 bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          >
            {#each medicationChanges as chg}
              <option value={chg.id}>
                {formatShortDate(chg.effectiveDate)} — {chg.medicationName} ({chg.previousDosage} → {chg.newDosage})
              </option>
            {/each}
          </select>
        </label>
      </div>

      {#if selectedChange && selectedChangeImpact}
        <div class="pt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div class="p-4 rounded-xl bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">14 Days Before Change</p>
            {#if selectedChangeImpact.beforeAvgSys !== null && selectedChangeImpact.beforeAvgDia !== null}
              <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
                {selectedChangeImpact.beforeAvgSys}/{selectedChangeImpact.beforeAvgDia}
                <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
              </p>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                {selectedChangeImpact.beforeCount} readings · Avg Pulse {selectedChangeImpact.beforeAvgPulse} <TermTip term="BPM" />
              </p>
            {:else}
              <p class="text-lg font-medium text-slate-400 mt-2">Not enough prior readings</p>
            {/if}
          </div>

          <div class="p-4 rounded-xl bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">14 Days After Change</p>
            {#if selectedChangeImpact.afterAvgSys !== null && selectedChangeImpact.afterAvgDia !== null}
              <p class="text-2xl font-bold font-mono tabular-nums text-[#111C22] dark:text-white mt-1">
                {selectedChangeImpact.afterAvgSys}/{selectedChangeImpact.afterAvgDia}
                <span class="text-xs font-normal text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
              </p>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                {selectedChangeImpact.afterCount} readings · Avg Pulse {selectedChangeImpact.afterAvgPulse} <TermTip term="BPM" />
              </p>
            {:else}
              <p class="text-lg font-medium text-slate-400 mt-2">Waiting for follow-up readings</p>
            {/if}
          </div>

          <div class="p-4 rounded-xl bg-[#F7F9FA] dark:bg-[#0B1217] border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Observed Shift</p>
            {#if selectedChangeImpact.deltaSys !== null && selectedChangeImpact.deltaDia !== null}
              <div class="flex items-center gap-2 mt-1">
                <Icon
                  name={selectedChangeImproved ? 'arrow-down' : 'arrow-up'}
                  size={20}
                  class={selectedChangeImproved ? 'text-[#15803D] dark:text-emerald-400' : 'text-[#C2410C] dark:text-orange-400'}
                />
                <p
                  class="text-2xl font-bold font-mono tabular-nums {selectedChangeImproved
                    ? 'text-[#15803D] dark:text-emerald-400'
                    : 'text-[#C2410C] dark:text-orange-400'}"
                >
                  {selectedChangeImpact.deltaSys > 0
                    ? `+${selectedChangeImpact.deltaSys}`
                    : selectedChangeImpact.deltaSys}
                  /
                  {selectedChangeImpact.deltaDia > 0
                    ? `+${selectedChangeImpact.deltaDia}`
                    : selectedChangeImpact.deltaDia}
                </p>
                <span class="text-xs text-slate-500 dark:text-slate-400"><TermTip term="mmHg" /></span>
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {selectedChange.reason}
              </p>
            {:else}
              <p class="text-sm text-slate-500 dark:text-slate-400 mt-2">
                Log readings before and after {formatDisplayDate(selectedChange.effectiveDate)} to calculate shift.
              </p>
            {/if}
          </div>
        </div>
      {/if}
    </section>
  {/if}
</div>
