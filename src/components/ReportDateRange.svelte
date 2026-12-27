<script module lang="ts">
  import { toLocalDateKey } from '../utils/clinical';

  export interface ReportRange {
    startDate: string;
    endDate: string;
    preset: 14 | 30 | 90 | 'all' | 'custom';
  }

  export function reportRangeForDays(days: 14 | 30 | 90): ReportRange {
    const start = new Date();
    const endDate = toLocalDateKey(start);
    start.setDate(start.getDate() - (days - 1));
    return { startDate: toLocalDateKey(start), endDate, preset: days };
  }
</script>

<script lang="ts">
  import type { BPReading } from '../types/health';

  let { readings, range = $bindable() }: { readings: BPReading[]; range: ReportRange } = $props();

  function applyAllHistory() {
    const dates = readings.map((reading) => toLocalDateKey(new Date(reading.timestamp))).sort();
    if (dates.length === 0) return;
    range = { startDate: dates[0], endDate: dates[dates.length - 1], preset: 'all' };
  }
</script>

<div class="flex flex-wrap items-center gap-3">
  <div class="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B1217]">
    {#each ([14, 30, 90, 'all'] as const) as preset (preset)}
      <button
        type="button"
        aria-pressed={range.preset === preset}
        onclick={() => preset === 'all' ? applyAllHistory() : (range = reportRangeForDays(preset))}
        class="min-h-[40px] rounded-md px-2 text-sm font-medium cursor-pointer aria-pressed:bg-white aria-pressed:shadow-xs dark:aria-pressed:bg-[#1E2E3D] sm:px-3"
      >
        {preset === 'all' ? 'All history' : `${preset} days`}
      </button>
    {/each}
  </div>

  <div class="flex flex-wrap items-center gap-2 text-sm">
    <input
      type="date"
      value={range.startDate}
      onchange={(event) => (range = { ...range, startDate: event.currentTarget.value, preset: 'custom' })}
      aria-label="Report start date"
      class="min-h-[40px] min-w-0 max-w-full rounded-lg border border-slate-300 bg-[#F7F9FA] px-2 font-mono dark:border-slate-700 dark:bg-[#0B1217]"
    />
    <span class="text-slate-500 dark:text-slate-400">to</span>
    <input
      type="date"
      value={range.endDate}
      onchange={(event) => (range = { ...range, endDate: event.currentTarget.value, preset: 'custom' })}
      aria-label="Report end date"
      class="min-h-[40px] min-w-0 max-w-full rounded-lg border border-slate-300 bg-[#F7F9FA] px-2 font-mono dark:border-slate-700 dark:bg-[#0B1217]"
    />
  </div>
</div>
