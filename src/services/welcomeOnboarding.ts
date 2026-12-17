import { UserProfile } from '../types';
import { isExternalUserProfile } from '../config/allowedClassmates';

const PENDING_WELCOME_KEY = 'tackipad_pending_welcome_v1';
const SEEN_WELCOME_KEY = 'tackipad_welcome_seen_v1';
export const OPEN_WELCOME_EVENT = 'tackipad:open-welcome-onboarding';

export interface PendingWelcomePayload {
  memberId?: string;
  nickname?: string;
  displayName?: string;
  isExternal?: boolean;
  createdAt: number;
}

function getSeenSet(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_WELCOME_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function getWelcomeUserKey(profile: Pick<UserProfile, 'uid' | 'memberId'>): string {
  return (profile.memberId || profile.uid).toLowerCase();
}

export function hasSeenWelcomeOnboarding(userKey: string): boolean {
  if (!userKey) return false;
  return getSeenSet().has(userKey.toLowerCase());
}

export function markWelcomeOnboardingSeen(profile?: Pick<UserProfile, 'uid' | 'memberId'> | null): void {
  try {
    if (profile) {
      const seen = getSeenSet();
      seen.add(getWelcomeUserKey(profile));
      if (profile.uid) seen.add(profile.uid.toLowerCase());
      localStorage.setItem(SEEN_WELCOME_KEY, JSON.stringify(Array.from(seen)));
    }
    localStorage.removeItem(PENDING_WELCOME_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function queueWelcomeOnboarding(payload: {
  memberId?: string;
  nickname?: string;
  displayName?: string;
  isExternal?: boolean;
}): void {
  try {
    const data: PendingWelcomePayload = {
      ...payload,
      createdAt: Date.now(),
    };
    localStorage.setItem(PENDING_WELCOME_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function readPendingWelcomeOnboarding(
  profile: UserProfile | null
): PendingWelcomePayload | null {
  if (!profile) return null;
  try {
    const raw = localStorage.getItem(PENDING_WELCOME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingWelcomePayload;
    // Expire stale pending flag after 10 minutes
    if (!parsed || Date.now() - (parsed.createdAt || 0) > 10 * 60 * 1000) {
      localStorage.removeItem(PENDING_WELCOME_KEY);
      return null;
    }
    // If a memberId was recorded, make sure it matches current profile (or profile hasn't mismatched)
    if (
      parsed.memberId &&
      profile.memberId &&
      parsed.memberId.toLowerCase() !== profile.memberId.toLowerCase()
    ) {
      return null;
    }
    return {
      ...parsed,
      isExternal: parsed.isExternal ?? isExternalUserProfile(profile),
    };
  } catch {
    return null;
  }
}

export function openWelcomeOnboardingPreview(profile?: UserProfile | null): void {
  const detail: PendingWelcomePayload = {
    memberId: profile?.memberId,
    displayName: profile?.displayName,
    isExternal: profile ? isExternalUserProfile(profile) : false,
    createdAt: Date.now(),
  };
  window.dispatchEvent(new CustomEvent(OPEN_WELCOME_EVENT, { detail }));
}
