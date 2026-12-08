// Motion helpers built on GSAP. Everything here is decorative: it only moves or fades elements that are
// already rendered with their final text, and it does nothing when the user asks for reduced motion.
import { useEffect, useLayoutEffect } from 'react';
import gsap from 'gsap';

const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;
export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Staggered rise-and-fade for the direct children of `ref` (and of any `.grid` inside it), run on mount and
 * whenever one of `deps` changes. Elements end with no inline styles left behind.
 */
export function useReveal(ref, deps = [], { selector = ':scope > *, :scope > * > .grid > *, :scope > .grid > *', y = 14, stagger = 0.045 } = {}) {
  useIso(() => {
    const root = ref.current;
    if (!root || reducedMotion()) return undefined;
    const items = [...root.querySelectorAll(selector)].slice(0, 40);
    if (!items.length) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(items, { opacity: 0, y }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger, clearProps: 'opacity,transform' });
    }, root);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** A short fade for a whole panel (used when the page section changes). */
export function useFadeIn(ref, deps = []) {
  useIso(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return undefined;
    const t = gsap.fromTo(el, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', clearProps: 'opacity,transform' });
    return () => t.kill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export { gsap };
