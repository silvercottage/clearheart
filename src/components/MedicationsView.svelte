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

  function addTimeSlot(target: 'add' | 'edit' | 'change') {
    if (target === 'add' && newScheduleTimes.length < 4) {
      newScheduleTimes = [...newScheduleTimes, '20:00'];
    } else if (target === 'edit' && editScheduleTimes.length < 4) {
      editScheduleTimes = [...editScheduleTimes, '20:00'];
    } else if (target === 'change' && changeScheduleTimes.length < 4) {
      changeScheduleTimes = [...changeScheduleTimes, '20:00'];
    }
  }

  function removeTimeSlot(target: 'add' | 'edit' | 'change', idx: number) {
    if (target === 'add' && newScheduleTimes.length > 1) {
      newScheduleTimes = newScheduleTimes.filter((_, i) => i !== idx);
    } else if (target === 'edit' && editScheduleTimes.length > 1) {
      editScheduleTimes = editScheduleTimes.filter((_, i) => i !== idx);
    } else if (target === 'change' && changeScheduleTimes.length > 1) {
      changeScheduleTimes = changeScheduleTimes.filter((_, i) => i !== idx);
    }
  }

  function updateTimeSlot(target: 'add' | 'edit' | 'change', idx: number, value: string) {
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
    if (!editingMed) return;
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
    if (!changingMed) return;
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

<div class="space-y-8">
  <!-- Header -->
  <section class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold text-[#111C22] dark:text-slate-100 tracking-tight">
        Heart Medications &amp; Dosage History
      </h1>
      <p class="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
        Keep daily reminders accurate and record every prescription adjustment so trends show how the body responds.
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
          <li class="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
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
                Daily reminder:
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

            <div class="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onclick={() => openEditModal(med)}
                class="min-h-[44px] px-4 py-2 bg-white dark:bg-[#16222D] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111C22] dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Icon name="edit" size={16} />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onclick={() => openChangeModal(med)}
                class="min-h-[44px] px-4 py-2 bg-[#F7F9FA] dark:bg-[#0B1217] hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0F5C6E] dark:text-teal-400 border border-[#0F5C6E]/30 dark:border-teal-500/40 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Icon name="refresh" size={16} />
                <span>Record Dosage Change</span>
              </button>

              {#if confirmingDeleteMedId === med.id}
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onclick={async () => {
                      await onDeleteMedication(med.id);
                      confirmingDeleteMedId = null;
                    }}
                    class="min-h-[40px] px-3 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg cursor-pointer"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    onclick={() => (confirmingDeleteMedId = null)}
                    class="min-h-[40px] px-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              {:else}
                <button
                  type="button"
                  onclick={() => (confirmingDeleteMedId = med.id)}
                  aria-label="Remove medication"
                  class="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-[#B91C1C] dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                >
                  <Icon name="trash" size={17} />
                </button>
              {/if}
            </div>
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
        Previous / Stopped Medications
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
            <div class="flex items-center gap-3">
              <button
                type="button"
                onclick={() => openEditModal(med)}
                class="min-h-[36px] px-3 text-xs font-semibold text-[#0F5C6E] dark:text-teal-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Icon name="edit" size={14} />
                <span>Edit / Resume</span>
              </button>
              <button
                type="button"
                onclick={() => onDeleteMedication(med.id)}
                class="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#B91C1C] dark:hover:text-red-400 cursor-pointer"
              >
                Remove from list
              </button>
            </div>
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
          When a doctor adjusts a dose or switches a pill, tap "Record Dosage Change" above to log it.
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
    <div class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
      <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 id="add-med-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
          Add Heart Medication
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

      <form id="add-med-form" onsubmit={submitAddMedication} class="p-6 overflow-y-auto space-y-4">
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
              Prescribing Doctor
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

        <div>
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-sm font-semibold text-[#111C22] dark:text-slate-100">Daily Reminder Time(s)</span>
            {#if newScheduleTimes.length < 4}
              <button
                type="button"
                onclick={() => addTimeSlot('add')}
                class="text-xs font-semibold text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
              >
                + Add another dose time
              </button>
            {/if}
          </div>
          <div class="space-y-2">
            {#each newScheduleTimes as time, idx}
              <div class="flex items-center gap-2">
                <input
                  type="time"
                  value={time}
                  oninput={(e) => updateTimeSlot('add', idx, e.currentTarget.value)}
                  class="flex-1 min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
                />
                {#if newScheduleTimes.length > 1}
                  <button
                    type="button"
                    onclick={() => removeTimeSlot('add', idx)}
                    class="min-h-[44px] px-3 text-sm text-slate-500 hover:text-[#B91C1C] dark:hover:text-red-400 cursor-pointer"
                  >
                    Remove
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        </div>

        <div>
          <label for="med-instructions" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Simple Instructions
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

      <div class="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex justify-end gap-3">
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
    <div class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
      <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h2 id="record-change-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
            Record Medication Change
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Current: <strong class="text-[#111C22] dark:text-white">{changingMed.name} {changingMed.dosage}</strong>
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

      <form id="record-change-form" onsubmit={submitMedicationChange} class="p-6 overflow-y-auto space-y-4">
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
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-sm font-semibold text-[#111C22] dark:text-slate-100">Updated Schedule Time(s)</span>
              {#if changeScheduleTimes.length < 4}
                <button
                  type="button"
                  onclick={() => addTimeSlot('change')}
                  class="text-xs font-semibold text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
                >
                  + Add time
                </button>
              {/if}
            </div>
            <div class="space-y-2">
              {#each changeScheduleTimes as time, idx}
                <div class="flex items-center gap-2">
                  <input
                    type="time"
                    value={time}
                    oninput={(e) => updateTimeSlot('change', idx, e.currentTarget.value)}
                    class="flex-1 min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
                  />
                  {#if changeScheduleTimes.length > 1}
                    <button
                      type="button"
                      onclick={() => removeTimeSlot('change', idx)}
                      class="min-h-[44px] px-3 text-sm text-slate-500 hover:text-[#B91C1C] dark:hover:text-red-400 cursor-pointer"
                    >
                      Remove
                    </button>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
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

      <div class="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex justify-end gap-3">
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
          {isSaving ? 'Recording...' : 'Save Change to History'}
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
    <div class="modal-panel relative z-10 bg-white dark:bg-[#111B24] w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
      <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div>
          <h2 id="edit-med-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
            Edit Medication Details
          </h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Update details, reminder times, or status. Use "Record Dosage Change" to log a doctor adjustment on trend charts.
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

      <form id="edit-med-form" onsubmit={submitEditMedication} class="p-6 overflow-y-auto space-y-4">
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
              Prescribing Doctor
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

        <div>
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-sm font-semibold text-[#111C22] dark:text-slate-100">Daily Reminder Time(s)</span>
            {#if editScheduleTimes.length < 4}
              <button
                type="button"
                onclick={() => addTimeSlot('edit')}
                class="text-xs font-semibold text-[#0F5C6E] dark:text-teal-400 hover:underline cursor-pointer"
              >
                + Add another dose time
              </button>
            {/if}
          </div>
          <div class="space-y-2">
            {#each editScheduleTimes as time, idx}
              <div class="flex items-center gap-2">
                <input
                  type="time"
                  value={time}
                  oninput={(e) => updateTimeSlot('edit', idx, e.currentTarget.value)}
                  class="flex-1 min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
                />
                {#if editScheduleTimes.length > 1}
                  <button
                    type="button"
                    onclick={() => removeTimeSlot('edit', idx)}
                    class="min-h-[44px] px-3 text-sm text-slate-500 hover:text-[#B91C1C] dark:hover:text-red-400 cursor-pointer"
                  >
                    Remove
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        </div>

        <div>
          <label for="edit-med-instructions" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Simple Instructions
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

        {#if editError}
          <p class="text-sm font-medium text-[#B91C1C] dark:text-red-400" role="alert">{editError}</p>
        {/if}
      </form>

      <div class="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex justify-end gap-3">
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
          {isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  </div>
{/if}
