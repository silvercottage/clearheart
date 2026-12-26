<script lang="ts">
  import type {
    AccentColor,
    ArmUsed,
    CuffSize,
    MonitorType,
    PatientGender,
    PatientProfile,
    PostureUsed,
    ThemeMode,
  } from '../types/health';
  import { ACCENT_COLOR_OPTIONS, CUFF_SIZE_OPTIONS, MONITOR_TYPE_OPTIONS } from '../utils/clinical';
  import Icon from './Icon.svelte';
  import TermTip from './TermTip.svelte';

  interface Props {
    profile: PatientProfile;
    isSaving: boolean;
    onClose: () => void;
    onSave: (profile: PatientProfile) => Promise<void>;
  }

  let { profile, isSaving, onClose, onSave }: Props = $props();

  let draftName = $state('');
  let draftGender = $state<PatientGender>('unspecified');
  let draftDob = $state('');
  let draftDoctor = $state('');
  let draftClinic = $state('');
  let draftPhone = $state('');
  let draftTargetSys = $state(130);
  let draftTargetDia = $state(80);

  let draftMonitorType = $state<MonitorType>('upper_arm_auto');
  let draftMonitorModel = $state('');
  let draftCuffSize = $state<CuffSize>('standard');
  let draftDefaultArm = $state<ArmUsed>('left');
  let draftDefaultPosture = $state<PostureUsed>('seated');
  let draftCalibratedDate = $state('');

  let draftLargeText = $state(false);
  let draftThemeMode = $state<ThemeMode>('system');
  let draftAccentColor = $state<AccentColor>('teal');
  let formError = $state('');

  $effect(() => {
    draftName = profile.name;
    draftGender = profile.gender ?? 'unspecified';
    draftDob = profile.dateOfBirth;
    draftDoctor = profile.doctorName;
    draftClinic = profile.clinicName;
    draftPhone = profile.doctorPhone;
    draftTargetSys = profile.targetSystolic;
    draftTargetDia = profile.targetDiastolic;
    draftMonitorType = profile.monitorType;
    draftMonitorModel = profile.monitorModel;
    draftCuffSize = profile.cuffSize;
    draftDefaultArm = profile.defaultArm;
    draftDefaultPosture = profile.defaultPosture;
    draftCalibratedDate = profile.monitorCalibratedDate;
    draftLargeText = profile.largeTextMode;
    draftThemeMode = profile.themeMode ?? 'system';
    draftAccentColor = profile.accentColor ?? 'teal';
    formError = '';
  });

  function selectMonitorType(type: MonitorType) {
    draftMonitorType = type;
    if (type === 'wrist') {
      draftCuffSize = 'wrist';
    } else if (type === 'wearable') {
      draftCuffSize = 'na';
    } else if (draftCuffSize === 'wrist' || draftCuffSize === 'na') {
      draftCuffSize = 'standard';
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      onClose();
    }
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    formError = '';

    const targetSys = Math.round(Number(draftTargetSys));
    const targetDia = Math.round(Number(draftTargetDia));

    if (!Number.isFinite(targetSys) || targetSys < 90 || targetSys > 180) {
      formError = 'Please enter a Target Systolic between 90 and 180 mmHg.';
      return;
    }
    if (!Number.isFinite(targetDia) || targetDia < 50 || targetDia > 120) {
      formError = 'Please enter a Target Diastolic between 50 and 120 mmHg.';
      return;
    }
    if (targetDia >= targetSys) {
      formError = 'Target Systolic must be higher than Target Diastolic.';
      return;
    }

    try {
      await onSave({
        ...profile,
        name: draftName.trim() || 'Patient',
        gender: draftGender,
        dateOfBirth: draftDob,
        doctorName: draftDoctor.trim(),
        clinicName: draftClinic.trim(),
        doctorPhone: draftPhone.trim(),
        targetSystolic: targetSys,
        targetDiastolic: targetDia,
        monitorType: draftMonitorType,
        monitorModel: draftMonitorModel.trim(),
        cuffSize: draftCuffSize,
        defaultArm: draftDefaultArm,
        defaultPosture: draftDefaultPosture,
        monitorCalibratedDate: draftCalibratedDate,
        largeTextMode: draftLargeText,
        themeMode: draftThemeMode,
        accentColor: draftAccentColor,
        darkMode: draftThemeMode === 'dark',
      });
      onClose();
    } catch (err) {
      formError = err instanceof Error ? err.message : 'Unable to save user settings.';
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div
  class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
  role="dialog"
  aria-modal="true"
  aria-labelledby="user-settings-title"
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
        <h2 id="user-settings-title" class="text-xl font-bold text-[#111C22] dark:text-slate-100">
          User &amp; Monitor Settings
        </h2>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Set the blood pressure monitor, default measurement posture, doctor details, and reading comfort.
        </p>
      </div>
      <button
        type="button"
        onclick={onClose}
        aria-label="Close settings"
        class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <Icon name="close" size={20} />
      </button>
    </div>

    <!-- Scrollable Form -->
    <form id="user-settings-form" onsubmit={handleSubmit} class="overflow-y-auto px-6 py-6 space-y-8">
      <!-- Section 1: Blood Pressure Monitor -->
      <section class="space-y-4">
        <div>
          <h3 class="text-base font-bold text-[#111C22] dark:text-slate-100">
            Blood Pressure Monitor
          </h3>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Choose the monitor used at home. This appears on doctor reports and pre-fills the default arm and posture.
          </p>
        </div>

        <div class="space-y-2" role="radiogroup" aria-label="Blood pressure monitor type">
          {#each MONITOR_TYPE_OPTIONS as option}
            <button
              type="button"
              role="radio"
              aria-checked={draftMonitorType === option.id}
              onclick={() => selectMonitorType(option.id)}
              class="w-full text-left px-4 py-3.5 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer {draftMonitorType === option.id
                ? 'bg-[#F0F9FA] dark:bg-teal-950/40 border-[#0F5C6E] dark:border-teal-500'
                : 'bg-white dark:bg-[#0B1217] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}"
            >
              <span
                class="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors {draftMonitorType === option.id
                  ? 'bg-[#0F5C6E] dark:bg-teal-500 border-[#0F5C6E] dark:border-teal-500 text-white'
                  : 'border-slate-400 dark:border-slate-600 bg-transparent'}"
              >
                {#if draftMonitorType === option.id}
                  <Icon name="check" size={12} />
                {/if}
              </span>
              <span class="block">
                <span class="block text-[15px] font-semibold text-[#111C22] dark:text-slate-100">
                  {option.label}
                </span>
                <span class="block text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {option.note}
                </span>
              </span>
            </button>
          {/each}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label for="set-monitor-model" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Brand &amp; Model (optional)
            </label>
            <input
              id="set-monitor-model"
              type="text"
              maxlength="120"
              bind:value={draftMonitorModel}
              placeholder="e.g., Omron Platinum BP5450"
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>

          <div>
            <label for="set-cuff-size" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Cuff Size
            </label>
            <select
              id="set-cuff-size"
              bind:value={draftCuffSize}
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            >
              {#each CUFF_SIZE_OPTIONS as cuff}
                <option value={cuff.id}>{cuff.label}</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Default Arm
            </span>
            <div class="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] rounded-lg border border-transparent dark:border-slate-800">
              {#each ['left', 'right'] as side}
                <button
                  type="button"
                  onclick={() => (draftDefaultArm = side as ArmUsed)}
                  class="min-h-[38px] rounded-md text-sm font-medium capitalize transition-colors cursor-pointer {draftDefaultArm === side
                    ? 'bg-white dark:bg-[#192836] text-[#111C22] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
                >
                  {side}
                </button>
              {/each}
            </div>
          </div>

          <div>
            <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Default Posture
            </span>
            <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#0B1217] rounded-lg border border-transparent dark:border-slate-800">
              {#each ['seated', 'standing', 'lying'] as pos}
                <button
                  type="button"
                  onclick={() => (draftDefaultPosture = pos as PostureUsed)}
                  class="min-h-[38px] px-1.5 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer {draftDefaultPosture === pos
                    ? 'bg-white dark:bg-[#192836] text-[#111C22] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-white'}"
                >
                  {pos}
                </button>
              {/each}
            </div>
          </div>

          <div>
            <label for="set-calibrated" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Last Checked Date
            </label>
            <input
              id="set-calibrated"
              type="date"
              bind:value={draftCalibratedDate}
              class="w-full min-h-[44px] px-3 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>
      </section>

      <hr class="border-slate-200 dark:border-slate-800" />

      <!-- Section 2: Patient & Physician Details -->
      <section class="space-y-4">
        <div>
          <h3 class="text-base font-bold text-[#111C22] dark:text-slate-100">
            Patient &amp; Physician Profile
          </h3>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Used for personalized target goals and the header of doctor reports.
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label for="set-name" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Patient Name
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxlength="120"
              bind:value={draftName}
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="set-gender" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Gender
            </label>
            <select
              id="set-gender"
              bind:value={draftGender}
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            >
              <option value="unspecified">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>
          <div>
            <label for="set-dob" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Date of Birth
            </label>
            <input
              id="set-dob"
              type="date"
              bind:value={draftDob}
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="set-doctor" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Doctor's Name
            </label>
            <input
              id="set-doctor"
              type="text"
              maxlength="120"
              bind:value={draftDoctor}
              placeholder="e.g., Dr. Elena Vance, MD"
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="set-phone" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Clinic Phone
            </label>
            <input
              id="set-phone"
              type="text"
              maxlength="40"
              bind:value={draftPhone}
              placeholder="(555) 234-8910"
              class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>

        <div>
          <label for="set-clinic" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
            Clinic / Hospital Name
          </label>
          <input
            id="set-clinic"
            type="text"
            maxlength="140"
            bind:value={draftClinic}
            placeholder="Oakridge Cardiology Clinic"
            class="w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
          />
        </div>

        <div class="grid grid-cols-2 gap-4">
          <div>
            <label for="set-tsys" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Target Systolic (&lt; <TermTip term="mmHg" />)
            </label>
            <input
              id="set-tsys"
              type="number"
              inputmode="numeric"
              min="90"
              max="180"
              required
              bind:value={draftTargetSys}
              class="no-spinner w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono tabular-nums text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
          <div>
            <label for="set-tdia" class="block text-sm font-semibold text-[#111C22] dark:text-slate-100 mb-1.5">
              Target Diastolic (&lt; <TermTip term="mmHg" />)
            </label>
            <input
              id="set-tdia"
              type="number"
              inputmode="numeric"
              min="50"
              max="120"
              required
              bind:value={draftTargetDia}
              class="no-spinner w-full min-h-[44px] px-3.5 bg-white dark:bg-[#0B1217] border border-slate-300 dark:border-slate-700 rounded-lg text-[15px] font-mono tabular-nums text-[#111C22] dark:text-slate-100 focus:outline-none focus:border-[#0F5C6E] dark:focus:border-teal-400"
            />
          </div>
        </div>
      </section>

      <hr class="border-slate-200 dark:border-slate-800" />

      <!-- Section 3: Customize (Accent Color, Appearance, & Text Size) -->
      <section class="space-y-4">
        <div>
          <h3 class="text-base font-bold text-[#111C22] dark:text-slate-100">
            Customize
          </h3>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Personalize accent color, theme appearance, and text size.
          </p>
        </div>

        <div class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1217] space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100">Accent Color</span>
              <span class="block text-xs text-slate-500 dark:text-slate-400">Used for primary buttons, active tabs, and trend lines</span>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            {#each ACCENT_COLOR_OPTIONS as opt (opt.id)}
              <button
                type="button"
                onclick={() => (draftAccentColor = opt.id)}
                aria-pressed={draftAccentColor === opt.id}
                class="min-h-[42px] px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer {draftAccentColor === opt.id
                  ? 'bg-slate-50 dark:bg-[#16222D] border-slate-900 dark:border-slate-200'
                  : 'bg-white dark:bg-[#0B1217] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}"
              >
                <span class="inline-flex items-center gap-2 min-w-0">
                  <span
                    class="w-4 h-4 rounded-full shrink-0 border border-black/10 dark:border-white/20"
                    style="background-color: {opt.lightHex};"
                  ></span>
                  <span class="text-xs font-semibold text-[#111C22] dark:text-slate-100 truncate">
                    {opt.label}
                  </span>
                </span>
                {#if draftAccentColor === opt.id}
                  <Icon name="check" size={14} class="text-[#111C22] dark:text-white shrink-0" />
                {/if}
              </button>
            {/each}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={draftLargeText}
            onclick={() => (draftLargeText = !draftLargeText)}
            class="min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer {draftLargeText
              ? 'bg-[#F0F9FA] dark:bg-teal-950/40 border-[#0F5C6E] dark:border-teal-500'
              : 'bg-white dark:bg-[#0B1217] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}"
          >
            <span>
              <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100">Large Text Mode</span>
              <span class="block text-xs text-slate-500 dark:text-slate-400">Increases base font size</span>
            </span>
            <span
              class="w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors {draftLargeText
                ? 'bg-[#0F5C6E] dark:bg-teal-500 border-[#0F5C6E] dark:border-teal-500 text-white'
                : 'border-slate-400 dark:border-slate-600 bg-transparent'}"
            >
              {#if draftLargeText}
                <Icon name="check" size={12} />
              {/if}
            </span>
          </button>

          <div class="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1217]">
            <span class="block text-sm font-semibold text-[#111C22] dark:text-slate-100">Appearance</span>
            <span class="block text-xs text-slate-500 dark:text-slate-400 mb-2.5">Follows system theme by default</span>
            <div class="grid grid-cols-3 gap-1.5">
              {#each [
                { value: 'system', label: 'System', icon: 'monitor' },
                { value: 'light', label: 'Light', icon: 'sun' },
                { value: 'dark', label: 'Dark', icon: 'moon' },
              ] as opt (opt.value)}
                <button
                  type="button"
                  onclick={() => (draftThemeMode = opt.value as ThemeMode)}
                  class="min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer {draftThemeMode === opt.value
                    ? 'bg-[#0F5C6E] dark:bg-teal-600 text-white border-[#0F5C6E] dark:border-teal-500'
                    : 'bg-slate-50 dark:bg-[#111B24] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'}"
                >
                  <Icon name={opt.icon as 'monitor' | 'sun' | 'moon'} size={13} />
                  <span>{opt.label}</span>
                </button>
              {/each}
            </div>
          </div>
        </div>
      </section>

      {#if formError}
        <p class="text-sm font-medium text-[#B91C1C] dark:text-red-400" role="alert">{formError}</p>
      {/if}
    </form>

    <!-- Footer Actions -->
    <div class="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F7F9FA] dark:bg-[#0D151C] flex items-center justify-end gap-3">
      <button
        type="button"
        onclick={onClose}
        class="min-h-[44px] px-5 bg-white dark:bg-[#16222D] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="user-settings-form"
        disabled={isSaving}
        class="min-h-[44px] px-6 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
      >
        {isSaving ? 'Saving...' : 'Save Settings'}
      </button>
    </div>
  </div>
</div>
