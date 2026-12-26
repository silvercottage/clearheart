<script lang="ts">
  export type MedicalTermKey = 'mmHg' | 'BP' | 'SYS' | 'DIA' | 'BPM' | 'PP' | 'MAP' | 'AHA' | 'DOB';

  const TERM_DEFS: Record<MedicalTermKey, { title: string; body: string }> = {
    mmHg: {
      title: 'Millimetres of Mercury (mmHg)',
      body: 'Standard unit used to measure blood pressure.',
    },
    BP: {
      title: 'Blood Pressure (BP)',
      body: 'Force of blood against artery walls, shown as systolic over diastolic.',
    },
    SYS: {
      title: 'Systolic Pressure (SYS)',
      body: 'Top number: pressure in your arteries when the heart beats.',
    },
    DIA: {
      title: 'Diastolic Pressure (DIA)',
      body: 'Bottom number: pressure in your arteries when the heart rests between beats.',
    },
    BPM: {
      title: 'Beats Per Minute (BPM)',
      body: 'Heart rate: number of times your heart beats each minute.',
    },
    PP: {
      title: 'Pulse Pressure (PP)',
      body: 'Difference between systolic and diastolic pressure (SYS − DIA). Around 40 mmHg is typical.',
    },
    MAP: {
      title: 'Mean Arterial Pressure (MAP)',
      body: 'Average arterial pressure across one heartbeat cycle. Typically 70–100 mmHg.',
    },
    AHA: {
      title: 'American Heart Association (AHA)',
      body: 'Guideline blood pressure zones: Normal, Elevated, Stage 1, Stage 2, and Crisis.',
    },
    DOB: {
      title: 'Date of Birth (DOB)',
      body: 'Patient birth date included on clinical reports.',
    },
  };

  interface Props {
    term: MedicalTermKey;
    label?: string;
    class?: string;
  }

  let { term, label = term, class: className = '' }: Props = $props();
  let def = $derived(TERM_DEFS[term]);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Make the Lume definition available on keyboard focus.) -->
<abbr
  tabindex="0"
  data-lume={def.body}
  data-lume-title={def.title}
  data-lume-direction="top"
  class="no-underline cursor-help border-b border-dotted border-current/45 hover:border-current rounded-xs {className}"
>
  {label}
</abbr>
