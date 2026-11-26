import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { CubeSkinId, LeaderboardEntry, PlayerState, PvPMatch } from '../types/game';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/** Startup Firestore connection test per firebase-integration-rpc guidelines */
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function sanitizeDisplayName(name: string): string {
  const trimmed = (name || 'Player').trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : 'Player';
}

function getInitials(name: string): string {
  const parts = sanitizeDisplayName(name).split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 4);
  return sanitizeDisplayName(name).slice(0, 2).toUpperCase();
}

function sanitizeInt(n: number, min: number, max: number): number {
  const val = Math.floor(Number.isFinite(n) ? n : min);
  return Math.max(min, Math.min(max, val));
}

function sanitizeIdList(ids: string[], maxItems: number): string[] {
  const validPattern = /^[a-zA-Z0-9_-]{1,128}$/;
  return ids.filter((id) => validPattern.test(id)).slice(0, maxItems);
}

/** Loads private user profile from Firestore */
export async function loadCloudProfile(uid: string): Promise<Partial<PlayerState> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as Partial<PlayerState>;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Saves private user profile AND updates public PII-free leaderboard entry */
export async function syncCloudProfile(uid: string, state: PlayerState): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;

  const displayName = sanitizeDisplayName(state.displayName);
  const safeActive = state.activePuzzle
    ? {
        level: sanitizeInt(state.activePuzzle.level, 1, 100000),
        mode: state.activePuzzle.mode === 'timed' ? 'timed' : 'endless',
        remainingIds: state.activePuzzle.remainingIds.slice(0, 500).map((s) => s.slice(0, 32)),
        score: sanitizeInt(state.activePuzzle.score, 0, 100000000),
        combo: sanitizeInt(state.activePuzzle.combo, 0, 1000),
        elapsedSec: sanitizeInt(state.activePuzzle.elapsedSec, 0, 86400),
      }
    : null;

  const validSkins: CubeSkinId[] = ['neon', 'ink', 'arctic', 'luxury'];
  const safeUnlockedSkins: CubeSkinId[] = Array.from(
    new Set<CubeSkinId>([
      'neon',
      ...(state.unlockedSkins || []).filter((s): s is CubeSkinId => validSkins.includes(s)),
    ])
  ).slice(0, 10);
  const safeActiveSkin: CubeSkinId =
    validSkins.includes(state.activeSkin) && safeUnlockedSkins.includes(state.activeSkin)
      ? state.activeSkin
      : 'neon';

  const baseProfile = {
    uid,
    displayName,
    currentLevel: sanitizeInt(state.currentLevel, 1, 100000),
    highestLevel: sanitizeInt(state.highestLevel, 1, 100000),
    coins: sanitizeInt(state.coins, 0, 100000000),
    hearts: sanitizeInt(state.hearts, 0, 20),
    maxHearts: sanitizeInt(state.maxHearts, 3, 10),
    regenLevel: sanitizeInt(state.regenLevel, 0, 5),
    lastHeartRegenAt: sanitizeInt(state.lastHeartRegenAt, 0, 9999999999999),
    hints: sanitizeInt(state.hints, 0, 10000),
    bombs: sanitizeInt(state.bombs, 0, 10000),
    scans: sanitizeInt(state.scans, 0, 10000),
    wands: sanitizeInt(state.wands, 0, 10000),
    activeSkin: safeActiveSkin,
    unlockedSkins: safeUnlockedSkins,
    dailyCubeCompletedDate: (state.dailyCubeCompletedDate || '').slice(0, 16),
    dailyCubeBestTimeSec: sanitizeInt(state.dailyCubeBestTimeSec, 0, 86400),
    winStreak: sanitizeInt(state.winStreak, 0, 10000),
    bestWinStreak: sanitizeInt(state.bestWinStreak, 0, 10000),
    totalStars: sanitizeInt(state.totalStars, 0, 1000000),
    loginStreakDay: sanitizeInt(state.loginStreakDay, 0, 7),
    lastLoginClaimDate: (state.lastLoginClaimDate || '').slice(0, 16),
    claimedPassTiers: Array.from(
      new Set<number>(
        (state.claimedPassTiers || [])
          .filter((n) => typeof n === 'number' && Number.isFinite(n))
          .map((n) => sanitizeInt(n, 1, 20))
      )
    ).slice(0, 20),
    totalScore: sanitizeInt(state.totalScore, 0, 1000000000),
    bestTimedScore: sanitizeInt(state.bestTimedScore, 0, 100000000),
    pvpWins: sanitizeInt(state.pvpWins, 0, 1000000),
    blocksClearedTotal: sanitizeInt(state.blocksClearedTotal, 0, 100000000),
    language: state.language,
    theme: state.theme,
    friendIds: sanitizeIdList(state.friendIds, 50),
    dailyMissionDate: (state.dailyMissionDate || '').slice(0, 16),
    dailyMissions: state.dailyMissions.slice(0, 5),
    activePuzzle: safeActive,
  };

  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const existing = await getDoc(userRef);
    if (existing.exists()) {
      const { uid: _u, ...updatable } = baseProfile;
      await updateDoc(userRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        ...baseProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // Sync PII-free public leaderboard entry
  const lbPath = `leaderboard/${uid}`;
  const lbPayload = {
    uid,
    displayName,
    avatarInitials: getInitials(displayName),
    highestLevel: baseProfile.highestLevel,
    totalScore: baseProfile.totalScore,
    bestTimedScore: baseProfile.bestTimedScore,
    pvpWins: baseProfile.pvpWins,
    isPublic: true,
  };

  try {
    const lbRef = doc(db, 'leaderboard', uid);
    const existingLb = await getDoc(lbRef);
    if (existingLb.exists()) {
      await updateDoc(lbRef, {
        displayName: lbPayload.displayName,
        avatarInitials: lbPayload.avatarInitials,
        highestLevel: lbPayload.highestLevel,
        totalScore: lbPayload.totalScore,
        bestTimedScore: lbPayload.bestTimedScore,
        pvpWins: lbPayload.pvpWins,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(lbRef, {
        ...lbPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lbPath);
  }
}

export type LeaderboardSortField = 'highestLevel' | 'totalScore' | 'bestTimedScore' | 'pvpWins';

export async function fetchLeaderboard(sortField: LeaderboardSortField): Promise<LeaderboardEntry[]> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      orderBy(sortField, 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    // Fallback without composite index if Firestore index is still building: fetch public docs & sort client-side
    try {
      const fallbackQ = query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(60));
      const snap = await getDocs(fallbackQ);
      const list = snap.docs.map((d) => d.data() as LeaderboardEntry);
      list.sort((a, b) => (b[sortField] || 0) - (a[sortField] || 0));
      return list.slice(0, 40);
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

// --- Real-Time Online 1v1 PvP Match APIs ---

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function createPvPMatch(
  uid: string,
  hostName: string,
  levelDifficulty: number,
  seed: number,
  totalBlocks: number
): Promise<PvPMatch> {
  const matchId = generateRoomCode();
  const path = `matches/${matchId}`;
  const docData = {
    matchId,
    seed: sanitizeInt(seed, 1, 2147483647),
    levelDifficulty: sanitizeInt(levelDifficulty, 1, 100),
    totalBlocks: sanitizeInt(totalBlocks, 1, 500),
    status: 'waiting' as const,
    hostId: uid,
    hostName: sanitizeDisplayName(hostName),
    hostProgress: 0,
    hostScore: 0,
    guestId: '',
    guestName: '',
    guestProgress: 0,
    guestScore: 0,
    winnerId: '',
    startedAt: 0,
  };

  try {
    await setDoc(doc(db, 'matches', matchId), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinPvPMatch(
  matchId: string,
  uid: string,
  guestName: string
): Promise<PvPMatch | null> {
  const cleanId = matchId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (cleanId.length < 4) return null;
  const path = `matches/${cleanId}`;
  try {
    const ref = doc(db, 'matches', cleanId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() as PvPMatch;
    if (data.status !== 'waiting' || data.hostId === uid || data.guestId !== '') {
      return null;
    }
    const startedAt = Date.now();
    await updateDoc(ref, {
      guestId: uid,
      guestName: sanitizeDisplayName(guestName),
      status: 'playing',
      startedAt,
      updatedAt: serverTimestamp(),
    });
    return {
      ...data,
      guestId: uid,
      guestName: sanitizeDisplayName(guestName),
      status: 'playing',
      startedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchOpenPvPRooms(): Promise<PvPMatch[]> {
  if (!auth.currentUser) return [];
  const path = 'matches';
  try {
    const q = query(collection(db, 'matches'), where('status', '==', 'waiting'), limit(15));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PvPMatch)
      .filter((m) => m.hostId !== auth.currentUser?.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribePvPMatch(
  matchId: string,
  onUpdate: (match: PvPMatch | null) => void
): Unsubscribe {
  const path = `matches/${matchId}`;
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
      } else {
        onUpdate(snap.data() as PvPMatch);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function updatePvPProgress(
  match: PvPMatch,
  uid: string,
  clearedCount: number,
  score: number
): Promise<void> {
  const path = `matches/${match.matchId}`;
  const isHost = match.hostId === uid;
  const clampedProgress = sanitizeInt(clearedCount, 0, match.totalBlocks);
  const clampedScore = sanitizeInt(score, 0, 10000000);
  const finished = clampedProgress >= match.totalBlocks;

  try {
    const ref = doc(db, 'matches', match.matchId);
    if (isHost) {
      await updateDoc(ref, {
        hostProgress: clampedProgress,
        hostScore: clampedScore,
        status: finished ? 'finished' : 'playing',
        winnerId: finished ? uid : '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        guestProgress: clampedProgress,
        guestScore: clampedScore,
        status: finished ? 'finished' : 'playing',
        winnerId: finished ? uid : '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelWaitingPvPMatch(matchId: string): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await deleteDoc(doc(db, 'matches', matchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
