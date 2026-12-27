<script lang="ts">
  import { onMount } from 'svelte';
  import { Lume } from '@staticcanvas/lume';
  import type {
    ArmUsed,
    BPReading,
    PatientProfile,
    PostureUsed,
    SymptomTag,
  } from '../types/health';
  import {
    calcMAP,
    calcPulsePressure,
    classifyBP,
    detectPeriodFromHour,
    formatMonitorNote,
    formatMonitorTypeLabel,
  } from '../utils/clinical';
  import Icon from './Icon.svelte';
  import TermTip from './TermTip.svelte';

  interface Props {
    profile: PatientProfile;
    editingReading: BPReading | null;
    isSaving: boolean;
    onClose: () => void;
    onSave: (payload: Omit<BPReading, 'id'> & { id?: string }) => Promise<void>;
  }

  let { profile, editingReading, isSaving, onClose, onSave }: Props = $props();

  function toLocalInputValue(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  const nowIso = new Date().toISOString();

  let systolic = $state(118);
  let diastolic = $state(76);
  let pulse = $state(70);
  let dateTimeLocal = $state(toLocalInputValue(nowIso));
  let arm = $state<ArmUsed>('left');
  let posture = $state<PostureUsed>('seated');
  let afterMedication = $state(true);
  let symptoms = $state<SymptomTag[]>(['None']);
  let notes = $state('');
  let formError = $state('');
  let pressureError = $state(false);
  let diastolicInput: HTMLInputElement;

  $effect(() => {
    if (editingReading) {
      systolic = editingReading.systolic;
      diastolic = editingReading.diastolic;
      pulse = editingReading.pulse;
      dateTimeLocal = toLocalInputValue(editingReading.timestamp);
      arm = editingReading.arm;
      posture = editingReading.posture;
      afterMedication = editingReading.afterMedication;
      symptoms = [...editingReading.symptoms];
      notes = editingReading.notes;
    } else {
      const now = new Date();
      systolic = 118;
      diastolic = 76;
      pulse = 70;
      dateTimeLocal = toLocalInputValue(now.toISOString());
      arm = profile.defaultArm;
      posture = profile.defaultPosture;
      afterMedication = true;
      symptoms = ['None'];
      notes = '';
    }
    formError = '';
    pressureError = false;
  });

  let monitorLabel = $derived(formatMonitorTypeLabel(profile.monitorType));
  let monitorGuidance = $derived(formatMonitorNote(profile.monitorType));

  const allSymptoms: SymptomTag[] = [
    'None',
    'Lightheaded',
    'Headache',
    'Fatigue',
    'Short of breath',
    'Chest tightness',
    'Ankle swelling',
  ];

  let liveCategory = $derived(classifyBP(Number(systolic) || 0, Number(diastolic) || 0));
  let livePP = $derived(calcPulsePressure(Number(systolic) || 0, Number(diastolic) || 0));
  let liveMAP = $derived(calcMAP(Number(systolic) || 0, Number(diastolic) || 0));

  function stepValue(field: 'systolic' | 'diastolic' | 'pulse', delta: number) {
    if (field === 'systolic') {
      pressureError = false;
      systolic = Math.min(280, Math.max(55, (Number(systolic) || 120) + delta));
    } else if (field === 'diastolic') {
      pressureError = false;
      diastolic = Math.min(180, Math.max(35, (Number(diastolic) || 80) + delta));
    } else {
      pulse = Math.min(220, Math.max(30, (Number(pulse) || 70) + delta));
    }
  }

  function toggleSymptom(tag: SymptomTag) {
    if (tag === 'None') {
      symptoms = ['None'];
      return;
    }
    const withoutNone = symptoms.filter((s) => s !== 'None');
    if (withoutNone.includes(tag)) {
      const next = withoutNone.filter((s) => s !== tag);
      symptoms = next.length > 0 ? next : ['None'];
    } else {
      symptoms = [...withoutNone, tag];
    }
  }

  let dialog: HTMLDialogElement;
  let closeButton: HTMLButtonElement;

  onMount(() => {
    const opener = document.activeElement;
    dialog.showModal();
    closeButton.focus();
    const lume = new Lume({
      selector: '#log-reading-dialog :is([data-lume], [data-lume-content])',
      container: dialog,
      offset: 10,
      motion: 'lift',
      showDelay: 60,
      hideDelay: 50,
    });

    return () => {
      lume.destroy();
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  });

  function handleCancel(e: Event) {
    e.preventDefault();
    if (!isSaving) onClose();
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (isSaving) return;
    formError = '';
    pressureError = false;

    const sysNum = Number(systolic);
    const diaNum = Number(diastolic);
    const pulseNum = Number(pulse);

    if (!Number.isFinite(sysNum) || sysNum < 50 || sysNum > 300) {
      formError = 'Please enter a top number (Systolic) between 50 and 300.';
      return;
    }
    if (!Number.isFinite(diaNum) || diaNum < 30 || diaNum > 200) {
      formError = 'Please enter a bottom number (Diastolic) between 30 and 200.';
      return;
    }
    if (diaNum >= sysNum) {
      pressureError = true;
      diastolicInput.focus();
      return;
    }
    if (!Number.isFinite(pulseNum) || pulseNum < 25 || pulseNum > 240) {
      formError = 'Please enter a Heart Rate (Pulse) between 25 and 240 BPM.';
      return;
    }

    const parsedDate = new Date(dateTimeLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      formError = 'Enter the date and time of the reading.';
      return;
    }
    const timestamp = editingReading && dateTimeLocal === toLocalInputValue(editingReading.timestamp)
      ? editingReading.timestamp
      : parsedDate.toISOString();
    const period = editingReading && timestamp === editingReading.timestamp
      ? editingReading.period
      : detectPeriodFromHour(parsedDate.getHours());

    try {
      await onSave({
        id: editingReading?.id,
        timestamp,
        systolic: Math.round(sysNum),
        diastolic: Math.round(diaNum),
        pulse: Math.round(pulseNum),
        arm,
        posture,
        period,
        afterMedication,
        symptoms,
        notes: notes.trim(),
      });
    } catch (err) {
      formError = err instanceof Error ? err.message : 'Unable to save reading.';
    }
  }
</script>

<dialog
  id="log-reading-dialog"
  bind:this={dialog}
  oncancel={handleCancel}
  aria-labelledby="log-reading-title"
  class="fixed inset-0 m-0 h-full max-h-none w-full max-w-none items-end justify-center bg-transparent p-0 text-inherit open:flex sm:items-center sm:p-4"
>
  <button
    type="button"
    tabindex="-1"
    aria-label="Close dialog"
    onclick={onClose}
    disabled={isSaving}
    class="modal-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-default"
  ></button>
  <div
    class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
  >
    <!-- Header -->
    <div class="px-4 py-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
      <div>
        <h2 id="log-reading-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
          {editingReading ? 'Edit Blood Pressure Reading' : 'Log Blood Pressure Reading'}
        </h2>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          {monitorLabel}{#if profile.monitorModel} · {profile.monitorModel}{/if}
        </p>
        {#if monitorGuidance}
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {monitorGuidance}
          </p>
        {/if}
      </div>
      <button
        type="button"
        onclick={onClose}
        disabled={isSaving}
        bind:this={closeButton}
        aria-label="Close modal"
        class="min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <Icon name="close" size={20} />
      </button>
    </div>

    <!-- Form Body -->
    <form id="bp-reading-form" onsubmit={handleSubmit} class="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6 space-y-4">
      <fieldset class="min-w-0 space-y-3">
        <legend class="sr-only">Reading values and time</legend>
        <div class="grid grid-cols-3 gap-1.5 sm:gap-4">
          <!-- Systolic -->
          <div class="min-w-0 flex flex-col gap-1.5 sm:gap-2">
            <div>
              <label for="input-systolic" class="block text-xs sm:text-sm font-semibold text-[#111C22] dark:text-slate-100">
                Systolic
              </label>
              <p class="text-xs text-slate-500 dark:text-slate-400">Top · <TermTip term="mmHg" /></p>
            </div>
            <input
              id="input-systolic"
              type="number"
              inputmode="numeric"
              min="50"
              max="300"
              required
              bind:value={systolic}
              oninput={() => (pressureError = false)}
              class="no-spinner w-full min-w-0 min-h-[52px] px-1 text-center font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-white bg-white dark:bg-[#111B24] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400 focus:ring-2 focus:ring-[#0F5C6E]/20"
            />
            <div class="grid grid-cols-2 min-[500px]:grid-cols-4 gap-1">
              <button
                type="button"
                onclick={() => stepValue('systolic', -5)}
                aria-label="Decrease systolic by 5"
                class="min-h-[44px] rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                −5
              </button>
              <button
                type="button"
                onclick={() => stepValue('systolic', -1)}
                aria-label="Decrease systolic by 1"
                class="min-h-[44px] flex items-center justify-center rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Icon name="minus" size={16} />
              </button>
              <button
                type="button"
                onclick={() => stepValue('systolic', 1)}
                aria-label="Increase systolic by 1"
                class="min-h-[44px] flex items-center justify-center rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Icon name="plus" size={16} />
              </button>
              <button
                type="button"
                onclick={() => stepValue('systolic', 5)}
                aria-label="Increase systolic by 5"
                class="min-h-[44px] rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>

          <!-- Diastolic -->
          <div class="min-w-0 flex flex-col gap-1.5 sm:gap-2">
            <div>
              <label for="input-diastolic" class="block text-xs sm:text-sm font-semibold text-[#111C22] dark:text-slate-100">
                Diastolic
              </label>
              <p class="text-xs text-slate-500 dark:text-slate-400">Bottom · <TermTip term="mmHg" /></p>
            </div>
            <input
              id="input-diastolic"
              type="number"
              inputmode="numeric"
              min="30"
              max="200"
              required
              bind:value={diastolic}
              bind:this={diastolicInput}
              aria-invalid={pressureError || undefined}
              aria-describedby={pressureError ? 'reading-pressure-error' : undefined}
              oninput={() => (pressureError = false)}
              class="no-spinner w-full min-w-0 min-h-[52px] px-1 text-center font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-white bg-white dark:bg-[#111B24] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400 focus:ring-2 focus:ring-[#0F5C6E]/20"
            />
            <div class="grid grid-cols-2 min-[500px]:grid-cols-4 gap-1">
              <button
                type="button"
                onclick={() => stepValue('diastolic', -5)}
                aria-label="Decrease diastolic by 5"
                class="min-h-[44px] rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                −5
              </button>
              <button
                type="button"
                onclick={() => stepValue('diastolic', -1)}
                aria-label="Decrease diastolic by 1"
                class="min-h-[44px] flex items-center justify-center rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Icon name="minus" size={16} />
              </button>
              <button
                type="button"
                onclick={() => stepValue('diastolic', 1)}
                aria-label="Increase diastolic by 1"
                class="min-h-[44px] flex items-center justify-center rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Icon name="plus" size={16} />
              </button>
              <button
                type="button"
                onclick={() => stepValue('diastolic', 5)}
                aria-label="Increase diastolic by 5"
                class="min-h-[44px] rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>

          <!-- Heart Rate -->
          <div class="min-w-0 flex flex-col gap-1.5 sm:gap-2">
            <div>
              <label for="input-pulse" class="block text-xs sm:text-sm font-semibold text-[#111C22] dark:text-slate-100">
                Pulse
              </label>
              <p class="text-xs text-slate-500 dark:text-slate-400"><TermTip term="BPM" /></p>
            </div>
            <input
              id="input-pulse"
              type="number"
              inputmode="numeric"
              min="25"
              max="240"
              required
              bind:value={pulse}
              class="no-spinner w-full min-w-0 min-h-[52px] px-1 text-center font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-white bg-white dark:bg-[#111B24] border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400 focus:ring-2 focus:ring-[#0F5C6E]/20"
            />
            <div class="grid grid-cols-2 min-[500px]:grid-cols-4 gap-1">
              <button
                type="button"
                onclick={() => stepValue('pulse', -5)}
                aria-label="Decrease heart rate by 5"
                class="min-h-[44px] rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                −5
              </button>
              <button
                type="button"
                onclick={() => stepValue('pulse', -1)}
                aria-label="Decrease heart rate by 1"
                class="min-h-[44px] flex items-center justify-center rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Icon name="minus" size={16} />
              </button>
              <button
                type="button"
                onclick={() => stepValue('pulse', 1)}
                aria-label="Increase heart rate by 1"
                class="min-h-[44px] flex items-center justify-center rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Icon name="plus" size={16} />
              </button>
              <button
                type="button"
                onclick={() => stepValue('pulse', 5)}
                aria-label="Increase heart rate by 5"
                class="min-h-[44px] rounded-lg bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>
        </div>

        {#if pressureError}
          <p id="reading-pressure-error" role="alert" class="text-sm font-medium text-[#B91C1C] dark:text-red-400">
            The top number (systolic) must be higher than the bottom number (diastolic).
          </p>
        {/if}
        <div>
          <label for="input-datetime" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-2">
            Date &amp; Time
          </label>
          <input
            id="input-datetime"
            type="datetime-local"
            required
            bind:value={dateTimeLocal}
            class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>
      </fieldset>

      <!-- Instant Clinical Category & Vascular Metrics Preview -->
      <div
        class="p-4 rounded-xl border border-slate-200 dark:border-slate-700 {liveCategory.softBg}"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <div class="flex items-center gap-2">
            {#if liveCategory.key === 'crisis' || liveCategory.key === 'stage2'}
              <Icon name="alert" size={18} class={liveCategory.textColor} />
            {/if}
            <span class="text-base font-bold {liveCategory.textColor}">
              {liveCategory.label}
            </span>
          </div>
          <div class="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Pulse Pressure: <strong class="text-[#111C22] dark:text-white">{livePP} <TermTip term="mmHg" /></strong>
            <span class="mx-1.5" aria-hidden="true">·</span>
            <TermTip term="MAP" />: <strong class="text-[#111C22] dark:text-white">{liveMAP} <TermTip term="mmHg" /></strong>
          </div>
        </div>
        <p class="text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
          {liveCategory.guidance}
        </p>
      </div>

      <details class="rounded-xl border border-slate-200 dark:border-slate-800">
        <summary class="min-h-[44px] cursor-pointer px-3 py-3 text-sm font-semibold text-[#111C22] dark:text-slate-100">
          Reading details and notes
        </summary>
        <div class="space-y-4 border-t border-slate-200 px-3 py-4 dark:border-slate-800">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-2">Arm &amp; Posture</span>
              <div class="grid grid-cols-1 gap-2 min-[400px]:grid-cols-[2fr_3fr] sm:grid-cols-1 lg:grid-cols-[2fr_3fr]">
                <div role="group" aria-label="Arm" class="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] rounded-lg border border-transparent dark:border-slate-800 flex-1">
                  {#each ['left', 'right'] as side}
                    <button
                      type="button"
                      onclick={() => (arm = side as ArmUsed)}
                      aria-pressed={arm === side}
                      class="min-h-[44px] rounded-md text-sm font-medium capitalize transition-colors cursor-pointer {arm === side
                        ? 'bg-white dark:bg-[#192836] text-[#111C22] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
                    >
                      {side}
                    </button>
                  {/each}
                </div>
                <div role="group" aria-label="Posture" class="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] rounded-lg border border-transparent dark:border-slate-800 flex-1">
                  {#each ['seated', 'standing', 'lying'] as pos}
                    <button
                      type="button"
                      onclick={() => (posture = pos as PostureUsed)}
                      aria-pressed={posture === pos}
                      class="min-h-[44px] px-2 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer {posture === pos
                        ? 'bg-white dark:bg-[#192836] text-[#111C22] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
                    >
                      {pos}
                    </button>
                  {/each}
                </div>
              </div>
            </div>

            <div>
              <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-2">Medication Timing</span>
              <div role="group" aria-label="Medication timing" class="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-[#0B1217] rounded-lg border border-transparent dark:border-slate-800">
                <button
                  type="button"
                  onclick={() => (afterMedication = true)}
                  aria-pressed={afterMedication}
                  class="min-h-[44px] rounded-md text-sm font-medium transition-colors cursor-pointer {afterMedication
                    ? 'bg-white dark:bg-[#192836] text-[#111C22] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
                >
                  After Medication
                </button>
                <button
                  type="button"
                  onclick={() => (afterMedication = false)}
                  aria-pressed={!afterMedication}
                  class="min-h-[44px] rounded-md text-sm font-medium transition-colors cursor-pointer {!afterMedication
                    ? 'bg-white dark:bg-[#192836] text-[#111C22] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
                >
                  Before Dose
                </button>
              </div>
            </div>
          </div>

          <!-- Symptoms selection -->
          <div>
            <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-2">
              Symptoms
            </span>
            <div role="group" aria-label="Symptoms" class="flex flex-wrap gap-2">
              {#each allSymptoms as tag}
                <button
                  type="button"
                  onclick={() => toggleSymptom(tag)}
                  aria-pressed={symptoms.includes(tag)}
                  class="min-h-[44px] px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 {symptoms.includes(tag)
                    ? 'bg-[#0F5C6E] dark:bg-teal-600 text-white border-[#0F5C6E] dark:border-teal-500'
                    : 'bg-white dark:bg-[#0B1217] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'}"
                >
                  <span
                    class="w-4 h-4 rounded-full flex items-center justify-center border transition-colors {symptoms.includes(tag)
                      ? 'bg-white text-[#0F5C6E] border-white'
                      : 'border-slate-400 dark:border-slate-500 bg-transparent'}"
                  >
                    {#if symptoms.includes(tag)}
                      <Icon name="check" size={11} />
                    {/if}
                  </span>
                  <span>{tag}</span>
                </button>
              {/each}
            </div>
          </div>

          <!-- Notes -->
          <div>
            <label for="input-notes" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-2">
              Notes for the doctor (optional)
            </label>
            <textarea
              id="input-notes"
              rows="2"
              maxlength="500"
              bind:value={notes}
              placeholder="Example: Walked 15 minutes earlier, slept well, or had a salty meal"
              class="w-full px-3.5 py-3 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400 focus:ring-2 focus:ring-[#0F5C6E]/20"
            ></textarea>
          </div>
        </div>
      </details>
    </form>

    <div class="px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C]">
      {#if formError}
        <p class="mb-2 text-sm font-medium text-[#B91C1C] dark:text-red-400" role="alert">{formError}</p>
      {/if}
      <div class="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onclick={onClose}
          disabled={isSaving}
          class="min-h-[46px] px-5 py-2.5 text-[15px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="bp-reading-form"
          disabled={isSaving}
          class="min-h-[46px] px-6 py-2.5 text-[15px] font-semibold text-white bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          {isSaving ? 'Saving...' : editingReading ? 'Save Changes' : 'Save Reading'}
        </button>
      </div>
    </div>
  </div>
</dialog>
