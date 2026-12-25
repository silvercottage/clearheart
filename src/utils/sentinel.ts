import { Sentinel } from '@staticcanvas/sentinel';

const PROGRESS_THRESHOLDS = [0, 0.04, 0.1, 0.18, 0.28, 0.42, 0.6, 0.8, 1];

let sharedReactiveSentinel: Sentinel | null = null;
let sharedSceneSentinel: Sentinel | null = null;
let sharedTriggerSentinel: Sentinel | null = null;
let sharedAnchorSentinel: Sentinel | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getReactiveSentinel(): Sentinel | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedReactiveSentinel) {
    sharedReactiveSentinel = new Sentinel({
      threshold: PROGRESS_THRESHOLDS,
      rootMargin: '0px 0px -18px 0px',
    });
  }
  return sharedReactiveSentinel;
}

function getSceneSentinel(): Sentinel | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedSceneSentinel) {
    sharedSceneSentinel = new Sentinel({
      threshold: 0.08,
      rootMargin: '0px 0px -20px 0px',
    });
  }
  return sharedSceneSentinel;
}

function getTriggerSentinel(): Sentinel | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedTriggerSentinel) {
    sharedTriggerSentinel = new Sentinel({
      threshold: 0.01,
      rootMargin: '180px 0px 180px 0px',
    });
  }
  return sharedTriggerSentinel;
}

function getAnchorSentinel(): Sentinel | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedAnchorSentinel) {
    sharedAnchorSentinel = new Sentinel({
      threshold: 0,
    });
  }
  return sharedAnchorSentinel;
}

export interface SentinelReactiveOptions {
  once?: boolean;
  delay?: number;
}

/**
 * Svelte 5 attachment ({@attach sentinelReactive()}) powered by @staticcanvas/sentinel.
 * Continuously reacts as elements enter and leave the viewport on scroll, tracking
 * scroll direction edge (above/below) and smooth visibility progress (0 -> 1).
 */
export function sentinelReactive(options: SentinelReactiveOptions = {}) {
  const { once = false, delay = 0 } = options;

  return (node: HTMLElement) => {
    if (prefersReducedMotion()) {
      node.classList.add('sentinel-visible');
      node.style.setProperty('--sentinel-progress', '1');
      return;
    }

    node.classList.add('sentinel-reactive');
    node.dataset.sentinelEdge = 'below';
    node.style.setProperty('--sentinel-progress', '0');

    const sentinel = getReactiveSentinel();
    if (!sentinel) {
      node.classList.add('sentinel-visible');
      node.style.setProperty('--sentinel-progress', '1');
      return;
    }

    const stop = sentinel.watch(node, {
      inView: 'sentinel-visible',
      outView: once ? undefined : 'sentinel-resting',
      once,
      delay,
      independent: true,
      progress: (el, ratio, entry) => {
        const htmlEl = el as HTMLElement;
        // Reach full clarity quickly (by ~22% visibility) so medical numbers stay crisp
        const normalized = Math.min(1, Math.max(0, ratio / 0.22));
        htmlEl.style.setProperty('--sentinel-progress', normalized.toFixed(3));

        if (!entry.isIntersecting) {
          htmlEl.dataset.sentinelEdge = entry.boundingClientRect.top < 0 ? 'above' : 'below';
        } else {
          htmlEl.dataset.sentinelEdge = 'in';
        }
      },
    });

    return () => {
      stop();
    };
  };
}

/**
 * Backward-compatible alias for reactive scroll reveals.
 */
export function sentinelReveal(delay = 0) {
  return sentinelReactive({ once: false, delay });
}

/**
 * Svelte 5 attachment ({@attach sentinelScene('.sentinel-item', 55)}) powered by
 * @staticcanvas/sentinel's built-in scene() choreography for staggered child motion.
 */
export function sentinelScene(childSelector = '[data-sentinel-item]', stagger = 55) {
  return (node: HTMLElement) => {
    const markAllVisible = () => {
      node.querySelectorAll<HTMLElement>(childSelector).forEach((child) => {
        child.classList.add('sentinel-item-visible');
      });
    };

    if (prefersReducedMotion()) {
      markAllVisible();
      return;
    }

    node.querySelectorAll<HTMLElement>(childSelector).forEach((child) => {
      child.classList.add('sentinel-item');
    });

    const sentinel = getSceneSentinel();
    if (!sentinel) {
      markAllVisible();
      return;
    }

    const stop = sentinel.scene(node, {
      children: childSelector,
      addClass: 'sentinel-item-visible',
      stagger,
    });

    return () => {
      stop();
    };
  };
}

/**
 * Svelte 5 attachment ({@attach sentinelOnEnter(cb)}) powered by @staticcanvas/sentinel
 * that fires whenever the element enters the viewport (for incremental history pagination).
 */
export function sentinelOnEnter(callback: () => void) {
  return (node: HTMLElement) => {
    const sentinel = getTriggerSentinel();
    if (!sentinel) return;

    const stop = sentinel.watch(node, {
      independent: true,
      enter: () => {
        callback();
      },
    });

    return () => {
      stop();
    };
  };
}

/**
 * Svelte 5 attachment ({@attach sentinelScrollAnchor(cb)}) for watching a 1px top anchor
 * so sticky headers react smoothly to page scroll without window scroll listeners.
 */
export function sentinelScrollAnchor(onScrolledChange: (scrolled: boolean) => void) {
  return (node: HTMLElement) => {
    const sentinel = getAnchorSentinel();
    if (!sentinel) return;

    const stop = sentinel.watch(node, {
      independent: true,
      enter: () => onScrolledChange(false),
      leave: () => onScrolledChange(true),
    });

    return () => {
      stop();
    };
  };
}
