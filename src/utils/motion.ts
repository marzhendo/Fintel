import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

export type DropdownOrigin =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Reads a CSS duration custom property (e.g. "150ms" or "0.25s") from :root.
 * Supports var(--token) indirection safely up to 3 hops.
 */
export function readMotionMs(cssVar: string, fallbackMs: number, depth = 0): number {
  if (typeof window === "undefined" || typeof document === "undefined" || depth > 3) {
    return fallbackMs;
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
  if (!raw) return fallbackMs;

  if (raw.startsWith("var(") && raw.endsWith(")")) {
    const inner = raw.slice(4, -1).split(",")[0]?.trim();
    if (inner?.startsWith("--")) {
      return readMotionMs(inner, fallbackMs, depth + 1);
    }
  }

  const num = parseFloat(raw);
  if (!Number.isFinite(num)) return fallbackMs;
  if (raw.endsWith("ms")) return num;
  if (raw.endsWith("s")) return num * 1000;
  return num;
}

/**
 * Presence + .is-open / .is-closing lifecycle hook for .t-modal, .t-modal-backdrop, and .t-dropdown.
 * Tracks shouldRenderRef alongside state so useEffect does not re-run and cancel rAFs on open.
 */
export function usePresenceTransition(
  isOpen: boolean,
  closeDurationVar: "--modal-close-dur" | "--dropdown-close-dur" | "--toast-close" = "--modal-close-dur",
  fallbackCloseMs = 150
): {
  shouldRender: boolean;
  stateClass: "" | "is-open" | "is-closing";
  isOpenState: boolean;
  isClosingState: boolean;
} {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const shouldRenderRef = useRef(isOpen);
  const [phase, setPhase] = useState<"closed" | "entering" | "open" | "closing">(
    isOpen ? "entering" : "closed"
  );

  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const cancelTimers = () => {
      if (raf1Ref.current !== null) cancelAnimationFrame(raf1Ref.current);
      if (raf2Ref.current !== null) cancelAnimationFrame(raf2Ref.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      raf1Ref.current = null;
      raf2Ref.current = null;
      closeTimerRef.current = null;
    };

    const updateShouldRender = (next: boolean) => {
      shouldRenderRef.current = next;
      setShouldRender(next);
    };

    cancelTimers();

    if (isOpen) {
      updateShouldRender(true);
      if (prefersReducedMotion()) {
        setPhase("open");
        return cancelTimers;
      }
      setPhase("entering");
      raf1Ref.current = requestAnimationFrame(() => {
        raf2Ref.current = requestAnimationFrame(() => {
          setPhase("open");
        });
      });
    } else if (shouldRenderRef.current) {
      if (prefersReducedMotion()) {
        setPhase("closed");
        updateShouldRender(false);
        return cancelTimers;
      }
      setPhase("closing");
      const closeMs = readMotionMs(closeDurationVar, fallbackCloseMs);
      closeTimerRef.current = window.setTimeout(() => {
        setPhase("closed");
        updateShouldRender(false);
      }, closeMs);
    }

    return cancelTimers;
  }, [isOpen, closeDurationVar, fallbackCloseMs]);

  const stateClass = phase === "open" ? "is-open" : phase === "closing" ? "is-closing" : "";
  return {
    shouldRender,
    stateClass,
    isOpenState: phase === "open",
    isClosingState: phase === "closing",
  };
}

/**
 * Sliding pill controller for .t-tabs / .t-tab[aria-selected="true"] / .t-tabs-pill.
 * Snaps without transition on initial mount, container resize, and optional recalcKey changes.
 */
export function useSlidingTabs<T extends string | number>(
  activeValue: T,
  recalcKey?: string | number | boolean
): {
  containerRef: RefObject<HTMLDivElement | null>;
  pillRef: RefObject<HTMLSpanElement | null>;
} {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const initializedRef = useRef(false);
  const lastRecalcRef = useRef(recalcKey);

  const positionPill = (animate: boolean) => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const activeTab =
      container.querySelector<HTMLElement>('.t-tab[aria-selected="true"]') ??
      container.querySelector<HTMLElement>(".t-tab");
    if (!activeTab) return;

    const x = activeTab.offsetLeft;
    const w = activeTab.offsetWidth;

    if (!animate || prefersReducedMotion()) {
      const prevTransition = pill.style.transition;
      pill.style.transition = "none";
      pill.style.transform = `translateX(${x}px)`;
      pill.style.width = `${w}px`;
      void pill.offsetWidth;
      pill.style.transition = prevTransition;
    } else {
      pill.style.transform = `translateX(${x}px)`;
      pill.style.width = `${w}px`;
    }
  };

  useLayoutEffect(() => {
    const recalcChanged = lastRecalcRef.current !== recalcKey;
    lastRecalcRef.current = recalcKey;

    if (!initializedRef.current || recalcChanged) {
      positionPill(false);
      initializedRef.current = true;
    } else {
      positionPill(true);
    }
  }, [activeValue, recalcKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleResize = () => positionPill(false);
    window.addEventListener("resize", handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => positionPill(false));
      observer.observe(container);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, []);

  return { containerRef, pillRef };
}

/**
 * Calibrates SVG stroke-dasharray / stroke-dashoffset via getTotalLength() (+1px safety)
 * so .t-success-check draws cleanly without pre-reveal or clipping.
 */
export function calibrateSuccessCheck(wrapper: HTMLElement | null): void {
  if (!wrapper) return;
  const paths = wrapper.querySelectorAll<SVGGeometryElement>(
    "svg path, svg polyline, svg line, svg circle"
  );
  paths.forEach((path) => {
    if (typeof path.getTotalLength === "function") {
      const len = Math.ceil(path.getTotalLength()) + 1;
      path.style.strokeDasharray = String(len);
      if (wrapper.getAttribute("data-state") !== "in") {
        path.style.strokeDashoffset = String(len);
      }
    }
  });
}

export function triggerSuccessCheck(wrapper: HTMLElement | null): void {
  if (!wrapper) return;
  calibrateSuccessCheck(wrapper);
  wrapper.setAttribute("data-state", "out");
  void wrapper.offsetWidth;
  wrapper.setAttribute("data-state", "in");
}

export function useSuccessCheck(active: boolean): RefObject<HTMLSpanElement | null> {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    calibrateSuccessCheck(el);
    if (active) {
      triggerSuccessCheck(el);
    } else {
      el.setAttribute("data-state", "out");
      calibrateSuccessCheck(el);
    }
  }, [active]);

  return ref;
}

const softSwapTimers = new WeakMap<HTMLElement, number>();

/**
 * Imperative cross-blur soft text swap for .t-text-soft (transitions-dev #34).
 * Keep the target element empty in JSX when driving it with softSwapText/useSoftTextSwap
 * so React reconciliation never collides with replaceChildren().
 */
export function softSwapText(el: HTMLElement | null, next: string): void {
  if (!el) return;
  const prev = el.dataset.text ?? el.textContent ?? "";
  if (prev === next) return;
  el.dataset.text = next;

  const existingTimer = softSwapTimers.get(el);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    softSwapTimers.delete(el);
  }

  if (prefersReducedMotion()) {
    el.classList.remove("is-swapping");
    el.style.removeProperty("width");
    el.textContent = next;
    return;
  }

  const out = document.createElement("span");
  out.className = "t-text-soft-old";
  out.setAttribute("aria-hidden", "true");
  out.textContent = prev;

  const inn = document.createElement("span");
  inn.className = "t-text-soft-new";
  inn.textContent = next;

  const w0 = el.getBoundingClientRect().width;
  el.classList.remove("is-swapping");
  el.replaceChildren(out, inn);
  const w1 = inn.getBoundingClientRect().width;
  el.style.width = `${w0}px`;
  void el.offsetWidth;
  el.classList.add("is-swapping");
  el.style.width = `${w1}px`;

  const settleMs =
    Math.max(readMotionMs("--text-soft-dur", 200), readMotionMs("--text-soft-resize-dur", 240)) + 40;
  const timer = window.setTimeout(() => {
    el.classList.remove("is-swapping");
    el.style.removeProperty("width");
    el.textContent = next;
    softSwapTimers.delete(el);
  }, settleMs);
  softSwapTimers.set(el, timer);
}

/**
 * React-safe hook for .t-text-soft: attach ref to an empty <span ref={ref} className="t-text-soft" />.
 * Sets initial text synchronously without animating, then cross-blurs on subsequent changes.
 */
export function useSoftTextSwap(text: string): RefObject<HTMLSpanElement | null> {
  const ref = useRef<HTMLSpanElement | null>(null);
  const mountedRef = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!mountedRef.current) {
      el.dataset.text = text;
      el.textContent = text;
      mountedRef.current = true;
      return;
    }
    softSwapText(el, text);
  }, [text]);

  useEffect(() => {
    const el = ref.current;
    return () => {
      if (!el) return;
      const timer = softSwapTimers.get(el);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        softSwapTimers.delete(el);
      }
    };
  }, []);

  return ref;
}
