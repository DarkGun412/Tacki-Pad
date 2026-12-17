const SOUND_MUTED_KEY = 'tackipad_notif_sound_muted';
const SOUND_CHANGE_EVENT = 'tackipad:notif-sound-change';
const MIN_SOUND_GAP_MS = 450;

export type NotificationSoundKind = 'notification' | 'chat';

type WebkitAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockWired = false;
let lastPlayedAt = 0;
let activeOpenChatBoardId: string | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx) return sharedAudioCtx;
  const Ctor =
    window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

/**
 * Arms a lightweight one-time listener so the browser AudioContext unlocks
 * on the first user gesture (required by Chrome/Safari/mobile autoplay rules).
 */
export function initNotificationAudioUnlock(): void {
  if (audioUnlockWired || typeof window === 'undefined') return;
  audioUnlockWired = true;

  const onGesture = () => {
    unlockAudioContext();
    if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
    }
  };

  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
}

export function isNotificationSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTED_KEY) !== '1';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.removeItem(SOUND_MUTED_KEY);
    } else {
      localStorage.setItem(SOUND_MUTED_KEY, '1');
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<boolean>(SOUND_CHANGE_EVENT, { detail: enabled })
    );
  }
}

export function subscribeNotificationSoundSetting(
  listener: (enabled: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<boolean>).detail;
    listener(typeof detail === 'boolean' ? detail : isNotificationSoundEnabled());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === SOUND_MUTED_KEY) {
      listener(isNotificationSoundEnabled());
    }
  };
  window.addEventListener(SOUND_CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SOUND_CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Tracks which board's chat drawer is actively open right now so the global
 * notification listener avoids popping redundant toasts while the user is
 * already reading that exact chat in the foreground.
 */
export function setActiveOpenBoardChat(boardId: string | null): void {
  activeOpenChatBoardId = boardId;
}

export function getActiveOpenBoardChat(): string | null {
  return activeOpenChatBoardId;
}

function scheduleTone(
  ctx: AudioContext,
  master: GainNode,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine'
): void {
  const start = ctx.currentTime + startOffsetSec;
  const end = start + durationSec;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  // Smooth attack and exponential tail so there are zero clicks or harsh beeps
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(master);

  osc.start(start);
  osc.stop(end + 0.02);
}

/**
 * Plays a gentle synthesized Web Audio chime for incoming notifications or chat messages.
 * Automatically throttled to avoid overlapping chimes during bursts.
 */
export function playNotificationSound(
  kind: NotificationSoundKind = 'notification',
  options?: { force?: boolean }
): void {
  const force = Boolean(options?.force);
  if (!force && !isNotificationSoundEnabled()) return;

  const now = Date.now();
  if (!force && now - lastPlayedAt < MIN_SOUND_GAP_MS) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const renderSound = () => {
    lastPlayedAt = Date.now();
    try {
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.9, ctx.currentTime);
      master.connect(ctx.destination);

      if (kind === 'chat') {
        // Warm soft two-note chat bubble chime (G5 -> C6)
        scheduleTone(ctx, master, 783.99, 0.0, 0.14, 0.14, 'sine');
        scheduleTone(ctx, master, 1567.98, 0.0, 0.1, 0.03, 'triangle');
        scheduleTone(ctx, master, 1046.5, 0.075, 0.21, 0.16, 'sine');
        scheduleTone(ctx, master, 2093.0, 0.075, 0.14, 0.028, 'triangle');
      } else {
        // Clear gentle glass notification chime (A5 -> E6)
        scheduleTone(ctx, master, 880.0, 0.0, 0.18, 0.14, 'sine');
        scheduleTone(ctx, master, 1760.0, 0.0, 0.12, 0.028, 'sine');
        scheduleTone(ctx, master, 1318.51, 0.095, 0.28, 0.16, 'sine');
        scheduleTone(ctx, master, 2637.02, 0.095, 0.16, 0.024, 'sine');
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') renderSound();
      })
      .catch(() => {});
    return;
  }

  renderSound();
}
