<script lang="ts">
  interface Props {
    size?: number;
    class?: string;
  }

  let { size = 30, class: className = '' }: Props = $props();
</script>

<!-- Unique ClearHeart Geometric Heart & Arterial Pulse Emblem -->
<svg
  xmlns="http://www.w3.org/2000/svg"
  width={size}
  height={size}
  viewBox="0 0 36 36"
  fill="none"
  class={className}
  aria-hidden="true"
>
  <!-- Subtle rounded vessel framing -->
  <rect
    x="1.5"
    y="1.5"
    width="33"
    height="33"
    rx="9.5"
    class="fill-[#0F5C6E]/10 stroke-[#0F5C6E]/30 dark:fill-teal-400/12 dark:stroke-teal-400/30"
    stroke-width="1.5"
  />
  <!-- Architectural heart contour -->
  <path
    d="M18 27.6C18 27.6 8.2 21.8 8.2 14.3C8.2 10.9 10.8 8.4 13.9 8.4C15.9 8.4 17.3 9.4 18 10.7C18.7 9.4 20.1 8.4 22.1 8.4C25.2 8.4 27.8 10.9 27.8 14.3C27.8 21.8 18 27.6 18 27.6Z"
    class="stroke-[#0F5C6E] dark:stroke-teal-400"
    stroke-width="2.1"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <!-- Crisp single-beat pulse line passing serenely through center -->
  <path
    d="M11.6 16.7H14.5L16.1 13.3L18.4 20.1L20.1 16.7H24.4"
    class="stroke-[#0F5C6E] dark:stroke-teal-300"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>
