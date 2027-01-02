<script lang="ts">
  import type {
    BPReading,
    Medication,
    MedicationChange,
    MedicationChangeType,
  } from '../types/health';
  import {
    computeMedChangeImpact,
    formatChangeTypeLabel,
    formatDisplayDate,
    formatTime12h,
    toLocalDateKey,
  } from '../utils/clinical';
  import { sentinelReactive, sentinelScene } from '../utils/sentinel';
  import Icon from './Icon.svelte';
  import TermTip from './TermTip.svelte';

  type ScheduleTarget = 'add' | 'edit' | 'change';

  interface Props {
    medications: Medication[];
    medicationChanges: MedicationChange[];
    readings: BPReading[];
    isSaving: boolean;
    onAddMedication: (payload: {
      name: string;
      dosage: string;
      purpose: string;
      scheduleTimes: string[];
      instructions: string;
      prescriber: string;
      startDate: string;
      reason?: string;
    }) => Promise<void>;
    onUpdateMedication: (med: Medication) => Promise<void>;
    onRecordChange: (
      medicationId: string,
      payload: {
        changeType: MedicationChangeType;
        effectiveDate: string;
        newName?: string;
        newDosage: string;
        newScheduleTimes: string[];
        reason: string;
      }
    ) => Promise<void>;
    onDeleteMedication: (id: string) => Promise<void>;
    onDeleteChange: (id: string) => Promise<void>;
  }

  let {
    medications,
    medicationChanges,
    readings,
    isSaving,
    onAddMedication,
    onUpdateMedication,
    onRecordChange,
    onDeleteMedication,
    onDeleteChange,
  }: Props = $props();

  let showAddModal = $state(false);
  let editingMed = $state<Medication | null>(null);
  let changingMed = $state<Medication | null>(null);
  let confirmingDeleteMedId = $state<string | null>(null);

  // Add Medication Form State
  let newName = $state('');
  let newDosage = $state('');
  let newPurpose = $state('Blood Pressure Medication');
  let newPrescriber = $state('');
  let newInstructions = $state('');
  let newStartDate = $state(toLocalDateKey(new Date()));
  let newScheduleTimes = $state<string[]>(['08:00']);
  let newReason = $state('');
  let addError = $state('');

  // Edit Medication Form State
  let editName = $state('');
  let editDosage = $state('');
  let editPurpose = $state('');
  let editPrescriber = $state('');
  let editInstructions = $state('');
  let editStartDate = $state('');
  let editScheduleTimes = $state<string[]>(['08:00']);
  let editStatus = $state<Medication['status']>('active');
  let editError = $state('');

  // Record Change Form State
  let changeType = $state<MedicationChangeType>('increased');
  let changeEffectiveDate = $state(toLocalDateKey(new Date()));
  let changeNewName = $state('');
  let changeNewDosage = $state('');
  let changeScheduleTimes = $state<string[]>(['08:00']);
  let changeReason = $state('');
  let changeError = $state('');

  let activeMeds = $derived(medications.filter((m) => m.status === 'active'));
  let inactiveMeds = $derived(medications.filter((m) => m.status !== 'active'));
  let timelineRows = $derived(
    medicationChanges.map((chg) => ({
      change: chg,
      impact: computeMedChangeImpact(readings, chg, 14),
    }))
  );

  async function removeMedication(id: string) {
    if (isSaving) return;
    try {
      await onDeleteMedication(id);
      confirmingDeleteMedId = null;
    } catch {
      // The app displays the failure. Leave the confirmation open for retry.
    }
  }

  function openAddModal() {
    newName = '';
    newDosage = '';
    newPurpose = 'Blood Pressure / Heart Medication';
    newPrescriber = '';
    newInstructions = '';
    newStartDate = toLocalDateKey(new Date());
    newScheduleTimes = ['08:00'];
    newReason = '';
    addError = '';
    showAddModal = true;
  }

  function openEditModal(med: Medication) {
    editingMed = med;
    editName = med.name;
    editDosage = med.dosage;
    editPurpose = med.purpose;
    editPrescriber = med.prescriber;
    editInstructions = med.instructions;
    editStartDate = med.startDate;
    editScheduleTimes = med.scheduleTimes.length > 0 ? [...med.scheduleTimes] : ['08:00'];
    editStatus = med.status;
    editError = '';
  }

  function openChangeModal(med: Medication) {
    changingMed = med;
    changeType = 'increased';
    changeEffectiveDate = toLocalDateKey(new Date());
    changeNewName = med.name;
    changeNewDosage = med.dosage;
    changeScheduleTimes = [...med.scheduleTimes];
    changeReason = '';
    changeError = '';
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      showAddModal = false;
      editingMed = null;
      changingMed = null;
    }
  }

  function addTimeSlot(target: ScheduleTarget) {
    if (target === 'add' && newScheduleTimes.length < 4) {
      newScheduleTimes = [...newScheduleTimes, '20:00'];
    } else if (target === 'edit' && editScheduleTimes.length < 4) {
      editScheduleTimes = [...editScheduleTimes, '20:00'];
    } else if (target === 'change' && changeScheduleTimes.length < 4) {
      changeScheduleTimes = [...changeScheduleTimes, '20:00'];
    }
  }

  function removeTimeSlot(target: ScheduleTarget, idx: number) {
    if (target === 'add' && newScheduleTimes.length > 1) {
      newScheduleTimes = newScheduleTimes.filter((_, i) => i !== idx);
    } else if (target === 'edit' && editScheduleTimes.length > 1) {
      editScheduleTimes = editScheduleTimes.filter((_, i) => i !== idx);
    } else if (target === 'change' && changeScheduleTimes.length > 1) {
      changeScheduleTimes = changeScheduleTimes.filter((_, i) => i !== idx);
    }
  }

  function updateTimeSlot(target: ScheduleTarget, idx: number, value: string) {
    if (target === 'add') {
      newScheduleTimes = newScheduleTimes.map((t, i) => (i === idx ? value : t));
    } else if (target === 'edit') {
      editScheduleTimes = editScheduleTimes.map((t, i) => (i === idx ? value : t));
    } else {
      changeScheduleTimes = changeScheduleTimes.map((t, i) => (i === idx ? value : t));
    }
  }

  async function submitAddMedication(e: SubmitEvent) {
    e.preventDefault();
    if (isSaving) return;
    addError = '';
    if (!newName.trim() || !newDosage.trim()) {
      addError = 'Please enter both the medication name and dosage (for example, 10 mg).';
      return;
    }
    try {
      await onAddMedication({
        name: newName.trim(),
        dosage: newDosage.trim(),
        purpose: newPurpose.trim(),
        scheduleTimes: newScheduleTimes,
        instructions: newInstructions.trim(),
        prescriber: newPrescriber.trim(),
        startDate: newStartDate,
        reason: newReason.trim() || undefined,
      });
      showAddModal = false;
    } catch (err) {
      addError = err instanceof Error ? err.message : 'Unable to save medication.';
    }
  }

  async function submitEditMedication(e: SubmitEvent) {
    e.preventDefault();
    if (!editingMed || isSaving) return;
    editError = '';
    if (!editName.trim() || !editDosage.trim()) {
      editError = 'Please enter both the medication name and dosage.';
      return;
    }
    try {
      await onUpdateMedication({
        id: editingMed.id,
        name: editName.trim(),
        dosage: editDosage.trim(),
        purpose: editPurpose.trim(),
        scheduleTimes: editScheduleTimes,
        instructions: editInstructions.trim(),
        prescriber: editPrescriber.trim(),
        startDate: editStartDate,
        status: editStatus,
      });
      editingMed = null;
    } catch (err) {
      editError = err instanceof Error ? err.message : 'Unable to update medication.';
    }
  }

  async function submitMedicationChange(e: SubmitEvent) {
    e.preventDefault();
    if (!changingMed || isSaving) return;
    changeError = '';

    if (changeType !== 'stopped' && !changeNewDosage.trim()) {
      changeError = 'Please enter the new dosage.';
      return;
    }

    try {
      await onRecordChange(changingMed.id, {
        changeType,
        effectiveDate: changeEffectiveDate,
        newName: changeType === 'switched' ? changeNewName.trim() || changingMed.name : changingMed.name,
        newDosage: changeType === 'stopped' ? 'Stopped' : changeNewDosage.trim(),
        newScheduleTimes: changeScheduleTimes,
        reason: changeReason.trim() || 'Doctor updated prescription.',
      });
      changingMed = null;
    } catch (err) {
      changeError = err instanceof Error ? err.message : 'Unable to record medication change.';
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#snippet medicationActions(med: Medication)}
  <div class="flex min-w-0 max-w-full flex-col gap-2.5">
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        onclick={() => openEditModal(med)}
        class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
      >
        <Icon name="edit" size={16} />
        Edit Details
      </button>
      {#if med.status === 'active'}
        <button
          type="button"
          onclick={() => openChangeModal(med)}
          class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#0F5C6E]/30 px-3 text-sm font-semibold text-[#0F5C6E] hover:bg-slate-50 dark:border-teal-500/40 dark:text-teal-400 dark:hover:bg-slate-800"
        >
          <Icon name="refresh" size={16} />
          Record Change
        </button>
      {/if}
      <button
        type="button"
        onclick={() => (confirmingDeleteMedId = med.id)}
        aria-expanded={confirmingDeleteMedId === med.id}
        class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
      >
        <Icon name="trash" size={16} />
        Remove
      </button>
    </div>
    {#if confirmingDeleteMedId === med.id}
      <div class="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30" role="group" aria-label="Confirm medication removal">
        <p class="text-sm text-red-800 dark:text-red-300">
          Remove {med.name} and its dose logs? Its entries in the change timeline will remain.
        </p>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick={() => removeMedication(med.id)} disabled={isSaving} class="min-h-[44px] rounded-lg bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">
            Remove Medication
          </button>
          <button type="button" onclick={() => (confirmingDeleteMedId = null)} disabled={isSaving} class="min-h-[44px] rounded-lg px-3 text-sm font-medium disabled:opacity-60">
            Cancel
          </button>
        </div>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet doseTimes(target: ScheduleTarget, times: string[])}
  <fieldset class="min-w-0 space-y-2">
    <legend class="text-sm font-semibold text-[#111C22] dark:text-slate-100">Dose times</legend>
    {#each times as time, idx}
      <div class="flex flex-wrap items-center gap-2">
        <input
          type="time"
          value={time}
          aria-label={`Dose time ${idx + 1}`}
          oninput={(event) => updateTimeSlot(target, idx, event.currentTarget.value)}
          class="min-h-[44px] w-full min-w-0 basis-32 grow rounded-lg border border-slate-300 bg-white px-3 font-mono text-[15px] dark:border-slate-700 dark:bg-[#0B1217]"
        />
        {#if times.length > 1}
          <button
            type="button"
            onclick={() => removeTimeSlot(target, idx)}
            aria-label={`Remove dose time ${idx + 1}`}
            class="min-h-[44px] rounded-lg px-2 text-sm text-slate-600 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400"
          >
            Remove
          </button>
        {/if}
      </div>
    {/each}
    {#if times.length < 4}
      <button type="button" onclick={() => addTimeSlot(target)} class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#0F5C6E] hover:underline dark:text-teal-400">
        <Icon name="plus" size={15} />
        Add dose time
      </button>
    {/if}
  </fieldset>
{/snippet}

<div class="space-y-8">
  <!-- Header -->
  <section class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-slate-100 tracking-tight">
        Medications
      </h1>
      <p class="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
        Manage reminders and review changes to your prescriptions.
      </p>
    </div>

    <button
      type="button"
      onclick={openAddModal}
      class="min-h-[46px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[15px] font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap self-start sm:self-end cursor-pointer"
    >
      <Icon name="plus" size={18} />
      <span>Add Medication</span>
    </button>
  </section>

  <!-- Active Medications -->
  <section
    {@attach sentinelReactive()}
    class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
  >
    <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-baseline justify-between gap-4">
      <div>
        <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">Active Daily Medications</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          {activeMeds.length} active {activeMeds.length === 1 ? 'prescription' : 'prescriptions'}
        </p>
      </div>
    </div>

    {#if activeMeds.length === 0}
      <div class="p-10 text-center">
        <p class="text-base font-medium text-slate-700 dark:text-slate-200">No active medications added</p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Add heart or blood pressure pills to enable daily reminders and track dosage changes.
        </p>
        <button
          type="button"
          onclick={openAddModal}
          class="mt-4 min-h-[44px] px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
        >
          Add First Medication
        </button>
      </div>
    {:else}
      <ul class="divide-y divide-slate-200 dark:divide-slate-800">
        {#each activeMeds as med (med.id)}
          <li class="p-4 sm:p-6 flex flex-col xl:flex-row xl:items-start justify-between gap-5">
            <div class="space-y-1.5 min-w-0">
              <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 class="text-xl font-bold text-[#111C22] dark:text-white">{med.name}</h3>
                <span class="text-base font-mono tabular-nums font-semibold text-[#0F5C6E] dark:text-teal-400">
                  {med.dosage}
                </span>
                {#if med.purpose}
                  <span class="text-sm text-slate-500 dark:text-slate-400">· {med.purpose}</span>
                {/if}
              </div>

              <p class="text-[15px] text-slate-700 dark:text-slate-300">
                Dose times:
                <strong class="font-mono tabular-nums text-[#111C22] dark:text-white">
                  {med.scheduleTimes.map(formatTime12h).join(' & ')}
                </strong>
                {#if med.prescriber}
                  <span class="text-slate-400 mx-1.5" aria-hidden="true">·</span>
                  <span>Prescribed by {med.prescriber}</span>
                {/if}
                <span class="text-slate-400 mx-1.5" aria-hidden="true">·</span>
                <span>Started {formatDisplayDate(med.startDate)}</span>
              </p>

              {#if med.instructions}
                <p class="text-sm text-slate-500 dark:text-slate-400">{med.instructions}</p>
              {/if}
            </div>

            {@render medicationActions(med)}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <!-- Stopped / Previous Medications -->
  {#if inactiveMeds.length > 0}
    <section
      {@attach sentinelReactive()}
      class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
    >
      <h2 class="text-base font-bold text-slate-700 dark:text-slate-200 pb-3 border-b border-slate-100 dark:border-slate-800">
        Paused and stopped medications
      </h2>
      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
        {#each inactiveMeds as med (med.id)}
          <li class="py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <span class="font-semibold text-slate-700 dark:text-slate-200">{med.name}</span>
              <span class="font-mono text-slate-500 dark:text-slate-400 ml-2">{med.dosage}</span>
              <span class="text-slate-400 mx-1.5" aria-hidden="true">·</span>
              <span class="capitalize text-slate-500 dark:text-slate-400">{med.status}</span>
            </div>
            {@render medicationActions(med)}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <!-- Chronological Medication Change Log -->
  <section
    {@attach sentinelReactive()}
    class="bg-white dark:bg-[#111B24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
  >
    <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
      <h2 class="text-lg font-bold text-[#111C22] dark:text-slate-100">Medication Change Timeline</h2>
      <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
        Every change is marked on the Blood Pressure Trend chart and included in the Doctor Report.
      </p>
    </div>

    {#if timelineRows.length === 0}
      <div class="p-10 text-center">
        <p class="text-base font-medium text-slate-700 dark:text-slate-200">
          No medication changes recorded yet
        </p>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Choose Record Change on an active medication to log a prescription change here.
        </p>
      </div>
    {:else}
      <ul
        {@attach sentinelScene('[data-sentinel-item]', 60)}
        class="divide-y divide-slate-200 dark:divide-slate-800"
      >
        {#each timelineRows as item (item.change.id)}
          <li data-sentinel-item class="p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div class="space-y-1.5 min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-sm">
                <span class="font-mono tabular-nums font-semibold text-[#111C22] dark:text-slate-100">
                  {formatDisplayDate(item.change.effectiveDate)}
                </span>
                <span class="text-slate-400" aria-hidden="true">·</span>
                <span class="font-semibold text-[#0F5C6E] dark:text-teal-400">
                  {formatChangeTypeLabel(item.change.changeType)}
                </span>
              </div>

              <h3 class="text-lg font-bold text-[#111C22] dark:text-white">
                {item.change.medicationName}
                <span class="font-mono tabular-nums text-base font-medium text-slate-600 dark:text-slate-400 ml-2">
                  {item.change.previousDosage} → {item.change.newDosage}
                </span>
              </h3>

              {#if item.change.reason}
                <p class="text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
                  {item.change.reason}
                </p>
              {/if}
            </div>

            <div class="lg:text-right shrink-0 space-y-1">
              <p class="text-xs font-medium text-slate-500 dark:text-slate-400">14-Day Pre → Post Avg BP</p>
              {#if item.impact.beforeAvgSys !== null && item.impact.afterAvgSys !== null && item.impact.deltaSys !== null}
                <p class="text-base font-mono tabular-nums font-bold text-[#111C22] dark:text-white">
                  {item.impact.beforeAvgSys}/{item.impact.beforeAvgDia} → {item.impact.afterAvgSys}/{item.impact.afterAvgDia}
                </p>
                <p
                  class="text-xs font-mono tabular-nums font-semibold {item.impact.deltaSys <= 0
                    ? 'text-[#15803D] dark:text-emerald-400'
                    : 'text-[#C2410C] dark:text-orange-400'}"
                >
                  {item.impact.deltaSys > 0 ? `+${item.impact.deltaSys}` : item.impact.deltaSys} /
                  {item.impact.deltaDia !== null && item.impact.deltaDia > 0
                    ? `+${item.impact.deltaDia}`
                    : item.impact.deltaDia} <TermTip term="mmHg" />
                </p>
              {:else if item.impact.afterAvgSys !== null}
                <p class="text-sm font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  Post-change avg: {item.impact.afterAvgSys}/{item.impact.afterAvgDia} <TermTip term="mmHg" />
                </p>
              {:else}
                <p class="text-sm text-slate-400">Awaiting readings</p>
              {/if}

              <button
                type="button"
                onclick={() => onDeleteChange(item.change.id)}
                class="text-xs text-slate-400 hover:text-[#B91C1C] dark:hover:text-red-400 pt-1 cursor-pointer"
              >
                Delete entry
              </button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<!-- Add New Medication Modal -->
{#if showAddModal}
  <div
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="add-med-title"
  >
    <button
      type="button"
      tabindex="-1"
      aria-label="Close dialog"
      onclick={() => (showAddModal = false)}
      class="modal-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-default"
    ></button>
    <div class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
      <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 id="add-med-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
          Add Medication
        </h2>
        <button
          type="button"
          onclick={() => (showAddModal = false)}
          aria-label="Close"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <form id="add-med-form" onsubmit={submitAddMedication} class="min-h-0 overflow-y-auto overscroll-contain space-y-4 p-4 sm:p-6">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="med-name" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Medication Name
            </label>
            <input
              id="med-name"
              type="text"
              required
              bind:value={newName}
              placeholder="e.g., Lisinopril"
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="med-dosage" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Dosage
            </label>
            <input
              id="med-dosage"
              type="text"
              required
              bind:value={newDosage}
              placeholder="e.g., 10 mg"
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="med-start" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Start Date
            </label>
            <input
              id="med-start"
              type="date"
              required
              bind:value={newStartDate}
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="med-prescriber" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Prescribing Doctor (optional)
            </label>
            <input
              id="med-prescriber"
              type="text"
              bind:value={newPrescriber}
              placeholder="e.g., Dr. Elena Vance"
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>

        {@render doseTimes('add', newScheduleTimes)}

        <div>
          <label for="med-instructions" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Instructions (optional)
          </label>
          <input
            id="med-instructions"
            type="text"
            bind:value={newInstructions}
            placeholder="e.g., Take 1 tablet with water after breakfast"
            class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>

        <div>
          <label for="med-reason" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Doctor's Note / Reason (optional)
          </label>
          <input
            id="med-reason"
            type="text"
            bind:value={newReason}
            placeholder="e.g., Started to help lower morning systolic blood pressure"
            class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>

        {#if addError}
          <p class="text-sm font-medium text-[#B91C1C] dark:text-red-400" role="alert">{addError}</p>
        {/if}
      </form>

      <div class="px-4 py-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onclick={() => (showAddModal = false)}
          class="min-h-[44px] px-5 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="add-med-form"
          disabled={isSaving}
          class="min-h-[44px] px-5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {isSaving ? 'Saving...' : 'Save Medication'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Record Medication Change Modal -->
{#if changingMed}
  <div
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="record-change-title"
  >
    <button
      type="button"
      tabindex="-1"
      aria-label="Close dialog"
      onclick={() => (changingMed = null)}
      class="modal-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-default"
    ></button>
    <div class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
      <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h2 id="record-change-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
            Record Medication Change
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Current prescription: <strong class="text-[#111C22] dark:text-white">{changingMed.name} {changingMed.dosage}</strong>
          </p>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Updates the medication and adds a dated entry to the timeline.
          </p>
        </div>
        <button
          type="button"
          onclick={() => (changingMed = null)}
          aria-label="Close"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <form id="record-change-form" onsubmit={submitMedicationChange} class="min-h-0 overflow-y-auto overscroll-contain space-y-4 p-4 sm:p-6">
        <div>
          <label for="chg-type" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            What Changed?
          </label>
          <select
            id="chg-type"
            bind:value={changeType}
            class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          >
            <option value="increased">Dosage Increased</option>
            <option value="decreased">Dosage Decreased</option>
            <option value="schedule_changed">Reminder Time / Schedule Changed</option>
            <option value="switched">Switched to a Different Medication</option>
            <option value="stopped">Stopped Medication</option>
          </select>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="chg-date" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Effective Date
            </label>
            <input
              id="chg-date"
              type="date"
              required
              bind:value={changeEffectiveDate}
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>

          {#if changeType !== 'stopped'}
            <div>
              <label for="chg-dosage" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
                New Dosage
              </label>
              <input
                id="chg-dosage"
                type="text"
                required
                bind:value={changeNewDosage}
                placeholder="e.g., 20 mg"
                class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
              />
            </div>
          {/if}
        </div>

        {#if changeType === 'switched'}
          <div>
            <label for="chg-new-name" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              New Medication Name
            </label>
            <input
              id="chg-new-name"
              type="text"
              required
              bind:value={changeNewName}
              placeholder="e.g., Losartan"
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        {/if}

        {#if changeType !== 'stopped'}
          {@render doseTimes('change', changeScheduleTimes)}
        {/if}

        <div>
          <label for="chg-reason" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Doctor's Reason or Notes
          </label>
          <textarea
            id="chg-reason"
            rows="2"
            bind:value={changeReason}
            placeholder="Example: Doctor increased dose because morning systolic averaged 142 mmHg"
            class="w-full px-3.5 py-2.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          ></textarea>
        </div>

        {#if changeError}
          <p class="text-sm font-medium text-[#B91C1C] dark:text-red-400" role="alert">{changeError}</p>
        {/if}
      </form>

      <div class="px-4 py-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onclick={() => (changingMed = null)}
          class="min-h-[44px] px-5 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="record-change-form"
          disabled={isSaving}
          class="min-h-[44px] px-5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {isSaving ? 'Recording...' : 'Record Change'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Edit Existing Medication Modal -->
{#if editingMed}
  <div
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="edit-med-title"
  >
    <button
      type="button"
      tabindex="-1"
      aria-label="Close dialog"
      onclick={() => (editingMed = null)}
      class="modal-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-default"
    ></button>
    <div class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
      <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div>
          <h2 id="edit-med-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
            Edit Medication Details
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Update the current details. To add a dated timeline entry, use Record Change.
          </p>
        </div>
        <button
          type="button"
          onclick={() => (editingMed = null)}
          aria-label="Close"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <form id="edit-med-form" onsubmit={submitEditMedication} class="min-h-0 overflow-y-auto overscroll-contain space-y-4 p-4 sm:p-6">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="edit-med-name" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Medication Name
            </label>
            <input
              id="edit-med-name"
              type="text"
              required
              maxlength="100"
              bind:value={editName}
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="edit-med-dosage" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Dosage
            </label>
            <input
              id="edit-med-dosage"
              type="text"
              required
              maxlength="60"
              bind:value={editDosage}
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="edit-med-start" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Start Date
            </label>
            <input
              id="edit-med-start"
              type="date"
              required
              bind:value={editStartDate}
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="edit-med-prescriber" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Prescribing Doctor (optional)
            </label>
            <input
              id="edit-med-prescriber"
              type="text"
              maxlength="100"
              bind:value={editPrescriber}
              placeholder="e.g., Dr. Elena Vance"
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>

        {@render doseTimes('edit', editScheduleTimes)}

        <div>
          <label for="edit-med-instructions" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Instructions (optional)
          </label>
          <input
            id="edit-med-instructions"
            type="text"
            maxlength="240"
            bind:value={editInstructions}
            placeholder="e.g., Take 1 tablet with water after breakfast"
            class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="edit-med-purpose" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Purpose / Category
            </label>
            <input
              id="edit-med-purpose"
              type="text"
              maxlength="120"
              bind:value={editPurpose}
              placeholder="e.g., ACE Inhibitor · Blood Pressure"
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="edit-med-status" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Status
            </label>
            <select
              id="edit-med-status"
              bind:value={editStatus}
              class="w-full min-h-[46px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            >
              <option value="active">Active (Daily Reminders On)</option>
              <option value="paused">Paused</option>
              <option value="stopped">Stopped</option>
            </select>
          </div>
        </div>

        {#if editError}
          <p class="text-sm font-medium text-[#B91C1C] dark:text-red-400" role="alert">{editError}</p>
        {/if}
      </form>

      <div class="px-4 py-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onclick={() => (editingMed = null)}
          class="min-h-[44px] px-5 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="edit-med-form"
          disabled={isSaving}
          class="min-h-[44px] px-5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {isSaving ? 'Saving...' : 'Save Details'}
        </button>
      </div>
    </div>
  </div>
{/if}
