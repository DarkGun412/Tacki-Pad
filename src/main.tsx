import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Prevent browser/OS focus highlight rings from appearing on buttons/links after mouse or touch clicks
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let pointerDown = false;
  let recentPointer = false;
  let resetTimer: number | null = null;

  const armGrace = () => {
    recentPointer = true;
    if (resetTimer !== null) window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      recentPointer = false;
      resetTimer = null;
    }, 450);
  };

  window.addEventListener(
    'pointerdown',
    () => {
      pointerDown = true;
      armGrace();
    },
    true
  );

  const clearPointerDown = () => {
    pointerDown = false;
    armGrace();
  };

  window.addEventListener('pointerup', clearPointerDown, true);
  window.addEventListener('pointercancel', clearPointerDown, true);
  window.addEventListener(
    'keydown',
    () => {
      pointerDown = false;
      recentPointer = false;
    },
    true
  );

  document.addEventListener(
    'focusin',
    (e) => {
      if (!pointerDown && !recentPointer) return;
      const target = e.target as HTMLElement | null;
      if (!target || target.isContentEditable) return;
      const tag = target.tagName;
      if (
        tag === 'BUTTON' ||
        tag === 'A' ||
        tag === 'SUMMARY' ||
        target.getAttribute('role') === 'button'
      ) {
        if (target.closest('.board-search-pill')) return;
        queueMicrotask(() => {
          if (document.activeElement === target) {
            target.blur();
          }
        });
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Register minimal Service Worker in production so Android Chrome & Chromium install TackiPad as a true standalone PWA
if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore registration failures in restricted/private contexts
    });
  });
}
