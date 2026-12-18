import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
let openCount = 0;

// Focus handling for a modal window:
// - on open, focus goes to the window (or the element marked autofocus inside it);
// - Tab and Shift+Tab stay inside the window;
// - the page behind does not scroll;
// - on close, focus returns to the element that opened the window.
export function useDialogFocus(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!el.contains(document.activeElement)) {
      const first = el.querySelector<HTMLElement>('[autofocus], [data-autofocus]');
      (first || el).focus({ preventScroll: true });
    }
    if (openCount++ === 0) { document.documentElement.dataset.scrollLock = ''; document.body.style.overflow = 'hidden'; }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      // Only the topmost window handles the keys.
      const windows = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (windows[windows.length - 1] !== el) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(i => i.offsetParent !== null || i === document.activeElement);
      if (!items.length) { e.preventDefault(); el.focus(); return; }
      const first = items[0], last = items[items.length - 1], active = document.activeElement;
      if (e.shiftKey && (active === first || active === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
      else if (!el.contains(active)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (--openCount === 0) { delete document.documentElement.dataset.scrollLock; document.body.style.overflow = ''; }
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [ref]);
}
