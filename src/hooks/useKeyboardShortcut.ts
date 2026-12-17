import { useEffect } from 'react';

export function useKeyboardShortcut(
  key: string,
  callback: (e: KeyboardEvent) => void,
  options: { ctrlOrMeta?: boolean; enabled?: boolean } = {}
) {
  const { ctrlOrMeta = false, enabled = true } = options;

  useEffect(() => {
    if (!enabled) return;
    const handler = (e: KeyboardEvent) => {
      if (ctrlOrMeta && !(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === key.toLowerCase()) {
        callback(e);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [key, callback, ctrlOrMeta, enabled]);
}
