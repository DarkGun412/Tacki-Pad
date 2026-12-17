import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../config/firebase';
import { UserProfile } from '../types';
import {
  AllowedClassmate,
  CLASSMATE_AUTH_DOMAIN,
  findClassmateByInternalEmail,
  getClassmateAuthCredentials,
  PRIMARY_OWNER_AUTH_EMAIL,
} from '../config/allowedClassmates';
import { findExternalMemberByInternalEmailAsync } from '../services/externalInviteService';
import {
  isGunSuperAdmin,
  recordUserTermsConsent,
  syncProfileAcrossContent,
  syncUserProfile,
  updateUserProfileData,
} from '../services/authService';
import {
  LEGAL_TERMS_VERSION,
  writeLocalTermsConsent,
} from '../config/legalTerms';
import {
  fetchSuspendedMembersAsync,
  isMemberSuspended,
  subscribeToSuspendedMembers,
} from '../services/memberSuspensionService';
import { changeUserPassword, ChangePasswordResult } from '../services/passwordService';
import { deleteUserAccount, DeleteAccountResult } from '../services/accountDeletionService';
import { acceptPendingInvitationsForUser } from '../services/collabService';
import { ensureWorkspaceInviteLink } from '../services/inviteLinkService';
import { queueWelcomeOnboarding } from '../services/welcomeOnboarding';
import { DEMO_USER, mockStore } from '../services/mockStore';

const CLASSMATE_META_KEY = 'tackipad_classmate_meta_v1';

interface SavedClassmateMeta {
  memberId: string;
  studentId: string;
  nickname: string;
  displayName?: string;
  isExternal?: boolean;
  updatedByOwnerAt?: number;
  role: 'owner' | 'member';
}

function readClassmateMeta(): SavedClassmateMeta | null {
  try {
    const raw = localStorage.getItem(CLASSMATE_META_KEY);
    return raw ? (JSON.parse(raw) as SavedClassmateMeta) : null;
  } catch {
    return null;
  }
}

function writeClassmateMeta(meta: SavedClassmateMeta | null) {
  try {
    if (meta) {
      localStorage.setItem(CLASSMATE_META_KEY, JSON.stringify(meta));
    } else {
      localStorage.removeItem(CLASSMATE_META_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isClassmateSession: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginAsDemo: (options?: { acceptedTerms?: boolean }) => void;
  loginAsClassmate: (
    member: AllowedClassmate,
    options?: { forceDisplayName?: boolean; acceptedTerms?: boolean }
  ) => Promise<void>;
  acceptTerms: () => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateProfileInfo: (updates: {
    displayName?: string;
    bio?: string;
    photoFile?: File;
    removePhoto?: boolean;
    coverFile?: File;
    removeCover?: boolean;
  }) => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<ChangePasswordResult>;
  deleteAccount: (currentPassword: string) => Promise<DeleteAccountResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    if (isFirebaseConfigured) {
      mockStore.saveDemoProfile(null);
      return null;
    }
    const saved = mockStore.getDemoProfile();
    if (saved?.uid.startsWith('demo-student-')) {
      mockStore.grantWorkspaceMember(saved);
    }
    return saved;
  });
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const pendingTermsAcceptRef = useRef<{ version: string; acceptedAt: number } | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const firebaseAuth = auth;
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const matchedMember = findClassmateByInternalEmail(user.email);
        const isExternalInternalEmail = Boolean(
          user.email &&
            user.email.toLowerCase().startsWith('ext_') &&
            user.email.toLowerCase().endsWith(`@${CLASSMATE_AUTH_DOMAIN}`)
        );
        const fallbackMeta =
          user.isAnonymous || isExternalInternalEmail ? readClassmateMeta() : null;

        let resolved: SavedClassmateMeta | null = matchedMember
          ? {
              memberId: matchedMember.id,
              studentId: matchedMember.studentId,
              nickname: matchedMember.nickname,
              role: matchedMember.role,
            }
          : null;

        if (!resolved && isExternalInternalEmail) {
          const extLookup = await findExternalMemberByInternalEmailAsync(user.email).catch(
            () => ({ status: 'not_found' as const })
          );
          if (extLookup.status === 'active') {
            resolved = {
              memberId: extLookup.member.id,
              studentId: extLookup.member.studentId,
              nickname: extLookup.member.nickname,
              displayName: extLookup.member.displayName || extLookup.member.nickname,
              isExternal: true,
              updatedByOwnerAt: extLookup.rawMember.updatedByOwnerAt,
              role: extLookup.member.role,
            };
          } else if (extLookup.status === 'revoked') {
            writeClassmateMeta(null);
            setProfile(null);
            setFirebaseUser(null);
            setLoading(false);
            await signOut(firebaseAuth).catch(() => {});
            return;
          } else {
            // Allow active signup/login session while finalizeExternalMemberRegistration finishes writing
            const matchesActiveMeta = Boolean(
              fallbackMeta?.memberId &&
                user.email &&
                user.email.toLowerCase().startsWith(fallbackMeta.memberId.toLowerCase())
            );
            const createdMs = user.metadata.creationTime
              ? Date.parse(user.metadata.creationTime)
              : 0;
            const isFreshSignup = createdMs > 0 && Math.abs(Date.now() - createdMs) < 120_000;
            if ((matchesActiveMeta || isFreshSignup) && fallbackMeta) {
              resolved = fallbackMeta;
            } else {
              writeClassmateMeta(null);
              setProfile(null);
              setFirebaseUser(null);
              setLoading(false);
              await signOut(firebaseAuth).catch(() => {});
              return;
            }
          }
        } else if (!resolved) {
          resolved = fallbackMeta;
        }

        // Enforce universal suspension (for core classmates, invited members, and other accounts)
        const isOwnerAccount =
          resolved?.memberId?.toLowerCase() === 'gun' ||
          (Boolean(PRIMARY_OWNER_AUTH_EMAIL) &&
            user.email?.toLowerCase() === PRIMARY_OWNER_AUTH_EMAIL);
        if (!isOwnerAccount) {
          const suspendedIds = await fetchSuspendedMembersAsync().catch(() => [] as string[]);
          if (
            isMemberSuspended(suspendedIds, {
              uid: user.uid,
              memberId: resolved?.memberId,
            })
          ) {
            writeClassmateMeta(null);
            setProfile(null);
            setFirebaseUser(null);
            setLoading(false);
            await signOut(firebaseAuth).catch(() => {});
            return;
          }
        }

        try {
          const pendingConsent = pendingTermsAcceptRef.current;
          const resolvedDisplay =
            resolved?.displayName || resolved?.nickname || 'ผู้ใช้งาน TackiPad';
          const overrides = resolved
            ? {
                displayName: resolvedDisplay,
                email: `@${resolved.nickname}`,
                bio: '',
                memberId: resolved.memberId,
                studentId: resolved.studentId,
                role: resolved.role,
                forceDisplayName: Boolean(resolved.updatedByOwnerAt),
                ...(pendingConsent
                  ? {
                      acceptedTermsVersion: pendingConsent.version,
                      acceptedTermsAt: pendingConsent.acceptedAt,
                    }
                  : {}),
              }
            : pendingConsent
            ? {
                acceptedTermsVersion: pendingConsent.version,
                acceptedTermsAt: pendingConsent.acceptedAt,
              }
            : undefined;
          const synced = await syncUserProfile(user, overrides);
          if (synced.acceptedTermsVersion) {
            writeLocalTermsConsent(
              synced.uid,
              synced.acceptedTermsVersion,
              synced.acceptedTermsAt || Date.now()
            );
          }
          setProfile(synced);
          mockStore.saveDemoProfile(null);
          void syncProfileAcrossContent(synced).catch(() => {});
          if (synced.role === 'owner') {
            void ensureWorkspaceInviteLink().catch(() => {});
          }
          await acceptPendingInvitationsForUser(synced).catch(() => {});
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          setProfile({
            uid: user.uid,
            email: resolved ? `@${resolved.nickname}` : user.email || '',
            displayName: resolved?.nickname || user.displayName || 'ผู้ใช้งาน TackiPad',
            photoURL: user.photoURL || '',
            bio: '',
            memberId: resolved?.memberId,
            studentId: resolved?.studentId,
            role: resolved?.role,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Real-time enforcement: if Gun suspends an active non-owner user, sign them out cleanly
  useEffect(() => {
    if (!profile || !isFirebaseConfigured || !auth) return;
    if (isGunSuperAdmin(profile, firebaseUser?.email)) return;
    const firebaseAuth = auth;
    return subscribeToSuspendedMembers((suspendedIds) => {
      if (
        isMemberSuspended(suspendedIds, {
          uid: profile.uid,
          memberId: profile.memberId,
        })
      ) {
        writeClassmateMeta(null);
        setProfile(null);
        setFirebaseUser(null);
        void signOut(firebaseAuth).catch(() => {});
      }
    });
  }, [profile, firebaseUser?.email]);

  const loginAsDemo = (options?: { acceptedTerms?: boolean }) => {
    if (isFirebaseConfigured) return;
    const now = Date.now();
    const baseDemo = mockStore.getDemoProfile() || DEMO_USER;
    const demo: UserProfile = options?.acceptedTerms
      ? {
          ...baseDemo,
          acceptedTermsVersion: LEGAL_TERMS_VERSION,
          acceptedTermsAt: now,
        }
      : baseDemo;
    if (options?.acceptedTerms) {
      writeLocalTermsConsent(demo.uid, LEGAL_TERMS_VERSION, now);
    }
    mockStore.saveDemoProfile(demo);
    setProfile(demo);
  };

  const loginAsClassmate = async (
    member: AllowedClassmate,
    options?: { forceDisplayName?: boolean; acceptedTerms?: boolean }
  ) => {
    const now = Date.now();
    if (options?.acceptedTerms) {
      pendingTermsAcceptRef.current = { version: LEGAL_TERMS_VERSION, acceptedAt: now };
    }
    const displayName = (member.displayName || member.nickname).trim();
    const isOwnerMember = member.role === 'owner';
    const isExternal = Boolean(member.isExternal || member.id.startsWith('ext_'));
    const uid = isOwnerMember ? DEMO_USER.uid : `demo-student-${member.id}`;
    const emailLabel = `@${member.nickname}`;
    const bioLabel = '';
    const classmateProfile: UserProfile = {
      uid,
      email: emailLabel,
      displayName,
      bio: bioLabel,
      photoURL: '',
      memberId: member.id,
      studentId: member.studentId,
      role: member.role,
      ...(options?.acceptedTerms
        ? { acceptedTermsVersion: LEGAL_TERMS_VERSION, acceptedTermsAt: now }
        : {}),
      createdAt: now,
      updatedAt: now,
    };

    if (isFirebaseConfigured && auth) {
      const creds = getClassmateAuthCredentials(member);

      // Persist metadata BEFORE auth transitions so onAuthStateChanged resolves immediately
      writeClassmateMeta({
        memberId: member.id,
        studentId: member.studentId,
        nickname: member.nickname,
        displayName,
        isExternal,
        role: member.role,
      });

      let activeUser: User;
      const currentEmail = auth.currentUser?.email?.toLowerCase();

      if (auth.currentUser && currentEmail === creds.email.toLowerCase()) {
        activeUser = auth.currentUser;
      } else {
        if (auth.currentUser) {
          await signOut(auth);
        }

        // Sign into this classmate's ONE permanent Firebase account (auto-creating on first login)
        // so avatar, bio, private boards, folders, and favorites persist across logout/login & across devices!
        try {
          const signedIn = await signInWithEmailAndPassword(auth, creds.email, creds.password);
          activeUser = signedIn.user;
        } catch (signInErr: unknown) {
          const code = (signInErr as { code?: string })?.code || '';
          if (
            code === 'auth/user-not-found' ||
            code === 'auth/invalid-credential' ||
            code === 'auth/invalid-login-credentials'
          ) {
            try {
              const created = await createUserWithEmailAndPassword(auth, creds.email, creds.password);
              activeUser = created.user;
              queueWelcomeOnboarding({
                memberId: member.id,
                nickname: member.nickname,
                displayName,
                isExternal,
              });
            } catch (createErr: unknown) {
              const createCode = (createErr as { code?: string })?.code || '';
              if (createCode === 'auth/email-already-in-use') {
                const retry = await signInWithEmailAndPassword(auth, creds.email, creds.password);
                activeUser = retry.user;
              } else if (createCode === 'auth/operation-not-allowed') {
                console.warn(
                  '[TackiPad] Email/Password Auth is disabled in Firebase Console; falling back to Anonymous Auth.'
                );
                activeUser = (await signInAnonymously(auth)).user;
              } else {
                throw createErr;
              }
            }
          } else if (code === 'auth/operation-not-allowed') {
            console.warn(
              '[TackiPad] Email/Password Auth is disabled in Firebase Console; falling back to Anonymous Auth.'
            );
            activeUser = (await signInAnonymously(auth)).user;
          } else {
            throw signInErr;
          }
        }
      }

      if (!activeUser.displayName || options?.forceDisplayName) {
        await updateProfile(activeUser, { displayName });
      }

      const synced = await syncUserProfile(activeUser, {
        displayName,
        email: emailLabel,
        bio: bioLabel,
        memberId: member.id,
        studentId: member.studentId,
        role: member.role,
        forceDisplayName: options?.forceDisplayName,
        ...(options?.acceptedTerms
          ? { acceptedTermsVersion: LEGAL_TERMS_VERSION, acceptedTermsAt: now }
          : {}),
      });
      pendingTermsAcceptRef.current = null;
      if (synced.acceptedTermsVersion) {
        writeLocalTermsConsent(
          synced.uid,
          synced.acceptedTermsVersion,
          synced.acceptedTermsAt || now
        );
      }
      setFirebaseUser(activeUser);
      setProfile(synced);
      void syncProfileAcrossContent(synced).catch(() => {});
      if (isOwnerMember) {
        await ensureWorkspaceInviteLink().catch(() => {});
      }
      return;
    }

    pendingTermsAcceptRef.current = null;
    if (options?.acceptedTerms) {
      writeLocalTermsConsent(classmateProfile.uid, LEGAL_TERMS_VERSION, now);
    }
    mockStore.grantWorkspaceMember(classmateProfile);
    mockStore.saveDemoProfile(classmateProfile);
    setProfile(classmateProfile);
  };

  const acceptTerms = async () => {
    if (!profile) return;
    const now = Date.now();
    const result = await recordUserTermsConsent(profile.uid, LEGAL_TERMS_VERSION, now);
    writeLocalTermsConsent(profile.uid, result.acceptedTermsVersion, result.acceptedTermsAt);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            acceptedTermsVersion: result.acceptedTermsVersion,
            acceptedTermsAt: result.acceptedTermsAt,
            updatedAt: result.acceptedTermsAt,
          }
        : prev
    );
  };

  const login = async (email: string, password: string) => {
    if (!auth) {
      // In demo mode without Firebase, allow any login as demo user
      loginAsDemo();
      return;
    }
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const register = async (name: string, email: string, password: string) => {
    if (!auth) {
      const customDemo: UserProfile = {
        ...DEMO_USER,
        displayName: name.trim() || 'ผู้ใช้งานทดสอบ',
        email: email.trim() || 'user@tackipad.app',
      };
      mockStore.saveDemoProfile(customDemo);
      setProfile(customDemo);
      return;
    }
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    const synced = await syncUserProfile(cred.user);
    setProfile(synced);
    await acceptPendingInvitationsForUser(synced);
  };

  const loginWithGoogle = async () => {
    if (!auth || !googleProvider) {
      // When Firebase isn't set up, cleanly fall back to Demo Mode with notification
      loginAsDemo();
      return;
    }
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    mockStore.saveDemoProfile(null);
    writeClassmateMeta(null);
    setProfile(null);
    setFirebaseUser(null);
    if (auth) {
      await signOut(auth);
    }
  };

  const resetPassword = async (email: string) => {
    if (!auth) {
      // Demo mock
      return;
    }
    await sendPasswordResetEmail(auth, email.trim());
  };

  const updateProfileInfo = async (updates: {
    displayName?: string;
    bio?: string;
    photoFile?: File;
    removePhoto?: boolean;
    coverFile?: File;
    removeCover?: boolean;
  }) => {
    if (profile?.uid.startsWith('demo-') || !firebaseUser) {
      const prev = profile || DEMO_USER;
      const updated = await updateUserProfileData(
        { uid: prev.uid, displayName: prev.displayName, photoURL: prev.photoURL || null } as User,
        updates
      );
      setProfile(updated);
      return;
    }
    const updated = await updateUserProfileData(firebaseUser, updates);
    setProfile(updated);
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<ChangePasswordResult> => {
    return changeUserPassword({
      profile,
      firebaseUser,
      currentPassword,
      newPassword,
      confirmPassword,
    });
  };

  const deleteAccount = async (currentPassword: string): Promise<DeleteAccountResult> => {
    const res = await deleteUserAccount({
      profile,
      firebaseUser,
      currentPassword,
    });
    if (res.ok) {
      mockStore.saveDemoProfile(null);
      writeClassmateMeta(null);
      setProfile(null);
      setFirebaseUser(null);
    }
    return res;
  };

  const isClassmateSession = Boolean(
    profile?.role === 'member' || profile?.uid.startsWith('demo-student-')
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        isClassmateSession,
        login,
        register,
        loginWithGoogle,
        loginAsDemo,
        loginAsClassmate,
        acceptTerms,
        logout,
        resetPassword,
        updateProfileInfo,
        changePassword,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
