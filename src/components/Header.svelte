<script lang="ts">
  import type { ActiveTab } from '../types/health';
  import ClearHeartLogo from './ClearHeartLogo.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    activeTab: ActiveTab;
    scrolled?: boolean;
    onSelectTab: (tab: ActiveTab) => void;
    onOpenLogModal: () => void;
  }

  let { activeTab, scrolled = false, onSelectTab, onOpenLogModal }: Props = $props();

  const navItems: { id: ActiveTab; label: string; icon: IconName }[] = [
    { id: 'today', label: 'Today', icon: 'home' },
    { id: 'trends', label: 'Trends', icon: 'chart' },
    { id: 'medications', label: 'Medications', icon: 'pill' },
    { id: 'report', label: 'Doctor Report', icon: 'file' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
  ];
</script>

<!-- Top navigation bar -->
<header
  class="no-print sticky top-0 z-30 bg-white/95 dark:bg-[#0F171E]/95 backdrop-blur-sm border-b transition-all duration-300 {scrolled
    ? 'border-slate-300/90 dark:border-slate-700/90 shadow-sm shadow-slate-900/5 dark:shadow-black/30'
    : 'border-slate-200 dark:border-slate-800'}"
>
  <div class="w-full px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 xl:gap-8">
    <!-- Zone 1: Unique ClearHeart emblem + single-line brand wordmark -->
    <button
      type="button"
      onclick={() => onSelectTab('today')}
      class="flex items-center gap-1.5 sm:gap-2.5 text-xl font-bold tracking-tight text-[#111C22] dark:text-slate-100 hover:text-[#0F5C6E] dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5C6E] rounded"
      style="font-family: var(--font-display);"
    >
      <ClearHeartLogo size={30} />
      <span>ClearHeart</span>
    </button>

    <!-- Zone 2: Clean single-line typography + icon navigation links -->
    <nav class="hidden lg:flex items-center gap-3 xl:gap-6" aria-label="Main navigation">
      {#each navItems as item}
        <button
          type="button"
          onclick={() => onSelectTab(item.id)}
          class="relative py-2 inline-flex items-center gap-2 text-[15px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5C6E] rounded {activeTab === item.id
            ? 'text-[#0F5C6E] dark:text-teal-400'
            : 'text-slate-600 dark:text-slate-400 hover:text-[#111C22] dark:hover:text-slate-100'}"
          aria-current={activeTab === item.id ? 'page' : undefined}
        >
          <Icon name={item.icon} size={17} />
          <span>{item.label}</span>
          {#if activeTab === item.id}
            <span
              class="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-[#0F5C6E] dark:bg-teal-400"
            ></span>
          {/if}
        </button>
      {/each}
    </nav>

    <!-- Zone 3: Single primary action button -->
    <div class="shrink-0">
      <button
        type="button"
        onclick={onOpenLogModal}
        class="min-h-[44px] px-2.5 sm:px-5 py-2.5 bg-[#0F5C6E] hover:bg-[#0B4654] dark:bg-teal-600 dark:hover:bg-teal-500 active:scale-[0.99] text-white text-[15px] font-semibold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C6E]"
      >
        <Icon name="plus" size={18} />
        <span>Log Reading</span>
      </button>
    </div>
  </div>
</header>

<!-- Mobile thumb-zone bottom navigation (within 15% sticky height cap) -->
<nav
  class="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F171E]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
  aria-label="Mobile navigation"
>
  <div class="grid grid-cols-5 min-h-[4rem] pb-[env(safe-area-inset-bottom)]">
    {#each navItems as item}
      <button
        type="button"
        onclick={() => onSelectTab(item.id)}
        class="flex flex-col items-center justify-center gap-1 min-h-[4rem] cursor-pointer transition-colors {activeTab === item.id
          ? 'text-[#0F5C6E] dark:text-teal-400 font-semibold'
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}"
        aria-current={activeTab === item.id ? 'page' : undefined}
      >
        <Icon name={item.icon} size={20} />
        <span class="px-1 text-center text-[11px] leading-tight">{item.label}</span>
      </button>
    {/each}
  </div>
</nav>
