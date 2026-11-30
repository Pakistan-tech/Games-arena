import {
  FacebookAuthProvider,
  GoogleAuthProvider,
  User,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch,
  QueryDocumentSnapshot,
  DocumentData
} from 'firebase/firestore';
import { BombCharge, MatchRecord, MilestoneStageId, StageRecord } from '../types/game';
import {
  AdaptivePerformanceProfile,
  AuthProviderType,
  LeaderboardTab,
  MilestoneClaimRecord,
  PausedRunState,
  PlayerAnalyticsState,
  PlayerPrivate,
  PlayerPublic,
  PlayerSessionProfile,
  StageRunSubmissionInput
} from '../types/player';
import {
  MILESTONE_REWARD_CATALOG,
  createInitialAdaptiveProfile,
  createInitialAnalyticsState
} from './strategyEngine';
import { DEFAULT_AVATAR_URL } from './avatarAssets';
import { MAX_STAGE_ID } from './puzzleEngine';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import {
  computeLevelAndRank,
  createInitialSessionObjects,
  evaluateUnlockedAchievements,
  generateUniqueGuestName,
  getCurrentMonthBucket,
  getCurrentWeekBucket,
  sortLeaderboardEntries,
  validateBio,
  validatePlayerName,
  verifyRunLocally
} from './playerDomain';

const LOCAL_SESSION_KEY = 'sp_player_session_v1';
const LOCAL_PAUSED_RUN_KEY = 'sp_paused_run_v1';
const PROCESSED_SUBMISSIONS_KEY = 'sp_processed_submissions_v1';

async function getAuthBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Token retrieval failed; backend middleware enforces 401
    }
  }
  return headers;
}

export async function fetchServerSessionRole(): Promise<{
  isAdmin: boolean;
  highestVerifiedStage: number;
  totalVerifiedScore: number;
}> {
  if (!auth.currentUser) {
    return { isAdmin: false, highestVerifiedStage: 0, totalVerifiedScore: 0 };
  }
  try {
    const headers = await getAuthBearerHeaders();
    if (!headers.Authorization) {
      return { isAdmin: false, highestVerifiedStage: 0, totalVerifiedScore: 0 };
    }
    const resp = await fetch('/api/auth/session-role', {
      method: 'GET',
      headers
    });
    if (!resp.ok) {
      return { isAdmin: false, highestVerifiedStage: 0, totalVerifiedScore: 0 };
    }
    const data = (await resp.json()) as {
      isAdmin?: boolean;
      highestVerifiedStage?: number;
      totalVerifiedScore?: number;
    };
    return {
      isAdmin: Boolean(data.isAdmin),
      highestVerifiedStage: Number(data.highestVerifiedStage ?? 0),
      totalVerifiedScore: Number(data.totalVerifiedScore ?? 0)
    };
  } catch {
    return { isAdmin: false, highestVerifiedStage: 0, totalVerifiedScore: 0 };
  }
}

export async function startVerifiedStageRun(params: {
  mode: string;
  stageId: number;
  expectedArrows: number;
  isAdminPreview?: boolean;
}): Promise<{ ok: boolean; runToken?: string; isAdminRun?: boolean; rejectedReason?: string }> {
  if (!auth.currentUser) {
    return { ok: false, rejectedReason: 'Offline local guest session.' };
  }
  try {
    const headers = await getAuthBearerHeaders();
    if (!headers.Authorization) {
      return { ok: false, rejectedReason: 'Authentication required.' };
    }
    const resp = await fetch('/api/runs/start', {
      method: 'POST',
      headers,
      body: JSON.stringify(params)
    });
    const body = (await resp.json()) as {
      ok?: boolean;
      runToken?: string;
      isAdminRun?: boolean;
      rejectedReason?: string;
    };
    if (!resp.ok || !body.ok || !body.runToken) {
      return { ok: false, rejectedReason: body.rejectedReason || 'Could not start verified run.' };
    }
    return { ok: true, runToken: body.runToken, isAdminRun: Boolean(body.isAdminRun) };
  } catch {
    return { ok: false, rejectedReason: 'Verification server unreachable.' };
  }
}

function tsToMs(value: unknown, fallback: number = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && 'seconds' in value) {
    return Number((value as { seconds: number }).seconds) * 1000;
  }
  return fallback;
}

function docToPlayerPublic(data: DocumentData): PlayerPublic {
  const now = Date.now();
  return {
    uid: String(data.uid || ''),
    displayName: String(data.displayName || 'Player'),
    displayNameLower: String(data.displayNameLower || 'player'),
    avatarUrl: String(data.avatarUrl || DEFAULT_AVATAR_URL),
    bio: String(data.bio ?? ''),
    authProvider: (data.authProvider as AuthProviderType) || 'guest',
    level: Number(data.level ?? 1),
    rankTitle: String(data.rankTitle || 'Hatchling'),
    totalScore: Number(data.totalScore ?? 0),
    weeklyScore: Number(data.weeklyScore ?? 0),
    monthlyScore: Number(data.monthlyScore ?? 0),
    weekBucket: String(data.weekBucket || getCurrentWeekBucket()),
    monthBucket: String(data.monthBucket || getCurrentMonthBucket()),
    highestStageCompleted: Number(data.highestStageCompleted ?? 0),
    totalSnakesCleared: Number(data.totalSnakesCleared ?? 0),
    highestCombo: Number(data.highestCombo ?? 0),
    totalBombsCollected: Number(data.totalBombsCollected ?? 0),
    totalBombsUsed: Number(data.totalBombsUsed ?? 0),
    gamesPlayed: Number(data.gamesPlayed ?? 0),
    gamesWon: Number(data.gamesWon ?? 0),
    bestCompletionTimeSec: Number(data.bestCompletionTimeSec ?? 0),
    achievementsCount: Number(data.achievementsCount ?? 0),
    friendCode: String(data.friendCode || 'SP-000000'),
    lastSubmissionId: data.lastSubmissionId ? String(data.lastSubmissionId) : undefined,
    scoreAchievedAtMs: tsToMs(data.scoreAchievedAt, now),
    createdAtMs: tsToMs(data.createdAt, now),
    updatedAtMs: tsToMs(data.updatedAt, now)
  };
}

function docToPlayerPrivate(data: DocumentData, uid: string): PlayerPrivate {
  const now = Date.now();
  return {
    uid,
    email: String(data.email || ''),
    authProvider: (data.authProvider as AuthProviderType) || 'guest',
    currentStageId: Math.max(1, Number(data.currentStageId ?? 1)),
    coins: Math.max(0, Number(data.coins ?? 0)),
    savedBombs: Array.isArray(data.savedBombs) ? (data.savedBombs as BombCharge[]) : [],
    stageProgress: (data.stageProgress as Record<number, StageRecord>) || {
      1: { stageId: 1, completed: false, stars: 0, bestScore: 0, bestTimeSec: 0 }
    },
    achievements: Array.isArray(data.achievements) ? (data.achievements as string[]) : [],
    friendUids: Array.isArray(data.friendUids) ? (data.friendUids as string[]) : [],
    recentMatches: Array.isArray(data.recentMatches) ? (data.recentMatches as MatchRecord[]) : [],
    totalPlayTimeSec: Number(data.totalPlayTimeSec ?? 0),
    totalCleanTaps: Number(data.totalCleanTaps ?? 0),
    totalMistakes: Number(data.totalMistakes ?? 0),
    highestSingleScore: Number(data.highestSingleScore ?? 0),
    claimedMilestones:
      (data.claimedMilestones as Record<number, MilestoneClaimRecord> | undefined) || {},
    adaptiveProfile:
      (data.adaptiveProfile as AdaptivePerformanceProfile | undefined) ||
      createInitialAdaptiveProfile(now),
    analytics:
      (data.analytics as PlayerAnalyticsState | undefined) || createInitialAnalyticsState(now),
    updatedAtMs: tsToMs(data.updatedAt, now)
  };
}

export function loadLocalPlayerSession(): PlayerSessionProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PlayerSessionProfile;
  } catch {
    return null;
  }
}

export function saveLocalPlayerSession(session: PlayerSessionProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    } else {
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore quota issues
  }
}

export function savePausedRunState(state: PausedRunState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!state) {
      localStorage.removeItem(LOCAL_PAUSED_RUN_KEY);
    } else {
      localStorage.setItem(LOCAL_PAUSED_RUN_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore
  }
}

export function loadPausedRunState(): PausedRunState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_PAUSED_RUN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PausedRunState;
  } catch {
    return null;
  }
}

function getProcessedSubmissionIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(PROCESSED_SUBMISSIONS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function markSubmissionProcessed(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = Array.from(getProcessedSubmissionIds());
    existing.push(id);
    localStorage.setItem(PROCESSED_SUBMISSIONS_KEY, JSON.stringify(existing.slice(-80)));
  } catch {
    // ignore
  }
}

async function claimUniqueDisplayName(uid: string, preferredRaw: string): Promise<string> {
  const check = validatePlayerName(preferredRaw);
  const candidates = [
    check.valid ? check.normalized : generateUniqueGuestName(),
    generateUniqueGuestName(),
    generateUniqueGuestName()
  ];

  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    try {
      const claimRef = doc(db, 'usernames', lower);
      const snap = await getDoc(claimRef);
      if (!snap.exists()) {
        await setDoc(claimRef, {
          uid,
          displayName: candidate,
          updatedAt: serverTimestamp()
        });
        return candidate;
      }
      if (snap.data().uid === uid) {
        return candidate;
      }
    } catch {
      // Offline or restricted — fall through cleanly to deterministic unique suffix
    }
  }

  return `${candidates[0].slice(0, 14)}${uid.slice(-4)}`.slice(0, 20);
}

async function ensureCloudProfileForUser(
  user: User,
  provider: AuthProviderType,
  preferredName?: string,
  guestToMerge?: PlayerSessionProfile | null
): Promise<PlayerSessionProfile> {
  const playerRef = doc(db, 'players', user.uid);
  const privRef = doc(db, 'playerPrivate', user.uid);

  const [pubSnap, privSnap] = await Promise.all([getDoc(playerRef), getDoc(privRef)]);

  if (pubSnap.exists() && privSnap.exists()) {
    const existingSession: PlayerSessionProfile = {
      publicProfile: docToPlayerPublic(pubSnap.data()),
      privateData: docToPlayerPrivate(privSnap.data(), user.uid),
      isCloudBacked: true,
      isGuestLocalFallback: false
    };

    // Update authProvider / email if guest linked or upgraded in-place via linkWithPopup (same UID)
    if (existingSession.publicProfile.authProvider !== provider && provider !== 'guest') {
      await Promise.all([
        setDoc(
          playerRef,
          {
            authProvider: provider,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        ),
        setDoc(
          privRef,
          {
            authProvider: provider,
            email: user.email || existingSession.privateData.email,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        )
      ]);
      existingSession.publicProfile.authProvider = provider;
      existingSession.privateData.authProvider = provider;
    }

    saveLocalPlayerSession(existingSession);
    return existingSession;
  }

  // Create brand-new profile (cloud rules require starting at verified zeroed economy & stage 1)
  const initialRawName =
    preferredName || user.displayName?.replace(/[^a-zA-Z0-9_ .-]/g, '') || generateUniqueGuestName();
  const displayName = await claimUniqueDisplayName(user.uid, initialRawName);
  const initialAvatar =
    user.photoURL && user.photoURL.length <= 65000 ? user.photoURL : DEFAULT_AVATAR_URL;

  const base = createInitialSessionObjects({
    uid: user.uid,
    displayName,
    avatarUrl: initialAvatar,
    authProvider: provider,
    email: user.email || '',
    isCloudBacked: true,
    isGuestLocalFallback: false
  });

  const batch = writeBatch(db);
  batch.set(playerRef, {
    uid: user.uid,
    displayName: base.publicProfile.displayName,
    displayNameLower: base.publicProfile.displayNameLower,
    avatarUrl: base.publicProfile.avatarUrl,
    bio: base.publicProfile.bio,
    authProvider: provider,
    level: 1,
    rankTitle: 'Hatchling',
    totalScore: 0,
    weeklyScore: 0,
    monthlyScore: 0,
    weekBucket: base.publicProfile.weekBucket,
    monthBucket: base.publicProfile.monthBucket,
    highestStageCompleted: 0,
    totalSnakesCleared: 0,
    highestCombo: 0,
    totalBombsCollected: 0,
    totalBombsUsed: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    bestCompletionTimeSec: 0,
    achievementsCount: 0,
    friendCode: base.publicProfile.friendCode,
    scoreAchievedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  batch.set(privRef, {
    uid: user.uid,
    email: base.privateData.email,
    authProvider: provider,
    currentStageId: base.privateData.currentStageId,
    coins: base.privateData.coins,
    savedBombs: base.privateData.savedBombs,
    stageProgress: base.privateData.stageProgress,
    achievements: base.privateData.achievements,
    friendUids: base.privateData.friendUids,
    recentMatches: base.privateData.recentMatches,
    totalPlayTimeSec: base.privateData.totalPlayTimeSec,
    totalCleanTaps: base.privateData.totalCleanTaps,
    totalMistakes: base.privateData.totalMistakes,
    highestSingleScore: base.privateData.highestSingleScore,
    updatedAt: serverTimestamp()
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `players/${user.uid}`);
  }

  saveLocalPlayerSession(base);
  return base;
}

export async function signInWithGoogleProvider(
  currentGuest?: PlayerSessionProfile | null
): Promise<PlayerSessionProfile> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  // Upgrade anonymous Firebase user in place if possible to preserve exact UID
  if (auth.currentUser && auth.currentUser.isAnonymous) {
    try {
      const cred = await linkWithPopup(auth.currentUser, provider);
      return await ensureCloudProfileForUser(cred.user, 'google', undefined, currentGuest);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        const res = await signInWithPopup(auth, provider);
        return await ensureCloudProfileForUser(res.user, 'google', undefined, currentGuest);
      }
      throw err;
    }
  }

  const res = await signInWithPopup(auth, provider);
  return await ensureCloudProfileForUser(
    res.user,
    'google',
    undefined,
    currentGuest?.isGuestLocalFallback ? currentGuest : null
  );
}

export async function signInWithFacebookProvider(
  currentGuest?: PlayerSessionProfile | null
): Promise<PlayerSessionProfile> {
  const provider = new FacebookAuthProvider();
  provider.addScope('public_profile');

  try {
    if (auth.currentUser && auth.currentUser.isAnonymous) {
      try {
        const cred = await linkWithPopup(auth.currentUser, provider);
        return await ensureCloudProfileForUser(cred.user, 'facebook', undefined, currentGuest);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
          const res = await signInWithPopup(auth, provider);
          return await ensureCloudProfileForUser(res.user, 'facebook', undefined, currentGuest);
        }
        throw err;
      }
    }

    const res = await signInWithPopup(auth, provider);
    return await ensureCloudProfileForUser(
      res.user,
      'facebook',
      undefined,
      currentGuest?.isGuestLocalFallback ? currentGuest : null
    );
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Facebook Login needs your Facebook App ID & Secret enabled in Firebase Authentication Console.'
      );
    }
    throw err;
  }
}

export async function signInAsGuestPlayer(preferredName?: string): Promise<PlayerSessionProfile> {
  const check = preferredName ? validatePlayerName(preferredName) : null;
  if (preferredName && check && !check.valid) {
    throw new Error(check.error || 'Invalid guest player name.');
  }
  const chosenName = check?.valid ? check.normalized : generateUniqueGuestName();

  try {
    const cred = await signInAnonymously(auth);
    return await ensureCloudProfileForUser(cred.user, 'guest', chosenName, null);
  } catch {
    // Graceful local persistent guest fallback if offline or Firebase Anonymous Auth is disabled in project
    const localUid = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const session = createInitialSessionObjects({
      uid: localUid,
      displayName: chosenName,
      avatarUrl: DEFAULT_AVATAR_URL,
      authProvider: 'guest',
      isCloudBacked: false,
      isGuestLocalFallback: true
    });
    saveLocalPlayerSession(session);
    return session;
  }
}

export async function signOutPlayer(): Promise<void> {
  saveLocalPlayerSession(null);
  savePausedRunState(null);
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export function subscribeAuthSession(
  onSession: (session: PlayerSessionProfile | null) => void
): () => void {
  const unsub = onAuthStateChanged(auth, async (user) => {
    if (!user) {
      const localFallback = loadLocalPlayerSession();
      if (localFallback && localFallback.isGuestLocalFallback) {
        onSession(localFallback);
      } else {
        onSession(null);
      }
      return;
    }

    const providerId = user.providerData[0]?.providerId || '';
    const provider: AuthProviderType = providerId.includes('facebook')
      ? 'facebook'
      : providerId.includes('google')
      ? 'google'
      : 'guest';

    try {
      const profile = await ensureCloudProfileForUser(user, provider);
      onSession(profile);
    } catch {
      const localCached = loadLocalPlayerSession();
      if (localCached && localCached.publicProfile.uid === user.uid) {
        onSession(localCached);
      } else {
        onSession(
          createInitialSessionObjects({
            uid: user.uid,
            displayName: user.displayName?.slice(0, 20) || generateUniqueGuestName(),
            avatarUrl: user.photoURL || DEFAULT_AVATAR_URL,
            authProvider: provider,
            email: user.email || '',
            isCloudBacked: false,
            isGuestLocalFallback: provider === 'guest'
          })
        );
      }
    }
  });
  return unsub;
}

export async function updatePlayerProfileDetails(
  session: PlayerSessionProfile,
  updates: {
    displayName: string;
    avatarUrl: string;
    bio: string;
  }
): Promise<PlayerSessionProfile> {
  const nameCheck = validatePlayerName(updates.displayName);
  if (!nameCheck.valid) {
    throw new Error(nameCheck.error || 'Invalid player name.');
  }
  const bioCheck = validateBio(updates.bio);
  if (!bioCheck.valid) {
    throw new Error(bioCheck.error || 'Invalid bio.');
  }
  if (updates.avatarUrl.length > 65000) {
    throw new Error('Selected avatar image is too large. Please pick a smaller image.');
  }

  const newName = nameCheck.normalized;
  const newLower = newName.toLowerCase();
  const oldLower = session.publicProfile.displayNameLower;

  if (session.isCloudBacked && auth.currentUser && auth.currentUser.uid === session.publicProfile.uid) {
    const uid = session.publicProfile.uid;
    const playerRef = doc(db, 'players', uid);
    const newClaimRef = doc(db, 'usernames', newLower);

    if (newLower !== oldLower) {
      const snap = await getDoc(newClaimRef);
      if (snap.exists() && snap.data().uid !== uid) {
        throw new Error(`The name "${newName}" is already taken by another player.`);
      }
      const batch = writeBatch(db);
      if (oldLower) {
        batch.delete(doc(db, 'usernames', oldLower));
      }
      batch.set(newClaimRef, {
        uid,
        displayName: newName,
        updatedAt: serverTimestamp()
      });
      batch.update(playerRef, {
        displayName: newName,
        displayNameLower: newLower,
        avatarUrl: updates.avatarUrl,
        bio: bioCheck.normalized,
        updatedAt: serverTimestamp()
      });
      await batch.commit();
    } else {
      const batch = writeBatch(db);
      batch.update(playerRef, {
        displayName: newName,
        displayNameLower: newLower,
        avatarUrl: updates.avatarUrl,
        bio: bioCheck.normalized,
        updatedAt: serverTimestamp()
      });
      await batch.commit();
    }
  }

  const nextSession: PlayerSessionProfile = {
    ...session,
    publicProfile: {
      ...session.publicProfile,
      displayName: newName,
      displayNameLower: newLower,
      avatarUrl: updates.avatarUrl,
      bio: bioCheck.normalized,
      updatedAtMs: Date.now()
    }
  };
  saveLocalPlayerSession(nextSession);
  return nextSession;
}

export async function syncPrivateGameInventory(
  session: PlayerSessionProfile,
  privateUpdates: {
    coins: number;
    savedBombs: BombCharge[];
    currentStageId: number;
  }
): Promise<PlayerSessionProfile> {
  const cleanedBombs = privateUpdates.savedBombs.filter((b) => b.state !== 'EFFECT_COMPLETED').slice(0, 200);
  const safeCloudStageId = Math.max(
    1,
    Math.min(
      MAX_STAGE_ID,
      session.publicProfile.highestStageCompleted + 1,
      privateUpdates.currentStageId
    )
  );
  const nextSession: PlayerSessionProfile = {
    ...session,
    privateData: {
      ...session.privateData,
      coins: Math.max(0, Math.floor(privateUpdates.coins)),
      savedBombs: cleanedBombs,
      currentStageId: Math.max(1, Math.min(MAX_STAGE_ID, privateUpdates.currentStageId)),
      updatedAtMs: Date.now()
    }
  };
  saveLocalPlayerSession(nextSession);

  if (session.isCloudBacked && auth.currentUser && auth.currentUser.uid === session.publicProfile.uid) {
    try {
      // Only sync savedBombs consumption & safe stage pointer; coins can ONLY update via verified run/milestone batches
      await setDoc(
        doc(db, 'playerPrivate', session.publicProfile.uid),
        {
          savedBombs: cleanedBombs.slice(0, session.privateData.savedBombs.length),
          currentStageId: safeCloudStageId,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    } catch {
      // Offline resilient: will re-sync on next verified run/update
    }
  }

  return nextSession;
}

/**
 * Submit a completed/ended stage run with server-verified Firebase ID token, run token & HMAC digest,
 * failing closed on any server rejection, and persisting atomically to Cloud Firestore.
 */
export async function submitVerifiedStageRun(
  session: PlayerSessionProfile,
  input: StageRunSubmissionInput,
  latestInventory: BombCharge[],
  latestCoins: number
): Promise<{
  session: PlayerSessionProfile;
  verified: boolean;
  reviewOnly?: boolean;
  newlyUnlockedAchievements: string[];
  rejectedReason?: string;
}> {
  const uid = session.publicProfile.uid;
  const localVerdict = verifyRunLocally(input, uid);
  if (!localVerdict.verified) {
    return {
      session,
      verified: false,
      newlyUnlockedAchievements: [],
      rejectedReason: localVerdict.rejectedReason
    };
  }

  if (getProcessedSubmissionIds().has(localVerdict.submissionId)) {
    return {
      session,
      verified: false,
      newlyUnlockedAchievements: [],
      rejectedReason: 'Duplicate submission.'
    };
  }

  let serverDigest = '';
  let awardedDelta = 0;

  if (session.isCloudBacked || auth.currentUser) {
    if (!auth.currentUser || auth.currentUser.uid !== uid) {
      return {
        session,
        verified: false,
        newlyUnlockedAchievements: [],
        rejectedReason: 'Authentication session mismatch.'
      };
    }
    if (!input.runToken) {
      return {
        session,
        verified: false,
        newlyUnlockedAchievements: [],
        rejectedReason: 'Missing stage run verification token.'
      };
    }

    try {
      const headers = await getAuthBearerHeaders();
      const resp = await fetch('/api/submissions/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          uid,
          submissionId: localVerdict.submissionId,
          ...input
        })
      });
      const body = (await resp.json()) as {
        verified?: boolean;
        awardedDelta?: number;
        verificationDigest?: string;
        reviewOnly?: boolean;
        rejectedReason?: string;
      };
      if (!resp.ok || !body.verified || !body.verificationDigest) {
        return {
          session,
          verified: false,
          newlyUnlockedAchievements: [],
          rejectedReason: body.rejectedReason || 'Stage verification rejected by server.'
        };
      }
      if (body.reviewOnly) {
        markSubmissionProcessed(localVerdict.submissionId);
        return {
          session,
          verified: false,
          reviewOnly: true,
          newlyUnlockedAchievements: []
        };
      }
      serverDigest = body.verificationDigest;
      awardedDelta = typeof body.awardedDelta === 'number' ? body.awardedDelta : 0;
    } catch {
      return {
        session,
        verified: false,
        newlyUnlockedAchievements: [],
        rejectedReason: 'Unable to reach stage verification server.'
      };
    }
  } else {
    // Pure local guest offline fallback (no Firebase user, no cloud write, capped at Stage 50)
    if (input.mode === 'stage' && input.stageId > 50) {
      return {
        session,
        verified: false,
        newlyUnlockedAchievements: [],
        rejectedReason: 'Guest mode is capped at Stage 50. Link Google or Facebook to continue!'
      };
    }
    serverDigest = localVerdict.verificationDigest;
    awardedDelta = localVerdict.awardedDelta;
  }

  markSubmissionProcessed(localVerdict.submissionId);

  const pub = session.publicProfile;
  const priv = session.privateData;
  const nowMs = Date.now();
  const weekBucket = getCurrentWeekBucket();
  const monthBucket = getCurrentMonthBucket();

  const nextTotalScore = pub.totalScore + awardedDelta;
  const nextWeeklyScore =
    (pub.weekBucket === weekBucket ? pub.weeklyScore : 0) + awardedDelta;
  const nextMonthlyScore =
    (pub.monthBucket === monthBucket ? pub.monthlyScore : 0) + awardedDelta;

  const nextHighestStage =
    input.won && input.mode === 'stage'
      ? Math.max(pub.highestStageCompleted, input.stageId)
      : pub.highestStageCompleted;

  const nextSnakesCleared = pub.totalSnakesCleared + input.arrowsCleared;
  const nextHighestCombo = Math.max(pub.highestCombo, input.maxCombo);
  const nextBombsCollected = pub.totalBombsCollected + Math.max(0, input.bombsCollectedDelta);
  const nextBombsUsed = pub.totalBombsUsed + Math.max(0, input.bombsUsedDelta);
  const nextGamesPlayed = pub.gamesPlayed + 1;
  const nextGamesWon = pub.gamesWon + (input.won ? 1 : 0);
  const nextBestTime = input.won
    ? pub.bestCompletionTimeSec === 0
      ? input.timeSec
      : Math.min(pub.bestCompletionTimeSec, input.timeSec)
    : pub.bestCompletionTimeSec;

  const updatedAchievements = evaluateUnlockedAchievements({
    existing: priv.achievements,
    highestStageCompleted: nextHighestStage,
    highestCombo: nextHighestCombo,
    totalBombsCollected: nextBombsCollected,
    totalBombsUsed: nextBombsUsed,
    won: input.won,
    stars: input.stars,
    mistakes: input.mistakes
  });

  const newlyUnlockedAchievements = updatedAchievements.filter(
    (a) => !priv.achievements.includes(a)
  );

  const { level, rankTitle } = computeLevelAndRank(nextTotalScore, nextHighestStage);

  const nextStageProgress: Record<number, StageRecord> = { ...priv.stageProgress };
  if (input.won && input.mode === 'stage' && input.stageId >= 1) {
    const prevRec = nextStageProgress[input.stageId] || {
      stageId: input.stageId,
      completed: false,
      stars: 0,
      bestScore: 0,
      bestTimeSec: 0
    };
    nextStageProgress[input.stageId] = {
      stageId: input.stageId,
      completed: true,
      stars: Math.max(prevRec.stars, input.stars),
      bestScore: Math.max(prevRec.bestScore, input.score),
      bestTimeSec:
        prevRec.bestTimeSec === 0
          ? input.timeSec
          : Math.min(prevRec.bestTimeSec, input.timeSec)
    };
    const unlockNext = Math.min(MAX_STAGE_ID, input.stageId + 1);
    if (!nextStageProgress[unlockNext]) {
      nextStageProgress[unlockNext] = {
        stageId: unlockNext,
        completed: false,
        stars: 0,
        bestScore: 0,
        bestTimeSec: 0
      };
    }
  }

  const nextMatch: MatchRecord = {
    id: localVerdict.submissionId,
    timestamp: nowMs,
    mode: input.mode,
    stageName: input.stageName,
    won: input.won,
    score: input.score,
    stars: input.stars,
    timeSec: input.timeSec,
    mistakes: input.mistakes,
    arrowsCleared: input.arrowsCleared,
    totalArrows: input.totalArrows,
    maxCombo: input.maxCombo
  };
  const nextMatches = [nextMatch, ...priv.recentMatches].slice(0, 50);
  const cleanedBombs = latestInventory
    .filter((b) => b.state !== 'EFFECT_COMPLETED')
    .slice(0, Math.min(200, priv.savedBombs.length + 4));
  const boundedCoins = Math.max(priv.coins, Math.min(priv.coins + 350, Math.floor(latestCoins)));

  if (session.isCloudBacked && auth.currentUser && auth.currentUser.uid === uid) {
    const batch = writeBatch(db);
    const submissionRef = doc(db, 'stageSubmissions', localVerdict.submissionId);
    const playerRef = doc(db, 'players', uid);
    const privRef = doc(db, 'playerPrivate', uid);

    batch.set(submissionRef, {
      uid,
      mode: input.mode,
      stageId: input.stageId,
      stageName: input.stageName.slice(0, 80),
      won: input.won,
      score: input.score,
      awardedDelta,
      stars: input.stars,
      timeSec: input.timeSec,
      mistakes: input.mistakes,
      arrowsCleared: input.arrowsCleared,
      totalArrows: input.totalArrows,
      maxCombo: input.maxCombo,
      bombsCollectedDelta: Math.max(0, input.bombsCollectedDelta),
      bombsUsedDelta: Math.max(0, input.bombsUsedDelta),
      verificationDigest: serverDigest,
      createdAt: serverTimestamp()
    });

    batch.update(playerRef, {
      level,
      rankTitle,
      totalScore: nextTotalScore,
      weeklyScore: nextWeeklyScore,
      monthlyScore: nextMonthlyScore,
      weekBucket,
      monthBucket,
      highestStageCompleted: nextHighestStage,
      totalSnakesCleared: nextSnakesCleared,
      highestCombo: nextHighestCombo,
      totalBombsCollected: nextBombsCollected,
      totalBombsUsed: nextBombsUsed,
      gamesPlayed: nextGamesPlayed,
      gamesWon: nextGamesWon,
      bestCompletionTimeSec: nextBestTime,
      achievementsCount: updatedAchievements.length,
      lastSubmissionId: localVerdict.submissionId,
      scoreAchievedAt: awardedDelta > 0 ? serverTimestamp() : Timestamp.fromMillis(pub.scoreAchievedAtMs),
      updatedAt: serverTimestamp()
    });

    batch.update(privRef, {
      currentStageId: Math.min(MAX_STAGE_ID, Math.max(priv.currentStageId, nextHighestStage + 1)),
      coins: boundedCoins,
      savedBombs: cleanedBombs,
      stageProgress: nextStageProgress,
      achievements: updatedAchievements,
      recentMatches: nextMatches,
      totalPlayTimeSec: priv.totalPlayTimeSec + input.timeSec,
      totalCleanTaps: priv.totalCleanTaps + input.arrowsCleared,
      totalMistakes: priv.totalMistakes + input.mistakes,
      highestSingleScore: Math.max(priv.highestSingleScore, input.won ? input.score : 0),
      updatedAt: serverTimestamp()
    });

    try {
      await batch.commit();
    } catch (err) {
      console.warn('Cloud leaderboard batch sync skipped/queued:', err);
    }
  }

  const nextSession: PlayerSessionProfile = {
    ...session,
    publicProfile: {
      ...pub,
      level,
      rankTitle,
      totalScore: nextTotalScore,
      weeklyScore: nextWeeklyScore,
      monthlyScore: nextMonthlyScore,
      weekBucket,
      monthBucket,
      highestStageCompleted: nextHighestStage,
      totalSnakesCleared: nextSnakesCleared,
      highestCombo: nextHighestCombo,
      totalBombsCollected: nextBombsCollected,
      totalBombsUsed: nextBombsUsed,
      gamesPlayed: nextGamesPlayed,
      gamesWon: nextGamesWon,
      bestCompletionTimeSec: nextBestTime,
      achievementsCount: updatedAchievements.length,
      lastSubmissionId: localVerdict.submissionId,
      scoreAchievedAtMs: awardedDelta > 0 ? nowMs : pub.scoreAchievedAtMs,
      updatedAtMs: nowMs
    },
    privateData: {
      ...priv,
      currentStageId: Math.min(MAX_STAGE_ID, Math.max(priv.currentStageId, nextHighestStage + 1)),
      coins: boundedCoins,
      savedBombs: cleanedBombs,
      stageProgress: nextStageProgress,
      achievements: updatedAchievements,
      recentMatches: nextMatches,
      totalPlayTimeSec: priv.totalPlayTimeSec + input.timeSec,
      totalCleanTaps: priv.totalCleanTaps + input.arrowsCleared,
      totalMistakes: priv.totalMistakes + input.mistakes,
      highestSingleScore: Math.max(priv.highestSingleScore, input.won ? input.score : 0),
      updatedAtMs: nowMs
    }
  };

  saveLocalPlayerSession(nextSession);
  return { session: nextSession, verified: true, newlyUnlockedAchievements };
}

export async function addFriendByCode(
  session: PlayerSessionProfile,
  codeRaw: string
): Promise<{ session: PlayerSessionProfile; addedPlayer: PlayerPublic }> {
  const code = codeRaw.trim().toUpperCase();
  if (!code || code.length < 4) {
    throw new Error('Enter a valid Friend Code (e.g. SP-4A9F2C).');
  }
  if (code === session.publicProfile.friendCode.toUpperCase()) {
    throw new Error("You can't add your own Friend Code.");
  }

  const q = query(
    collection(db, 'players'),
    where('friendCode', '==', code),
    where('totalScore', '>=', 0),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) {
    throw new Error(`No player found with Friend Code "${code}".`);
  }

  const friendPub = docToPlayerPublic(snap.docs[0].data());
  const nextFriends = Array.from(new Set([...session.privateData.friendUids, friendPub.uid])).slice(0, 100);

  if (session.isCloudBacked && auth.currentUser && auth.currentUser.uid === session.publicProfile.uid) {
    await setDoc(
      doc(db, 'playerPrivate', session.publicProfile.uid),
      {
        friendUids: nextFriends,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  }

  const nextSession: PlayerSessionProfile = {
    ...session,
    privateData: {
      ...session.privateData,
      friendUids: nextFriends,
      updatedAtMs: Date.now()
    }
  };
  saveLocalPlayerSession(nextSession);
  return { session: nextSession, addedPlayer: friendPub };
}

export interface LeaderboardSubscriptionResult {
  entries: PlayerPublic[];
  hasMore: boolean;
  lastCursor: QueryDocumentSnapshot<DocumentData> | null;
}

export function subscribeLeaderboard(
  tab: LeaderboardTab,
  pageLimit: number,
  currentSession: PlayerSessionProfile | null,
  onUpdate: (res: LeaderboardSubscriptionResult) => void,
  onError: (err: Error) => void
): () => void {
  const weekBucket = getCurrentWeekBucket();
  const monthBucket = getCurrentMonthBucket();

  if (tab === 'friends') {
    const friendUids = Array.from(
      new Set([
        ...(currentSession?.privateData.friendUids || []),
        ...(currentSession ? [currentSession.publicProfile.uid] : [])
      ])
    ).slice(0, 30);

    if (friendUids.length === 0) {
      onUpdate({ entries: [], hasMore: false, lastCursor: null });
      return () => {};
    }

    let cancelled = false;
    Promise.all(
      friendUids.map(async (fUid) => {
        try {
          const snap = await getDoc(doc(db, 'players', fUid));
          return snap.exists() ? docToPlayerPublic(snap.data()) : null;
        } catch {
          return null;
        }
      })
    )
      .then((results) => {
        if (cancelled) return;
        const docs = results.filter((d): d is PlayerPublic => d !== null);
        if (docs.length === 0 && currentSession) {
          docs.push(currentSession.publicProfile);
        }
        const sorted = sortLeaderboardEntries(docs, 'global', weekBucket, monthBucket);
        onUpdate({ entries: sorted, hasMore: false, lastCursor: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onError(err instanceof Error ? err : new Error('Failed to load friends leaderboard.'));
      });

    return () => {
      cancelled = true;
    };
  }

  const sortField =
    tab === 'weekly' ? 'weeklyScore' : tab === 'monthly' ? 'monthlyScore' : 'totalScore';

  const q = query(
    collection(db, 'players'),
    where(sortField, '>=', 0),
    orderBy(sortField, 'desc'),
    limit(pageLimit)
  );

  return onSnapshot(
    q,
    (snap) => {
      let entries = snap.docs.map((d) => docToPlayerPublic(d.data()));
      if (tab === 'weekly') {
        entries = entries.filter((e) => e.weekBucket === weekBucket && e.weeklyScore > 0);
      } else if (tab === 'monthly') {
        entries = entries.filter((e) => e.monthBucket === monthBucket && e.monthlyScore > 0);
      }
      const sorted = sortLeaderboardEntries(entries, tab, weekBucket, monthBucket);
      const lastCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onUpdate({
        entries: sorted,
        hasMore: snap.docs.length >= pageLimit,
        lastCursor
      });
    },
    (err) => onError(new Error(err.message))
  );
}

export async function fetchNextLeaderboardPage(
  tab: LeaderboardTab,
  afterDoc: QueryDocumentSnapshot<DocumentData>,
  pageLimit: number = 20
): Promise<LeaderboardSubscriptionResult> {
  const weekBucket = getCurrentWeekBucket();
  const monthBucket = getCurrentMonthBucket();
  const sortField =
    tab === 'weekly' ? 'weeklyScore' : tab === 'monthly' ? 'monthlyScore' : 'totalScore';

  const q = query(
    collection(db, 'players'),
    where(sortField, '>=', 0),
    orderBy(sortField, 'desc'),
    startAfter(afterDoc),
    limit(pageLimit)
  );
  const snap = await getDocs(q);
  let entries = snap.docs.map((d) => docToPlayerPublic(d.data()));
  if (tab === 'weekly') {
    entries = entries.filter((e) => e.weekBucket === weekBucket && e.weeklyScore > 0);
  } else if (tab === 'monthly') {
    entries = entries.filter((e) => e.monthBucket === monthBucket && e.monthlyScore > 0);
  }
  const lastCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    entries: sortLeaderboardEntries(entries, tab, weekBucket, monthBucket),
    hasMore: snap.docs.length >= pageLimit,
    lastCursor
  };
}

export async function fetchPlayerGlobalRank(totalScore: number): Promise<number | null> {
  try {
    const safeScore = Math.max(0, Math.floor(totalScore));
    const q = query(collection(db, 'players'), where('totalScore', '>', safeScore));
    const snap = await getCountFromServer(q);
    return snap.data().count + 1;
  } catch {
    return null;
  }
}

/**
 * Syncs performance-only adaptive profile and retention/ad analytics into local + cloud playerPrivate.
 */
export async function syncStrategyTelemetry(
  session: PlayerSessionProfile,
  adaptiveProfile: AdaptivePerformanceProfile,
  analytics: PlayerAnalyticsState
): Promise<PlayerSessionProfile> {
  const nextSession: PlayerSessionProfile = {
    ...session,
    privateData: {
      ...session.privateData,
      adaptiveProfile,
      analytics,
      updatedAtMs: Date.now()
    }
  };
  saveLocalPlayerSession(nextSession);

  if (session.isCloudBacked && auth.currentUser && auth.currentUser.uid === session.publicProfile.uid) {
    try {
      await setDoc(
        doc(db, 'playerPrivate', session.publicProfile.uid),
        {
          adaptiveProfile,
          analytics,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    } catch {
      // Offline resilient: stored locally and re-synced on next connected write
    }
  }

  return nextSession;
}

/**
 * Verifies stage milestone eligibility on the backend via Firebase ID token & server ledger,
 * blocks guest accounts and offline minting, and atomically writes Firestore milestoneClaims/{uid}_m{stage}.
 */
export async function claimMilestoneReward(
  session: PlayerSessionProfile,
  milestoneStage: MilestoneStageId,
  _verifiedHighestStage?: number
): Promise<{
  claimed: boolean;
  alreadyClaimed?: boolean;
  record?: MilestoneClaimRecord;
  session: PlayerSessionProfile;
  error?: string;
}> {
  const uid = session.publicProfile.uid;
  const existingRecord = session.privateData.claimedMilestones?.[milestoneStage];
  if (existingRecord) {
    return {
      claimed: false,
      alreadyClaimed: true,
      record: existingRecord,
      session,
      error: `Stage ${milestoneStage} milestone reward was already claimed on this account.`
    };
  }

  if (
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    auth.currentUser.isAnonymous ||
    session.publicProfile.authProvider === 'guest'
  ) {
    return {
      claimed: false,
      session,
      error: 'Sign in with Google or Facebook to claim verified milestone reward codes.'
    };
  }

  const verifiedStage = session.publicProfile.highestStageCompleted;
  if (verifiedStage < milestoneStage) {
    return {
      claimed: false,
      session,
      error: `Complete Stage ${milestoneStage} cleanly first to unlock this milestone reward.`
    };
  }

  // Check Firestore immutable ledger first to prevent cross-device duplicate claims
  const claimId = `${uid}_m${milestoneStage}`;
  if (session.isCloudBacked) {
    try {
      const existingCloudClaim = await getDoc(doc(db, 'milestoneClaims', claimId));
      if (existingCloudClaim.exists()) {
        const d = existingCloudClaim.data();
        const restored: MilestoneClaimRecord = {
          uid,
          milestoneStage,
          code: String(d.code),
          serverSignature: String(d.serverSignature),
          rewardTitle: String(d.rewardTitle),
          rewardSummary: MILESTONE_REWARD_CATALOG[milestoneStage].rewardSummary,
          bonusCoins: Number(d.bonusCoins ?? 0),
          instructions: MILESTONE_REWARD_CATALOG[milestoneStage].instructions,
          claimedAtMs: Number(d.claimedAtMs ?? Date.now()),
          expiresAtMs: Number(d.expiresAtMs ?? Date.now() + 90 * 86400000),
          redeemed: Boolean(d.redeemed)
        };
        const syncedSession: PlayerSessionProfile = {
          ...session,
          privateData: {
            ...session.privateData,
            claimedMilestones: {
              ...(session.privateData.claimedMilestones || {}),
              [milestoneStage]: restored
            }
          }
        };
        saveLocalPlayerSession(syncedSession);
        return {
          claimed: false,
          alreadyClaimed: true,
          record: restored,
          session: syncedSession,
          error: `Stage ${milestoneStage} milestone reward was already claimed on this account.`
        };
      }
    } catch {
      // Proceed to server verification
    }
  }

  let record: MilestoneClaimRecord | null = null;
  try {
    const headers = await getAuthBearerHeaders();
    const resp = await fetch('/api/milestones/claim', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        milestoneStage
      })
    });
    const body = (await resp.json()) as {
      verified?: boolean;
      alreadyClaimed?: boolean;
      rejectedReason?: string;
      code?: string;
      serverSignature?: string;
      rewardTitle?: string;
      rewardSummary?: string;
      bonusCoins?: number;
      instructions?: string;
      claimedAtMs?: number;
      expiresAtMs?: number;
      redeemed?: boolean;
    };

    if (resp.status === 409 || body.alreadyClaimed) {
      return {
        claimed: false,
        alreadyClaimed: true,
        session,
        error: body.rejectedReason || `Stage ${milestoneStage} reward already claimed.`
      };
    }

    if (!resp.ok || !body.verified || !body.code || !body.serverSignature) {
      return {
        claimed: false,
        session,
        error: body.rejectedReason || 'Unable to verify milestone claim on server.'
      };
    }

    record = {
      uid,
      milestoneStage,
      code: body.code,
      serverSignature: body.serverSignature,
      rewardTitle: body.rewardTitle || MILESTONE_REWARD_CATALOG[milestoneStage].rewardTitle,
      rewardSummary: body.rewardSummary || MILESTONE_REWARD_CATALOG[milestoneStage].rewardSummary,
      bonusCoins: MILESTONE_REWARD_CATALOG[milestoneStage].bonusCoins,
      instructions: body.instructions || MILESTONE_REWARD_CATALOG[milestoneStage].instructions,
      claimedAtMs: body.claimedAtMs ?? Date.now(),
      expiresAtMs: body.expiresAtMs ?? Date.now() + 90 * 86400000,
      redeemed: false
    };
  } catch {
    return {
      claimed: false,
      session,
      error: 'Unable to reach milestone verification server. Connect to the internet and try again.'
    };
  }

  const nextClaims = {
    ...(session.privateData.claimedMilestones || {}),
    [milestoneStage]: record
  };
  const nextCoins = Math.max(0, session.privateData.coins + record.bonusCoins);

  if (session.isCloudBacked) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'milestoneClaims', claimId), {
      uid,
      milestoneStage,
      highestStageCompleted: verifiedStage,
      code: record.code,
      serverSignature: record.serverSignature,
      rewardTitle: record.rewardTitle.slice(0, 120),
      bonusCoins: record.bonusCoins,
      claimedAtMs: record.claimedAtMs,
      expiresAtMs: record.expiresAtMs,
      redeemed: false,
      createdAt: serverTimestamp()
    });
    batch.update(doc(db, 'playerPrivate', uid), {
      coins: nextCoins,
      claimedMilestones: nextClaims,
      updatedAt: serverTimestamp()
    });
    await batch.commit();
  }

  const nextSession: PlayerSessionProfile = {
    ...session,
    privateData: {
      ...session.privateData,
      coins: nextCoins,
      claimedMilestones: nextClaims,
      updatedAtMs: Date.now()
    }
  };
  saveLocalPlayerSession(nextSession);

  return {
    claimed: true,
    record,
    session: nextSession
  };
}
