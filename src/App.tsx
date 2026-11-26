/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { LogIn, LogOut, ShieldAlert, WifiOff, Wrench } from 'lucide-react';
import { ArrowSceneEngine, BoardUndoSnapshot } from './game/ArrowSceneEngine';
import {
  ARENA_TIERS,
  ArenaTierSpec,
  decodeCustomLevelConfig,
  findBestHintArrow,
  generateCustomPuzzle,
  generateDailyPuzzle,
  generatePuzzleLevel,
  getArenaTierByLevel,
} from './game/levelGenerator';
import {
  DAILY_INCOME_MILESTONES,
  LOGIN_STREAK_REWARDS,
  LuckySpinSlice,
  SEASON_PASS_TIERS,
  SHOP_BUNDLES,
} from './game/rewardsConfig';
import { soundEngine } from './audio/soundEngine';
import { TRANSLATIONS } from './i18n/translations';
import {
  BlockInteractionResult,
  CmsAnnouncement,
  CmsFeaturedCube,
  CmsGameConfig,
  CubeOpacityMode,
  CubeSkinId,
  CustomLevelConfig,
  GameMode,
  Language,
  MechanicTutorialId,
  MusicStyle,
  PlayerState,
  PuzzleLevel,
  PvPMatch,
  ThemeMode,
} from './types/game';
import {
  applyHeartRegeneration,
  detectCurrentPlatform,
  ensureFreshDailyMissions,
  exportBackupJSON,
  exportStatsCSV,
  getHeartRegenIntervalMs,
  getTodayDateKey,
  loadLocalPlayerState,
  parseBackupJSON,
  saveLocalPlayerState,
} from './services/storage';
import {
  dispatchGameNotification,
  markReminderSentToday,
  requestNotificationPermission,
  wasReminderSentToday,
} from './services/notifications';
import {
  cancelWaitingPvPMatch,
  checkIsAdmin,
  createPvPMatch,
  DEFAULT_CMS_CONFIG,
  joinPvPMatch,
  loadCloudProfile,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  subscribeCmsConfig,
  subscribePublishedAnnouncements,
  subscribePublishedFeaturedCubes,
  subscribePvPMatch,
  syncCloudProfile,
  updatePvPProgress,
} from './services/firebase';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopHud } from './components/TopHud';
import { BottomDock } from './components/BottomDock';
import { LevelOverlay, OverlayState } from './components/LevelOverlay';
import { ShopAction, ShopModal } from './components/ShopModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { PvPModal } from './components/PvPModal';
import { MissionsModal } from './components/MissionsModal';
import { SettingsModal } from './components/SettingsModal';
import { LevelSelectModal } from './components/LevelSelectModal';
import { MechanicTutorialToast } from './components/MechanicTutorialToast';
import { CubeEditorModal } from './components/CubeEditorModal';
import { AdminCmsModal } from './components/AdminCmsModal';
import { NewsInboxModal } from './components/NewsInboxModal';

type ActiveModal =
  | null
  | 'levels'
  | 'editor'
  | 'shop'
  | 'leaderboard'
  | 'pvp'
  | 'missions'
  | 'settings'
  | 'news'
  | 'admin';

interface UndoEntry {
  board: BoardUndoSnapshot;
  score: number;
  combo: number;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [player, setPlayer] = useState<PlayerState>(() => loadLocalPlayerState());
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accountBanInfo, setAccountBanInfo] = useState<{ banned: boolean; reason: string } | null>(null);
  const [cmsConfig, setCmsConfig] = useState<CmsGameConfig>(DEFAULT_CMS_CONFIG);
  const [cmsAnnouncements, setCmsAnnouncements] = useState<CmsAnnouncement[]>([]);
  const [cmsFeaturedCubes, setCmsFeaturedCubes] = useState<CmsFeaturedCube[]>([]);
  const [syncing, setSyncing] = useState(false);

  // Active Gameplay State
  const [mode, setMode] = useState<GameMode>(() =>
    player.activePuzzle?.mode === 'timed' ? 'timed' : 'endless'
  );
  const [currentPuzzle, setCurrentPuzzle] = useState<PuzzleLevel>(() =>
    generatePuzzleLevel(player.activePuzzle?.level ?? player.currentLevel)
  );
  const [blocksRemaining, setBlocksRemaining] = useState<number>(() => {
    const snap = player.activePuzzle;
    if (snap && snap.level === currentPuzzle.level && snap.remainingIds.length > 0) {
      const matched = currentPuzzle.arrows.filter((a) => snap.remainingIds.includes(a.id));
      if (matched.length > 0) return matched.length;
    }
    return currentPuzzle.arrows.length;
  });
  const [stageScore, setStageScore] = useState<number>(() => player.activePuzzle?.score ?? 0);
  const [combo, setCombo] = useState<number>(() => player.activePuzzle?.combo ?? 0);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number | null>(null);
  const [bombArmed, setBombArmed] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [overlay, setOverlay] = useState<OverlayState>(() => {
    const snap = player.activePuzzle;
    const isResumingPartial =
      snap &&
      snap.level === currentPuzzle.level &&
      snap.remainingIds.length > 0 &&
      snap.remainingIds.length < currentPuzzle.arrows.length;
    return isResumingPartial ? null : { type: 'level_briefing', puzzle: currentPuzzle };
  });
  const [webglLost, setWebglLost] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [comboBanner, setComboBanner] = useState<{
    combo: number;
    points: number;
    isFever?: boolean;
    key: number;
  } | null>(null);
  const [magnetBanner, setMagnetBanner] = useState<{ key: number } | null>(null);
  const [regenCountdownText, setRegenCountdownText] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  // PvP & Social State
  const [activePvPMatch, setActivePvPMatch] = useState<PvPMatch | null>(null);
  const [activeArenaTier, setActiveArenaTier] = useState<ArenaTierSpec>(ARENA_TIERS[1]);
  const [ghostProgress, setGhostProgress] = useState<number | null>(null);
  const [invitedRoomCode, setInvitedRoomCode] = useState<string>('');
  const [cheerBubble, setCheerBubble] = useState<{ text: string; key: number } | null>(null);

  // Refs for stable Three.js lifecycle & fresh callbacks without re-mounting WebGL
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ArrowSceneEngine | null>(null);
  const activeCustomConfigRef = useRef<CustomLevelConfig | null>(null);
  const undoStackRef = useRef<UndoEntry[]>([]);
  const stageMistakesRef = useRef(0);
  const playerRef = useRef(player);
  const authUserRef = useRef(authUser);
  const modeRef = useRef(mode);
  const puzzleRef = useRef(currentPuzzle);
  const comboRef = useRef(combo);
  const stageScoreRef = useRef(stageScore);
  const elapsedSecRef = useRef(player.activePuzzle?.elapsedSec ?? 0);
  const activePvPRef = useRef(activePvPMatch);
  const activeArenaTierRef = useRef(activeArenaTier);
  const ghostProgressRef = useRef(ghostProgress);
  const overlayRef = useRef(overlay);
  const cmsConfigRef = useRef(cmsConfig);
  const accountBanRef = useRef(accountBanInfo);
  const loadPuzzleRef = useRef<
    ((puzzle: PuzzleLevel, targetMode: GameMode, remainingIdsFilter: string[] | null) => void) | null
  >(null);

  const t = TRANSLATIONS[player.language] || TRANSLATIONS.vi;
  const tRef = useRef(t);

  playerRef.current = player;
  authUserRef.current = authUser;
  modeRef.current = mode;
  puzzleRef.current = currentPuzzle;
  comboRef.current = combo;
  stageScoreRef.current = stageScore;
  activePvPRef.current = activePvPMatch;
  activeArenaTierRef.current = activeArenaTier;
  ghostProgressRef.current = ghostProgress;
  overlayRef.current = overlay;
  cmsConfigRef.current = cmsConfig;
  accountBanRef.current = accountBanInfo;
  tRef.current = t;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Sync Tailwind dark class & audio/haptic settings
  useEffect(() => {
    const root = document.documentElement;
    if (player.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    engineRef.current?.setTheme(player.theme);
  }, [player.theme]);

  useEffect(() => {
    engineRef.current?.setSkin(player.activeSkin);
  }, [player.activeSkin]);

  useEffect(() => {
    engineRef.current?.setCubeOpacityMode(player.cubeOpacityMode || 'frosted');
  }, [player.cubeOpacityMode]);

  useEffect(() => {
    soundEngine.soundEnabled = player.soundEnabled;
    soundEngine.hapticsEnabled = player.hapticsEnabled;
    const style: MusicStyle = player.musicStyle || (player.musicEnabled ? 'upbeat' : 'off');
    soundEngine.setMusicStyle(style);
  }, [player.soundEnabled, player.musicEnabled, player.musicStyle, player.hapticsEnabled]);

  // Boost BGM tempo & brightness during Timed, PvP, or 5x+ Combo streaks!
  useEffect(() => {
    soundEngine.setMusicEnergy(mode === 'timed' || mode === 'pvp' || combo >= 5);
    engineRef.current?.setCombo(combo);
  }, [mode, combo]);

  // Unlock Web Audio & launch upbeat BGM on first user gesture
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      soundEngine.stopMusic();
    };
  }, []);

  // Persist locally on every state update & before page unload/hide
  useEffect(() => {
    saveLocalPlayerState(player);
  }, [player]);

  // Debounced cloud sync helper
  const syncTimerRef = useRef<number | null>(null);
  const scheduleCloudSync = useCallback((nextState: PlayerState) => {
    if (!authUserRef.current || !navigator.onLine || accountBanRef.current?.banned) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      const user = authUserRef.current;
      if (!user || accountBanRef.current?.banned) return;
      setSyncing(true);
      syncCloudProfile(user.uid, nextState)
        .catch((err) => console.error('Cloud sync failed:', err))
        .finally(() => setSyncing(false));
    }, 1200);
  }, []);

  // Save active snapshot reliably (local + cloud flush) when user closes tab or switches device
  useEffect(() => {
    const persistExitSnapshot = (flushCloud: boolean) => {
      const p = playerRef.current;
      const remainingIds = engineRef.current?.getRemainingBlockIds() ?? [];
      const activeMode = modeRef.current;
      const now = Date.now();
      const next: PlayerState = {
        ...p,
        lastActivePlatform: detectCurrentPlatform(),
        lastSyncedAtMs: now,
        localUpdatedAt: now,
        activePuzzle:
          (activeMode === 'endless' || activeMode === 'timed') &&
          puzzleRef.current.level > 0 &&
          remainingIds.length > 0
            ? {
                level: puzzleRef.current.level,
                mode: activeMode,
                remainingIds,
                score: stageScoreRef.current,
                combo: comboRef.current,
                elapsedSec: elapsedSecRef.current,
              }
            : p.activePuzzle,
      };
      saveLocalPlayerState(next);
      if (flushCloud && authUserRef.current && navigator.onLine && !accountBanRef.current?.banned) {
        void syncCloudProfile(authUserRef.current.uid, next).catch(() => {});
      }
    };

    const onUnload = () => persistExitSnapshot(false);
    window.addEventListener('beforeunload', onUnload);
    const onVis = () => {
      const hidden = document.visibilityState === 'hidden';
      soundEngine.handleVisibilityChange(hidden);
      if (hidden) persistExitSnapshot(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Live CMS Global Config, Announcements & Featured 3D Cubes subscriptions
  useEffect(() => {
    const unsubCfg = subscribeCmsConfig((cfg) => setCmsConfig(cfg));
    const unsubPosts = subscribePublishedAnnouncements((posts) => setCmsAnnouncements(posts));
    const unsubCubes = subscribePublishedFeaturedCubes((cubes) => setCmsFeaturedCubes(cubes));
    return () => {
      unsubCfg();
      unsubPosts();
      unsubCubes();
    };
  }, []);

  // Firebase Auth listener + RBAC Admin check + Cross-Platform Cloud Merge & Auto-Resume
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setAuthUser(user);
      if (!user) {
        setIsAdmin(false);
        setAccountBanInfo(null);
        return;
      }
      setSyncing(true);
      try {
        const [adminOk, cloud] = await Promise.all([
          checkIsAdmin(user),
          loadCloudProfile(user.uid),
        ]);
        setIsAdmin(adminOk);

        // Optional ?admin=1 or #admin shortcut opens Admin CMS directly for verified admins
        const urlParams = new URLSearchParams(window.location.search);
        const wantsAdminShortcut =
          urlParams.get('admin') === '1' || window.location.hash === '#admin';
        if (adminOk && wantsAdminShortcut) {
          setActiveModal('admin');
          window.history.replaceState({}, '', window.location.pathname);
        }

        const local = playerRef.current;
        const currentPlatform = detectCurrentPlatform();
        const today = getTodayDateKey();

        if (cloud) {
          const isBanned = cloud.accountStatus === 'banned';
          setAccountBanInfo(
            isBanned ? { banned: true, reason: cloud.banReason || '' } : null
          );

          const mergedSkins = Array.from(
            new Set<CubeSkinId>([
              'neon',
              ...(local.unlockedSkins || []),
              ...((cloud.unlockedSkins as CubeSkinId[] | undefined) || []),
            ])
          );
          const mergedActiveSkin: CubeSkinId =
            cloud.activeSkin && mergedSkins.includes(cloud.activeSkin)
              ? cloud.activeSkin
              : local.activeSkin;
          const mergedDailyDate =
            (cloud.dailyCubeCompletedDate || '') > (local.dailyCubeCompletedDate || '')
              ? cloud.dailyCubeCompletedDate || ''
              : local.dailyCubeCompletedDate || '';
          const mergedDailyBest =
            local.dailyCubeBestTimeSec > 0 && (cloud.dailyCubeBestTimeSec ?? 0) > 0
              ? Math.min(local.dailyCubeBestTimeSec, cloud.dailyCubeBestTimeSec!)
              : Math.max(local.dailyCubeBestTimeSec, cloud.dailyCubeBestTimeSec ?? 0);

          const mergedLoginDate =
            (cloud.lastLoginClaimDate || '') >= (local.lastLoginClaimDate || '')
              ? cloud.lastLoginClaimDate || ''
              : local.lastLoginClaimDate || '';
          const mergedLoginDay =
            (cloud.lastLoginClaimDate || '') > (local.lastLoginClaimDate || '')
              ? cloud.loginStreakDay ?? 0
              : (local.lastLoginClaimDate || '') > (cloud.lastLoginClaimDate || '')
              ? local.loginStreakDay
              : Math.max(local.loginStreakDay, cloud.loginStreakDay ?? 0);
          const mergedPassTiers = Array.from(
            new Set<number>([
              ...(local.claimedPassTiers || []),
              ...((cloud.claimedPassTiers as number[] | undefined) || []),
            ])
          )
            .sort((a, b) => a - b)
            .slice(0, 20);
          const mergedClaimedCmsPosts = Array.from(
            new Set<string>([
              ...(local.claimedCmsPostIds || []),
              ...((cloud.claimedCmsPostIds as string[] | undefined) || []),
            ])
          ).slice(0, 100);

          const mergedHighestLevel = Math.max(local.highestLevel, cloud.highestLevel ?? 1);
          const mergedUnlockedLevels = Array.from(
            new Set<number>([
              1,
              ...(local.unlockedLevels || []),
              ...((cloud.unlockedLevels as number[] | undefined) || []),
              ...Array.from({ length: Math.min(200, mergedHighestLevel) }, (_, i) => i + 1),
            ])
          )
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= 200)
            .sort((a, b) => a - b)
            .slice(0, 200);
          const mergedCompletedLevels = Array.from(
            new Set<number>([
              ...(local.completedLevels || []),
              ...((cloud.completedLevels as number[] | undefined) || []),
            ])
          )
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= 200)
            .sort((a, b) => a - b)
            .slice(0, 200);

          const mergedLevelStars: Record<string, number> = { ...(local.levelStars || {}) };
          if (cloud.levelStars && typeof cloud.levelStars === 'object') {
            for (const [k, v] of Object.entries(cloud.levelStars)) {
              if (typeof v === 'number' && v >= 1 && v <= 3) {
                mergedLevelStars[k] = Math.max(mergedLevelStars[k] ?? 0, Math.round(v));
              }
            }
          }

          // Daily income & lucky spin cross-platform merge
          const localIncomeToday = local.dailyIncomeDate === today ? local.dailyLevelsClearedToday || 0 : 0;
          const cloudIncomeToday = cloud.dailyIncomeDate === today ? cloud.dailyLevelsClearedToday ?? 0 : 0;
          const mergedDailyClearedToday = Math.max(localIncomeToday, cloudIncomeToday);
          const mergedClaimedMilestones = Array.from(
            new Set<number>([
              ...(local.dailyIncomeDate === today ? local.claimedIncomeMilestones || [] : []),
              ...(cloud.dailyIncomeDate === today ? cloud.claimedIncomeMilestones || [] : []),
            ])
          ).sort((a, b) => a - b);
          const mergedLastSpinDate =
            (cloud.lastLuckySpinDate || '') >= (local.lastLuckySpinDate || '')
              ? cloud.lastLuckySpinDate || ''
              : local.lastLuckySpinDate || '';

          // Detect whether another device has newer / further progress to auto-resume seamlessly
          const cloudSyncedAt = cloud.lastSyncedAtMs ?? 0;
          const localUpdatedAt = local.localUpdatedAt ?? 0;
          const cloudIsAhead =
            cloudSyncedAt > localUpdatedAt + 1500 ||
            (cloud.highestLevel ?? 1) > local.highestLevel ||
            (cloud.activePuzzle?.level ?? 0) > (local.activePuzzle?.level ?? 0);

          const mergedActivePuzzle = cloudIsAhead
            ? cloud.activePuzzle ?? null
            : local.activePuzzle ?? cloud.activePuzzle ?? null;
          const mergedCurrentLevel = cloudIsAhead
            ? cloud.currentLevel ?? Math.max(local.currentLevel, cloud.highestLevel ?? 1)
            : Math.max(local.currentLevel, cloud.currentLevel ?? 1);

          const now = Date.now();
          const merged: PlayerState = ensureFreshDailyMissions(
            applyHeartRegeneration({
              ...local,
              ...cloud,
              uid: user.uid,
              displayName: cloud.displayName || user.displayName || local.displayName,
              highestLevel: mergedHighestLevel,
              currentLevel: mergedCurrentLevel,
              unlockedLevels: mergedUnlockedLevels,
              completedLevels: mergedCompletedLevels,
              levelStars: mergedLevelStars,
              activePuzzle: mergedActivePuzzle,
              totalScore: Math.max(local.totalScore, cloud.totalScore ?? 0),
              bestTimedScore: Math.max(local.bestTimedScore, cloud.bestTimedScore ?? 0),
              pvpWins: Math.max(local.pvpWins, cloud.pvpWins ?? 0),
              coins: Math.max(local.coins, cloud.coins ?? 0),
              hints: Math.max(local.hints, cloud.hints ?? 3),
              wands: Math.max(local.wands, cloud.wands ?? 3),
              bombs: Math.max(local.bombs, cloud.bombs ?? 2),
              scans: Math.max(local.scans, cloud.scans ?? 2),
              unlockedSkins: mergedSkins,
              activeSkin: mergedActiveSkin,
              dailyCubeCompletedDate: mergedDailyDate,
              dailyCubeBestTimeSec: mergedDailyBest,
              winStreak: Math.max(local.winStreak, cloud.winStreak ?? 0),
              bestWinStreak: Math.max(local.bestWinStreak, cloud.bestWinStreak ?? 0),
              totalStars: Math.max(local.totalStars, cloud.totalStars ?? 0),
              loginStreakDay: mergedLoginDay,
              lastLoginClaimDate: mergedLoginDate,
              totalCheckInDays: Math.max(local.totalCheckInDays || 0, cloud.totalCheckInDays ?? 0),
              totalCheckInCoins: Math.max(local.totalCheckInCoins || 0, cloud.totalCheckInCoins ?? 0),
              dailyIncomeDate: today,
              dailyLevelsClearedToday: mergedDailyClearedToday,
              claimedIncomeMilestones: mergedClaimedMilestones,
              lastLuckySpinDate: mergedLastSpinDate,
              claimedPassTiers: mergedPassTiers,
              claimedCmsPostIds: mergedClaimedCmsPosts,
              maxHearts: Math.max(local.maxHearts, cloud.maxHearts ?? 5),
              regenLevel: Math.max(local.regenLevel, cloud.regenLevel ?? 0),
              seenMechanics: local.seenMechanics,
              soundEnabled: local.soundEnabled,
              hapticsEnabled: local.hapticsEnabled,
              cubeOpacityMode: local.cubeOpacityMode || 'frosted',
              remindersEnabled: Boolean(local.remindersEnabled || cloud.remindersEnabled),
              reminderHour:
                typeof cloud.reminderHour === 'number'
                  ? cloud.reminderHour
                  : local.reminderHour ?? 19,
              heartFullNotify:
                typeof cloud.heartFullNotify === 'boolean'
                  ? cloud.heartFullNotify
                  : local.heartFullNotify ?? true,
              lastActivePlatform: currentPlatform,
              lastSyncedAtMs: now,
              localUpdatedAt: now,
            })
          );
          playerRef.current = merged;
          setPlayer(merged);

          // Seamlessly resume exact level & remaining arrows synced from another platform!
          if (cloudIsAhead && engineRef.current && modeRef.current !== 'pvp') {
            const targetLevel = mergedActivePuzzle?.level || mergedCurrentLevel;
            const targetMode: GameMode =
              mergedActivePuzzle?.mode === 'timed' ? 'timed' : 'endless';
            const targetRemainingIds =
              mergedActivePuzzle?.remainingIds && mergedActivePuzzle.remainingIds.length > 0
                ? mergedActivePuzzle.remainingIds
                : null;
            const resumedPuzzle = generatePuzzleLevel(targetLevel);
            loadPuzzleRef.current?.(resumedPuzzle, targetMode, targetRemainingIds);
            const fromPlatform = cloud.lastActivePlatform || 'Cloud';
            showToast(`Đã đồng bộ từ ${fromPlatform} · Tiếp tục Màn ${targetLevel}`);
          }

          if (!isBanned) {
            await syncCloudProfile(user.uid, merged);
          }
        } else {
          setAccountBanInfo(null);
          const now = Date.now();
          const initialCloud: PlayerState = {
            ...local,
            uid: user.uid,
            displayName: user.displayName || local.displayName,
            lastActivePlatform: currentPlatform,
            lastSyncedAtMs: now,
            localUpdatedAt: now,
          };
          playerRef.current = initialCloud;
          setPlayer(initialCloud);
          await syncCloudProfile(user.uid, initialCloud);
        }
      } catch (err) {
        console.error('Cloud merge failed:', err);
      } finally {
        setSyncing(false);
      }
    });
    return () => unsub();
  }, [showToast]);

  // Passive heart regeneration ticker (every 1s) + Heart-Full Notification
  useEffect(() => {
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (p.hearts >= p.maxHearts) {
        setRegenCountdownText(null);
        return;
      }
      const interval = getHeartRegenIntervalMs(p.regenLevel);
      const updated = applyHeartRegeneration(p, Date.now());
      if (updated.hearts !== p.hearts) {
        setPlayer(updated);
        scheduleCloudSync(updated);
        soundEngine.playHeal();
        if (overlayRef.current?.type === 'out_of_hearts' && updated.hearts > 0) {
          setOverlay(null);
        }
        if (updated.hearts >= updated.maxHearts && p.remindersEnabled && p.heartFullNotify) {
          void dispatchGameNotification(
            'Arrow Puzzle 3D · Đầy Tim rồi!',
            'Tim của bạn đã hồi đầy! Quay lại chinh phục khối 3D ngay nào.',
            'heart-full'
          );
        }
      } else {
        const remMs = Math.max(0, interval - (Date.now() - p.lastHeartRegenAt));
        const sec = Math.ceil(remMs / 1000);
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        setRegenCountdownText(`${m}:${String(s).padStart(2, '0')}`);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [scheduleCloudSync]);

  // Smart Daily Check-In & Play Reminder Scheduler (checks every 60s + on tab focus)
  useEffect(() => {
    const checkDailyReminder = () => {
      const p = playerRef.current;
      if (!p.remindersEnabled) return;
      const today = getTodayDateKey();
      if (wasReminderSentToday(today)) return;
      const nowHour = new Date().getHours();
      const targetHour = p.reminderHour ?? 19;
      const needsCheckIn = p.lastLoginClaimDate !== today;
      const needsPlay = (p.dailyIncomeDate === today ? p.dailyLevelsClearedToday || 0 : 0) === 0;
      if (nowHour >= targetHour && (needsCheckIn || needsPlay)) {
        void dispatchGameNotification(
          'Arrow Puzzle 3D · Nhắc điểm danh!',
          'Đừng quên điểm danh nhận Xu & quay Vòng Quay May Mắn miễn phí hôm nay nhé!',
          'daily-checkin'
        ).then((sent) => {
          if (sent) markReminderSentToday(today);
        });
      }
    };
    checkDailyReminder();
    const id = window.setInterval(checkDailyReminder, 60_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') checkDailyReminder();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Timed Mode & Elapsed Timer
  useEffect(() => {
    if (overlay || activeModal) return;
    const id = window.setInterval(() => {
      elapsedSecRef.current += 1;
      if (modeRef.current === 'timed') {
        setTimeRemainingSec((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            soundEngine.playBlocked();
            setOverlay({ type: 'times_up', level: puzzleRef.current.level });
            return 0;
          }
          if (prev <= 11) {
            soundEngine.playTick(prev <= 6);
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [overlay, activeModal]);

  // Ghost Rival offline PvP pace simulation (scales with selected Arena Tier!)
  useEffect(() => {
    if (mode !== 'pvp' || activePvPMatch || ghostProgress === null || overlay) return;
    const total = puzzleRef.current.arrows.length;
    const tier = activeArenaTierRef.current;
    const paceMs = tier.ghostPaceMs;
    const id = window.setInterval(() => {
      setGhostProgress((prev) => {
        if (prev === null) return null;
        const next = Math.min(total, prev + 1);
        if (next >= total && !overlayRef.current) {
          const lossReward = tier.lossCoins;
          soundEngine.playBlocked();
          setOverlay({ type: 'pvp_result', won: false, score: stageScoreRef.current, rewardCoins: lossReward });
          setPlayer((p) => {
            const np = { ...p, coins: p.coins + lossReward };
            scheduleCloudSync(np);
            return np;
          });
        }
        return next;
      });
    }, paceMs);
    return () => window.clearInterval(id);
  }, [mode, activePvPMatch, ghostProgress, overlay, scheduleCloudSync]);

  // Real-time Firestore PvP match subscription
  useEffect(() => {
    if (!activePvPMatch) return;
    const matchId = activePvPMatch.matchId;
    const unsub = subscribePvPMatch(matchId, (latest) => {
      if (!latest) {
        setActivePvPMatch(null);
        return;
      }
      const prevStatus = activePvPRef.current?.status;
      setActivePvPMatch(latest);

      // Match just transitioned from waiting -> playing! Launch exact seeded puzzle!
      if (prevStatus === 'waiting' && latest.status === 'playing') {
        setActiveModal(null);
        setActiveArenaTier(getArenaTierByLevel(latest.levelDifficulty));
        const pvpLevel = generatePuzzleLevel(latest.levelDifficulty, latest.seed);
        loadPuzzleIntoEngine(pvpLevel, 'pvp', null);
        soundEngine.playVictory();
      }

      // Opponent finished first
      if (latest.status === 'finished' && !overlayRef.current && authUserRef.current) {
        const won = latest.winnerId === authUserRef.current.uid;
        const tier = getArenaTierByLevel(latest.levelDifficulty);
        const reward = won ? tier.rewardCoins : tier.lossCoins;
        if (won) soundEngine.playVictory();
        else soundEngine.playBlocked();
        setOverlay({ type: 'pvp_result', won, score: stageScoreRef.current, rewardCoins: reward });
        setPlayer((p) => {
          const updated: PlayerState = {
            ...p,
            coins: p.coins + reward,
            pvpWins: won ? p.pvpWins + 1 : p.pvpWins,
            dailyMissions: p.dailyMissions.map((m) =>
              m.type === 'timed_or_pvp' ? { ...m, progress: m.progress + 1 } : m
            ),
          };
          scheduleCloudSync(updated);
          return updated;
        });
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePvPMatch?.matchId]);

  /** Helper to load any puzzle (or restored snapshot) into the Three.js scene */
  const loadPuzzleIntoEngine = useCallback(
    (puzzle: PuzzleLevel, targetMode: GameMode, remainingIdsFilter: string[] | null) => {
      undoStackRef.current = [];
      stageMistakesRef.current = 0;
      setCanUndo(false);
      setMode(targetMode);
      setCurrentPuzzle(puzzle);
      const arrowsToRender = remainingIdsFilter
        ? puzzle.arrows.filter((a) => remainingIdsFilter.includes(a.id))
        : puzzle.arrows;
      const finalArrows = arrowsToRender.length > 0 ? arrowsToRender : puzzle.arrows;
      setBlocksRemaining(finalArrows.length);
      setStageScore(remainingIdsFilter ? playerRef.current.activePuzzle?.score ?? 0 : 0);
      setCombo(remainingIdsFilter ? playerRef.current.activePuzzle?.combo ?? 0 : 0);
      elapsedSecRef.current = remainingIdsFilter ? playerRef.current.activePuzzle?.elapsedSec ?? 0 : 0;
      setTimeRemainingSec(targetMode === 'timed' ? puzzle.timeLimitSec : null);
      setBombArmed(false);
      const todayKey = getTodayDateKey();
      setOverlay(
        targetMode !== 'pvp' && !remainingIdsFilter
          ? {
              type: 'level_briefing',
              puzzle,
              dailyCompletedToday: puzzle.isDaily && playerRef.current.dailyCubeCompletedDate === todayKey,
              dailyBestTimeSec: playerRef.current.dailyCubeBestTimeSec,
            }
          : null
      );
      engineRef.current?.setBombArmed(false);
      engineRef.current?.loadPuzzle(puzzle, remainingIdsFilter);
    },
    []
  );
  loadPuzzleRef.current = loadPuzzleIntoEngine;

  // Core block launch / collision handler called by ArrowSceneEngine
  const handleBlockResult = useCallback(
    (result: BlockInteractionResult) => {
      if (overlayRef.current) return;

      if (result.cleared) {
        // Save pre-move board snapshot onto Undo stack (Wand saves its own full-cascade snapshot beforehand)
        if (!result.usedWand && !result.usedMagnet && modeRef.current !== 'pvp') {
          const preSnap = engineRef.current?.getLastPreMoveSnapshot();
          if (preSnap) {
            undoStackRef.current.push({
              board: preSnap,
              score: stageScoreRef.current,
              combo: comboRef.current,
            });
            if (undoStackRef.current.length > 8) {
              undoStackRef.current.shift();
            }
            setCanUndo(true);
          }
        }

        if (result.usedBomb) {
          soundEngine.playExplosion();
          setBombArmed(false);
        } else if (result.usedPortal) {
          soundEngine.playPortalWarp();
        } else if (!result.usedMagnet) {
          soundEngine.playLaunch(comboRef.current);
        }

        if (result.unlockedLocks) {
          soundEngine.playUnlock();
          showToast(tRef.current.keyUnlockedToast);
        } else if (result.thawedAny) {
          soundEngine.playIceCrack();
          showToast(tRef.current.iceThawedToast);
        } else if (result.rotatedSpinners && result.rotatedSpinners > 0) {
          soundEngine.playClick();
        }

        const nextCombo = comboRef.current + 1;
        const isFever = nextCombo >= 6;
        if (nextCombo === 6) {
          soundEngine.playFever();
        }
        const multiHeadBonus =
          result.arrowKind === 'triple' ? 60 : result.arrowKind === 'dual' ? 30 : 0;
        const basePoints = 100 + Math.min(nextCombo, 12) * 25 + multiHeadBonus;
        const pointsEarned = isFever ? basePoints * 2 : basePoints;
        const nextScore = stageScoreRef.current + pointsEarned;
        setCombo(nextCombo);
        setStageScore(nextScore);

        if (nextCombo >= 3) {
          const bannerKey = Date.now();
          setComboBanner({ combo: nextCombo, points: pointsEarned, isFever, key: bannerKey });
          window.setTimeout(() => {
            setComboBanner((prev) => (prev && prev.key === bannerKey ? null : prev));
          }, 950);
        }

        const remainingIds = engineRef.current?.getRemainingBlockIds() ?? [];
        const remainingCount = remainingIds.length;
        setBlocksRemaining(remainingCount);

        // Chain-Reaction Super-Magnet: every 5x consecutive combo automatically pulls 1 free arrow!
        if (
          !result.usedMagnet &&
          !result.usedWand &&
          modeRef.current !== 'pvp' &&
          remainingCount > 0 &&
          nextCombo > 0 &&
          nextCombo % 5 === 0
        ) {
          window.setTimeout(() => {
            if (overlayRef.current) return;
            const pulled = engineRef.current?.triggerMagnetChain();
            if (pulled) {
              soundEngine.playMagnetChain();
              const mKey = Date.now();
              setMagnetBanner({ key: mKey });
              window.setTimeout(() => {
                setMagnetBanner((prev) => (prev && prev.key === mKey ? null : prev));
              }, 1300);
            }
          }, 170);
        }

        const totalBlocks = puzzleRef.current.arrows.length;
        const clearedSoFar = totalBlocks - remainingCount;

        // Sync live PvP progress if in an online room
        if (modeRef.current === 'pvp' && activePvPRef.current && authUserRef.current) {
          updatePvPProgress(
            activePvPRef.current,
            authUserRef.current.uid,
            clearedSoFar,
            nextScore
          ).catch((err) => console.error('PvP update failed:', err));
        }

        // Update player stats, bomb inventory, daily missions & auto-save snapshot
        setPlayer((prev) => {
          const updatedMissions = prev.dailyMissions.map((m) => {
            if (m.type === 'clear_blocks') return { ...m, progress: m.progress + 1 };
            if (m.type === 'combo_streak') return { ...m, progress: Math.max(m.progress, nextCombo) };
            return m;
          });

          const canPersistMode =
            (modeRef.current === 'endless' || modeRef.current === 'timed') &&
            puzzleRef.current.level > 0;
          const nextState: PlayerState = {
            ...prev,
            bombs: result.usedBomb ? Math.max(0, prev.bombs - 1) : prev.bombs,
            blocksClearedTotal: prev.blocksClearedTotal + 1,
            dailyMissions: updatedMissions,
            activePuzzle: canPersistMode
              ? remainingCount > 0
                ? {
                    level: puzzleRef.current.level,
                    mode: modeRef.current as 'endless' | 'timed',
                    remainingIds,
                    score: nextScore,
                    combo: nextCombo,
                    elapsedSec: elapsedSecRef.current,
                  }
                : null
              : prev.activePuzzle,
          };

          // Level / Match Complete!
          if (remainingCount === 0) {
            undoStackRef.current = [];
            setCanUndo(false);
            soundEngine.playVictory();
            engineRef.current?.triggerVictoryBurst();

            if (modeRef.current === 'pvp') {
              if (!activePvPRef.current && ghostProgressRef.current !== null) {
                const reward = activeArenaTierRef.current.rewardCoins;
                const pvpWonState: PlayerState = {
                  ...nextState,
                  coins: nextState.coins + reward,
                  pvpWins: nextState.pvpWins + 1,
                  totalScore: nextState.totalScore + nextScore,
                  dailyMissions: nextState.dailyMissions.map((m) =>
                    m.type === 'timed_or_pvp' ? { ...m, progress: m.progress + 1 } : m
                  ),
                };
                setOverlay({ type: 'pvp_result', won: true, score: nextScore, rewardCoins: reward });
                scheduleCloudSync(pvpWonState);
                return pvpWonState;
              }
              return nextState;
            }

            const mistakes = stageMistakesRef.current;
            const starsEarned = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
            for (let sIdx = 0; sIdx < starsEarned; sIdx++) {
              window.setTimeout(() => soundEngine.playStarPop(sIdx), 320 + sIdx * 200);
            }

            const liveCoinMult = Math.max(1, Math.min(10, cmsConfigRef.current.coinRewardMultiplier || 1));
            const todayIncomeKey = getTodayDateKey();
            const prevDailyCleared =
              prev.dailyIncomeDate === todayIncomeKey ? prev.dailyLevelsClearedToday || 0 : 0;
            const nextDailyCleared = prevDailyCleared + 1;
            const nextClaimedMilestones =
              prev.dailyIncomeDate === todayIncomeKey ? prev.claimedIncomeMilestones || [] : [];

            if (modeRef.current === 'daily') {
              const todayKey = puzzleRef.current.dailyDateKey || getTodayDateKey();
              const isFirstClearToday = prev.dailyCubeCompletedDate !== todayKey;
              const baseDailyCoins = isFirstClearToday ? 350 : 80;
              const perfectBonus = starsEarned === 3 ? Math.round(baseDailyCoins * 0.3) : 0;
              const cmsDailyBonus = isFirstClearToday
                ? Math.max(0, cmsConfigRef.current.dailyRewardBonusCoins || 0)
                : 0;
              const rewardCoins = Math.round((baseDailyCoins + perfectBonus) * liveCoinMult) + cmsDailyBonus;
              const rewardWands = isFirstClearToday ? 1 : 0;
              const clearTimeSec = Math.max(1, elapsedSecRef.current);
              const nextBestTime =
                prev.dailyCubeBestTimeSec > 0
                  ? Math.min(prev.dailyCubeBestTimeSec, clearTimeSec)
                  : clearTimeSec;
              const nextWinStreak = prev.winStreak + 1;

              const dailyCompletedState: PlayerState = {
                ...nextState,
                coins: nextState.coins + rewardCoins,
                wands: nextState.wands + rewardWands,
                winStreak: nextWinStreak,
                bestWinStreak: Math.max(prev.bestWinStreak, nextWinStreak),
                totalStars: prev.totalStars + (isFirstClearToday ? starsEarned : 0),
                totalScore: nextState.totalScore + nextScore,
                dailyCubeCompletedDate: todayKey,
                dailyCubeBestTimeSec: nextBestTime,
                dailyIncomeDate: todayIncomeKey,
                dailyLevelsClearedToday: nextDailyCleared,
                claimedIncomeMilestones: nextClaimedMilestones,
                dailyMissions: nextState.dailyMissions.map((m) =>
                  m.type === 'complete_levels' ? { ...m, progress: m.progress + 1 } : m
                ),
              };
              setOverlay({
                type: 'level_complete',
                level: puzzleRef.current.level,
                score: nextScore,
                rewardCoins,
                rewardWands,
                stars: starsEarned,
                perfectBonus,
                winStreak: nextWinStreak,
                elapsedSec: clearTimeSec,
                isDaily: true,
              });
              scheduleCloudSync(dailyCompletedState);
              return dailyCompletedState;
            }

            // Custom Studio Cube completion (level === 0)
            if (puzzleRef.current.level === 0) {
              const baseCustomCoins = 120;
              const perfectBonus = starsEarned === 3 ? 60 : 0;
              const rewardCoins = Math.round((baseCustomCoins + perfectBonus) * liveCoinMult);
              const customCompletedState: PlayerState = {
                ...nextState,
                coins: nextState.coins + rewardCoins,
                totalScore: nextState.totalScore + nextScore,
                dailyIncomeDate: todayIncomeKey,
                dailyLevelsClearedToday: nextDailyCleared,
                claimedIncomeMilestones: nextClaimedMilestones,
                dailyMissions: nextState.dailyMissions.map((m) =>
                  m.type === 'complete_levels' ? { ...m, progress: m.progress + 1 } : m
                ),
              };
              setOverlay({
                type: 'level_complete',
                level: 0,
                score: nextScore,
                rewardCoins,
                stars: starsEarned,
                perfectBonus,
                winStreak: prev.winStreak,
              });
              scheduleCloudSync(customCompletedState);
              return customCompletedState;
            }

            const isTimed = modeRef.current === 'timed';
            const baseCoins = 45 + puzzleRef.current.level * 14 + (isTimed ? 45 : 0);
            const nextWinStreak = prev.winStreak + 1;
            const streakMultiplier = Math.min(1.0, Math.max(0, nextWinStreak - 1) * 0.15);
            const streakBonus = Math.round(baseCoins * streakMultiplier);
            const perfectBonus = starsEarned === 3 ? Math.round(baseCoins * 0.5) : 0;
            const rewardCoins = Math.round((baseCoins + streakBonus + perfectBonus) * liveCoinMult);
            const clearedLv = puzzleRef.current.level;
            const nextLevelNum = clearedLv + 1;
            const nextCompleted = prev.completedLevels.includes(clearedLv)
              ? prev.completedLevels
              : [...prev.completedLevels, clearedLv];
            const nextUnlocked = prev.unlockedLevels.includes(nextLevelNum)
              ? prev.unlockedLevels
              : [...prev.unlockedLevels, nextLevelNum];
            const prevStarForLevel = prev.levelStars[String(clearedLv)] ?? 0;
            const bestStarForLevel = Math.max(prevStarForLevel, starsEarned);
            const starDelta = Math.max(0, bestStarForLevel - prevStarForLevel);

            const completedState: PlayerState = {
              ...nextState,
              currentLevel: isTimed ? nextState.currentLevel : nextLevelNum,
              highestLevel: Math.max(nextState.highestLevel, nextLevelNum),
              unlockedLevels: nextUnlocked,
              completedLevels: nextCompleted,
              winStreak: nextWinStreak,
              bestWinStreak: Math.max(prev.bestWinStreak, nextWinStreak),
              totalStars: prev.totalStars + starDelta,
              levelStars: {
                ...prev.levelStars,
                [String(clearedLv)]: bestStarForLevel,
              },
              coins: nextState.coins + rewardCoins,
              totalScore: nextState.totalScore + nextScore,
              bestTimedScore: isTimed ? Math.max(nextState.bestTimedScore, nextScore) : nextState.bestTimedScore,
              dailyIncomeDate: todayIncomeKey,
              dailyLevelsClearedToday: nextDailyCleared,
              claimedIncomeMilestones: nextClaimedMilestones,
              dailyMissions: nextState.dailyMissions.map((m) => {
                if (m.type === 'complete_levels') return { ...m, progress: m.progress + 1 };
                if (isTimed && m.type === 'timed_or_pvp') return { ...m, progress: m.progress + 1 };
                return m;
              }),
              activePuzzle: null,
            };

            setOverlay({
              type: 'level_complete',
              level: puzzleRef.current.level,
              score: nextScore,
              rewardCoins,
              stars: starsEarned,
              perfectBonus,
              streakBonus,
              winStreak: nextWinStreak,
              isTimed,
            });
            scheduleCloudSync(completedState);
            return completedState;
          }

          scheduleCloudSync(nextState);
          return nextState;
        });
      } else if (result.blockedReason === 'stop_unlocked') {
        // 1st hit stops arrow & unlocks Stop Barrier to green without losing a heart — next tap passes straight through!
        soundEngine.playUnlock();
        showToast(tRef.current.stopUnlockedToast);
      } else if (result.blockedReason === 'frozen') {
        // Gentle instructional feedback without deducting a heart
        soundEngine.playIceCrack();
        showToast(tRef.current.frozenBlockedTip);
      } else if (result.blockedReason === 'locked') {
        // Gentle instructional feedback without deducting a heart
        soundEngine.playBlocked();
        showToast(tRef.current.lockedBlockedTip);
      } else {
        // Blocked collision -> recoil sound, break combo, deduct 1 heart (except in PvP race or Zen Chill mode!)
        soundEngine.playBlocked();
        setCombo(0);
        stageMistakesRef.current += 1;

        if (modeRef.current !== 'pvp' && modeRef.current !== 'zen') {
          setPlayer((prev) => {
            const newHearts = Math.max(0, prev.hearts - 1);
            const nextState: PlayerState = {
              ...prev,
              hearts: newHearts,
              winStreak: newHearts === 0 ? 0 : prev.winStreak,
              lastHeartRegenAt: prev.hearts >= prev.maxHearts ? Date.now() : prev.lastHeartRegenAt,
            };
            if (newHearts === 0) {
              setOverlay({ type: 'out_of_hearts' });
            } else if (newHearts === 1) {
              window.setTimeout(() => soundEngine.playHeartLow(), 180);
            }
            scheduleCloudSync(nextState);
            return nextState;
          });
        }
      }
    },
    [scheduleCloudSync, showToast]
  );

  // Mount Three.js ArrowSceneEngine ONCE in isolated ref container
  useEffect(() => {
    const el = canvasMountRef.current;
    if (!el) return;

    const engine = new ArrowSceneEngine(
      el,
      {
        onBlockResult: (res) => handleBlockResult(res),
        onHoverArrow: () => soundEngine.playHover(),
        onDragTick: () => soundEngine.playDragTick(),
        onToggleStop: (disarmed) => {
          if (disarmed) soundEngine.playUnlock();
          else soundEngine.playClick();
        },
        onRotateSpinner: () => soundEngine.playClick(),
        onWebGLContextLost: () => setWebglLost(true),
        onWebGLContextRestored: () => setWebglLost(false),
      },
      playerRef.current.theme,
      playerRef.current.activeSkin
    );
    engine.setCubeOpacityMode(playerRef.current.cubeOpacityMode || 'frosted');
    engineRef.current = engine;

    // Load initial level (or detect friend-shared ?custom=CODE / ?challenge=LEVEL-SEED / ?room=CODE deep-links!)
    const params = new URLSearchParams(window.location.search);
    const customParam = params.get('custom');
    const challengeParam = params.get('challenge');
    const roomParam = params.get('room');
    const decodedCustom = customParam ? decodeCustomLevelConfig(customParam) : null;

    if (decodedCustom) {
      activeCustomConfigRef.current = decodedCustom;
      const customPuzzle = generateCustomPuzzle(decodedCustom);
      setCurrentPuzzle(customPuzzle);
      setBlocksRemaining(customPuzzle.arrows.length);
      setStageScore(0);
      setCombo(0);
      setOverlay({ type: 'level_briefing', puzzle: customPuzzle });
      engine.loadPuzzle(customPuzzle, null);
      showToast(tRef.current.customLoadedToast);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (challengeParam) {
      const [lvStr, seedStr] = challengeParam.split('-');
      const lvNum = Math.max(1, Math.min(200, Number.parseInt(lvStr || '1', 10) || 1));
      const seedNum = Number.parseInt(seedStr || '', 10) || undefined;
      const sharedPuzzle = generatePuzzleLevel(lvNum, seedNum);
      setCurrentPuzzle(sharedPuzzle);
      setBlocksRemaining(sharedPuzzle.arrows.length);
      setStageScore(0);
      setCombo(0);
      setOverlay({ type: 'level_briefing', puzzle: sharedPuzzle });
      engine.loadPuzzle(sharedPuzzle, null);
      showToast(tRef.current.challengeLoadedToast);
      window.history.replaceState({}, '', window.location.pathname);
    } else {
      const snap = playerRef.current.activePuzzle;
      const initPuzzle = puzzleRef.current;
      const filterIds =
        snap && snap.level === initPuzzle.level && snap.remainingIds.length > 0
          ? snap.remainingIds
          : null;

      engine.loadPuzzle(initPuzzle, filterIds);
      if (snap?.mode === 'timed') {
        setTimeRemainingSec(Math.max(10, initPuzzle.timeLimitSec - snap.elapsedSec));
      }
    }

    if (roomParam && roomParam.trim().length >= 4) {
      setInvitedRoomCode(roomParam.trim().toUpperCase());
      setActiveModal('pvp');
      window.history.replaceState({}, '', window.location.pathname);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleBlockResult, showToast]);

  // Instant Undo handler
  const handleUndo = useCallback(() => {
    if (overlayRef.current || modeRef.current === 'pvp') return;
    const entry = undoStackRef.current.pop();
    setCanUndo(undoStackRef.current.length > 0);
    if (!entry || !engineRef.current) return;

    engineRef.current.restoreBoardState(entry.board);
    soundEngine.playUndo();
    setBlocksRemaining(entry.board.remainingIds.length);
    setStageScore(entry.score);
    setCombo(entry.combo);

    if (modeRef.current === 'endless' || modeRef.current === 'timed') {
      setPlayer((prev) => ({
        ...prev,
        activePuzzle: {
          level: puzzleRef.current.level,
          mode: modeRef.current as 'endless' | 'timed',
          remainingIds: entry.board.remainingIds,
          score: entry.score,
          combo: entry.combo,
          elapsedSec: elapsedSecRef.current,
        },
      }));
    }
  }, []);

  // Keyboard shortcuts: Enter/Space starts briefing, 'H' toggles Zen Mode dock, 'R' resets camera, 'Z' undoes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (overlayRef.current?.type === 'level_briefing' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        soundEngine.unlockAudio();
        soundEngine.playLevelStart();
        setOverlay(null);
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        engineRef.current?.resetCamera();
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  // --- Gameplay Control Actions ---
  const handleSelectMode = (nextMode: GameMode) => {
    soundEngine.playClick();
    if (nextMode === 'pvp') {
      setActiveModal('pvp');
      return;
    }
    setActivePvPMatch(null);
    setGhostProgress(null);
    activeCustomConfigRef.current = null;
    if (nextMode === 'zen') {
      // Auto-tune background soundtrack to relaxing Chill Lo-Fi (unless player muted music)
      setPlayer((p) => {
        const curStyle: MusicStyle = p.musicStyle || (p.musicEnabled ? 'upbeat' : 'off');
        if (curStyle === 'upbeat') {
          soundEngine.setMusicStyle('chill');
          return { ...p, musicStyle: 'chill', musicEnabled: true };
        }
        return p;
      });
      const zenLvl = generatePuzzleLevel(player.currentLevel);
      loadPuzzleIntoEngine(zenLvl, 'zen', null);
      showToast(t.zenActiveTip);
      return;
    }
    if (nextMode === 'daily') {
      const dailyLvl = generateDailyPuzzle(getTodayDateKey());
      loadPuzzleIntoEngine(dailyLvl, 'daily', null);
      return;
    }
    const lvl = generatePuzzleLevel(player.currentLevel);
    loadPuzzleIntoEngine(lvl, nextMode, null);
  };

  const handlePlayCustomCube = (config: CustomLevelConfig) => {
    soundEngine.playLevelStart();
    setActivePvPMatch(null);
    setGhostProgress(null);
    activeCustomConfigRef.current = config;
    const customLvl = generateCustomPuzzle(config);
    loadPuzzleIntoEngine(customLvl, mode === 'zen' ? 'zen' : 'endless', null);
  };

  const handleUseHint = () => {
    if (overlay) return;
    if (player.hints <= 0) {
      soundEngine.playBlocked();
      setActiveModal('shop');
      return;
    }
    const remIds = new Set(engineRef.current?.getRemainingBlockIds() ?? []);
    const activeArrows = currentPuzzle.arrows.filter((a) => remIds.has(a.id));
    const best = findBestHintArrow(
      activeArrows,
      currentPuzzle.voxels,
      currentPuzzle.obstacles,
      currentPuzzle.edgeRails,
      engineRef.current?.getFrozenMap(),
      engineRef.current?.areLocksActive() ?? false,
      engineRef.current?.getDisabledStopIds(),
      engineRef.current?.getSpinnerDirOverrides()
    );
    if (!best) return;

    soundEngine.playHint();
    engineRef.current?.highlightHint(best.id);
    setPlayer((p) => {
      const next = { ...p, hints: Math.max(0, p.hints - 1) };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleUseWand = () => {
    if (overlay) return;
    if (player.wands <= 0) {
      soundEngine.playBlocked();
      setActiveModal('shop');
      return;
    }
    const eng = engineRef.current;
    if (!eng) return;

    // Save Undo snapshot before Wand clears up to 4 arrows so 1 Undo restores the entire cascade
    const preSnap = eng.getBoardStateSnapshot();
    const launched = eng.triggerMagicWand(4);
    if (launched <= 0) return;

    if (modeRef.current !== 'pvp') {
      undoStackRef.current.push({
        board: preSnap,
        score: stageScoreRef.current,
        combo: comboRef.current,
      });
      if (undoStackRef.current.length > 8) undoStackRef.current.shift();
      setCanUndo(true);
    }

    soundEngine.playWand();
    setPlayer((p) => {
      const next = { ...p, wands: Math.max(0, p.wands - 1) };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleToggleBomb = () => {
    if (overlay) return;
    if (!bombArmed && player.bombs <= 0) {
      soundEngine.playBlocked();
      setActiveModal('shop');
      return;
    }
    soundEngine.playClick();
    const next = !bombArmed;
    setBombArmed(next);
    engineRef.current?.setBombArmed(next);
  };

  const handleUseScan = () => {
    if (overlay) return;
    if (player.scans <= 0) {
      soundEngine.playBlocked();
      setActiveModal('shop');
      return;
    }
    soundEngine.playScan();
    engineRef.current?.triggerXRayScan();
    setPlayer((p) => {
      const next = { ...p, scans: Math.max(0, p.scans - 1) };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleNextLevel = () => {
    soundEngine.playLevelStart();
    if (mode === 'daily' || currentPuzzle.level === 0) {
      activeCustomConfigRef.current = null;
      const lvl = generatePuzzleLevel(player.currentLevel);
      loadPuzzleIntoEngine(lvl, mode === 'zen' ? 'zen' : 'endless', null);
      return;
    }
    const nextNum = currentPuzzle.level + 1;
    const nextLvl = generatePuzzleLevel(nextNum);
    loadPuzzleIntoEngine(nextLvl, mode === 'pvp' ? 'endless' : mode, null);
  };

  const handleReplayLevel = () => {
    soundEngine.playLevelStart();
    if (currentPuzzle.level === 0 && activeCustomConfigRef.current) {
      const customLvl = generateCustomPuzzle(activeCustomConfigRef.current);
      loadPuzzleIntoEngine(customLvl, mode === 'zen' ? 'zen' : 'endless', null);
      return;
    }
    if (mode === 'daily') {
      const dailyLvl = generateDailyPuzzle(getTodayDateKey());
      loadPuzzleIntoEngine(dailyLvl, 'daily', null);
      return;
    }
    const sameLvl = generatePuzzleLevel(currentPuzzle.level);
    loadPuzzleIntoEngine(sameLvl, mode === 'pvp' ? 'endless' : mode, null);
  };

  const handleSelectLevel = (targetLevel: number) => {
    soundEngine.playLevelStart();
    setActivePvPMatch(null);
    setGhostProgress(null);
    const lvl = generatePuzzleLevel(targetLevel);
    loadPuzzleIntoEngine(lvl, mode === 'pvp' ? 'endless' : mode, null);
    setPlayer((p) => {
      const next: PlayerState = { ...p, currentLevel: targetLevel, activePuzzle: null };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleUnlockLevel = (targetLevel: number, cost: number): boolean => {
    let unlocked = false;
    setPlayer((prev) => {
      if (prev.coins < cost) return prev;
      unlocked = true;
      const nextUnlocked = prev.unlockedLevels.includes(targetLevel)
        ? prev.unlockedLevels
        : [...prev.unlockedLevels, targetLevel];
      const next: PlayerState = {
        ...prev,
        coins: prev.coins - cost,
        unlockedLevels: nextUnlocked,
        highestLevel: Math.max(prev.highestLevel, targetLevel),
      };
      soundEngine.playCoin();
      scheduleCloudSync(next);
      return next;
    });
    return unlocked;
  };

  const handleCycleMusicStyle = () => {
    soundEngine.playClick();
    setPlayer((p) => {
      const cur: MusicStyle = p.musicStyle || (p.musicEnabled ? 'upbeat' : 'off');
      const nextStyle: MusicStyle =
        cur === 'upbeat' ? 'chill' : cur === 'chill' ? 'off' : 'upbeat';
      soundEngine.setMusicStyle(nextStyle);
      if (nextStyle !== 'off') soundEngine.unlockAudio();
      const label =
        nextStyle === 'upbeat' ? t.musicUpbeat : nextStyle === 'chill' ? t.musicChill : t.musicOff;
      showToast(label);
      return {
        ...p,
        musicStyle: nextStyle,
        musicEnabled: nextStyle !== 'off',
      };
    });
  };

  const handleShopAction = (action: ShopAction): boolean => {
    let success = false;
    setPlayer((prev) => {
      let next = prev;
      switch (action.kind) {
        case 'buy_hints':
          if (prev.coins < action.cost) return prev;
          next = { ...prev, coins: prev.coins - action.cost, hints: prev.hints + action.qty };
          success = true;
          break;
        case 'buy_wands':
          if (prev.coins < action.cost) return prev;
          next = { ...prev, coins: prev.coins - action.cost, wands: prev.wands + action.qty };
          success = true;
          break;
        case 'buy_bombs':
          if (prev.coins < action.cost) return prev;
          next = { ...prev, coins: prev.coins - action.cost, bombs: prev.bombs + action.qty };
          success = true;
          break;
        case 'buy_scans':
          if (prev.coins < action.cost) return prev;
          next = { ...prev, coins: prev.coins - action.cost, scans: prev.scans + action.qty };
          success = true;
          break;
        case 'buy_bundle': {
          const bundle = SHOP_BUNDLES.find((b) => b.id === action.bundleId);
          if (!bundle) return prev;
          if (!bundle.isTopUp && prev.coins < bundle.priceCoins) return prev;
          next = {
            ...prev,
            coins: prev.coins - (bundle.isTopUp ? 0 : bundle.priceCoins) + bundle.coinsGrant,
            hints: prev.hints + bundle.hintsGrant,
            wands: prev.wands + bundle.wandsGrant,
            bombs: prev.bombs + bundle.bombsGrant,
            scans: prev.scans + bundle.scansGrant,
          };
          success = true;
          break;
        }
        case 'buy_or_equip_skin': {
          const alreadyOwned = action.cost === 0 || prev.unlockedSkins.includes(action.skin);
          if (!alreadyOwned && prev.coins < action.cost) return prev;
          const unlockedSkins = alreadyOwned
            ? prev.unlockedSkins
            : Array.from(new Set<CubeSkinId>([...prev.unlockedSkins, action.skin]));
          next = {
            ...prev,
            coins: alreadyOwned ? prev.coins : prev.coins - action.cost,
            unlockedSkins,
            activeSkin: action.skin,
          };
          success = true;
          break;
        }
        case 'full_heal':
          if (prev.coins < action.cost || prev.hearts >= prev.maxHearts) return prev;
          next = {
            ...prev,
            coins: prev.coins - action.cost,
            hearts: prev.maxHearts,
            lastHeartRegenAt: Date.now(),
          };
          success = true;
          if (overlayRef.current?.type === 'out_of_hearts') setOverlay(null);
          break;
        case 'upgrade_max_hearts':
          if (prev.coins < action.cost || prev.maxHearts >= 10) return prev;
          next = {
            ...prev,
            coins: prev.coins - action.cost,
            maxHearts: prev.maxHearts + 1,
            hearts: prev.hearts + 1,
          };
          success = true;
          break;
        case 'upgrade_regen':
          if (prev.coins < action.cost || prev.regenLevel >= 5) return prev;
          next = {
            ...prev,
            coins: prev.coins - action.cost,
            regenLevel: prev.regenLevel + 1,
          };
          success = true;
          break;
        case 'topup_coins':
          next = { ...prev, coins: prev.coins + action.amount };
          success = true;
          break;
      }
      if (success) {
        if (action.kind === 'full_heal') soundEngine.playHeal();
        else if (action.kind === 'buy_bundle') soundEngine.playRewardClaim();
        else soundEngine.playCoin();
        scheduleCloudSync(next);
      }
      return next;
    });
    return success;
  };

  const handleClaimMission = (missionId: string) => {
    setPlayer((prev) => {
      const target = prev.dailyMissions.find((m) => m.id === missionId);
      if (!target || target.claimed || target.progress < target.target) return prev;
      soundEngine.playRewardClaim();
      const next: PlayerState = {
        ...prev,
        coins: prev.coins + target.rewardCoins,
        hints: prev.hints + target.rewardHints,
        dailyMissions: prev.dailyMissions.map((m) =>
          m.id === missionId ? { ...m, claimed: true } : m
        ),
      };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleClaimLoginStreak = () => {
    const today = getTodayDateKey();
    setPlayer((prev) => {
      if (prev.lastLoginClaimDate === today) return prev;
      const nextDay = prev.loginStreakDay >= 7 ? 1 : prev.loginStreakDay + 1;
      const reward = LOGIN_STREAK_REWARDS[nextDay - 1];
      if (!reward) return prev;
      soundEngine.playRewardClaim();
      const next: PlayerState = {
        ...prev,
        coins: prev.coins + reward.coins,
        hints: prev.hints + (reward.hints ?? 0),
        wands: prev.wands + (reward.wands ?? 0),
        bombs: prev.bombs + (reward.bombs ?? 0),
        scans: prev.scans + (reward.scans ?? 0),
        loginStreakDay: nextDay,
        lastLoginClaimDate: today,
        totalCheckInDays: (prev.totalCheckInDays || 0) + 1,
        totalCheckInCoins: (prev.totalCheckInCoins || 0) + reward.coins,
      };
      showToast(`Điểm danh Ngày ${nextDay} thành công! +${reward.coins} Xu`);
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleClaimIncomeMilestone = (levelsRequired: number) => {
    const today = getTodayDateKey();
    const spec = DAILY_INCOME_MILESTONES.find((m) => m.levelsRequired === levelsRequired);
    if (!spec) return;
    setPlayer((prev) => {
      const clearedToday = prev.dailyIncomeDate === today ? prev.dailyLevelsClearedToday || 0 : 0;
      const claimedToday = prev.dailyIncomeDate === today ? prev.claimedIncomeMilestones || [] : [];
      if (clearedToday < levelsRequired || claimedToday.includes(levelsRequired)) return prev;
      soundEngine.playRewardClaim();
      const next: PlayerState = {
        ...prev,
        coins: prev.coins + spec.coins,
        hints: prev.hints + (spec.hints ?? 0),
        wands: prev.wands + (spec.wands ?? 0),
        totalCheckInCoins: (prev.totalCheckInCoins || 0) + spec.coins,
        dailyIncomeDate: today,
        dailyLevelsClearedToday: clearedToday,
        claimedIncomeMilestones: [...claimedToday, levelsRequired].sort((a, b) => a - b),
      };
      showToast(`Nhận mốc thu nhập hôm nay! +${spec.coins} Xu`);
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleLuckySpinComplete = (slice: LuckySpinSlice, isFree: boolean) => {
    const today = getTodayDateKey();
    const spinCost = isFree ? 0 : 120;
    setPlayer((prev) => {
      if (isFree && prev.lastLuckySpinDate === today) return prev;
      if (!isFree && prev.coins < spinCost) return prev;
      soundEngine.playRewardClaim();
      const next: PlayerState = {
        ...prev,
        coins: prev.coins - spinCost + (slice.coins ?? 0),
        hints: prev.hints + (slice.hints ?? 0),
        wands: prev.wands + (slice.wands ?? 0),
        bombs: prev.bombs + (slice.bombs ?? 0),
        scans: prev.scans + (slice.scans ?? 0),
        lastLuckySpinDate: isFree ? today : prev.lastLuckySpinDate,
        totalCheckInCoins: (prev.totalCheckInCoins || 0) + (slice.coins ?? 0),
      };
      showToast(`Vòng Quay May Mắn: Trúng ${slice.label}!`);
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleClaimPassTier = (tierNumber: number) => {
    const spec = SEASON_PASS_TIERS.find((item) => item.tier === tierNumber);
    if (!spec) return;
    setPlayer((prev) => {
      if (prev.totalStars < spec.starsRequired || prev.claimedPassTiers.includes(tierNumber)) {
        return prev;
      }
      soundEngine.playRewardClaim();
      const next: PlayerState = {
        ...prev,
        coins: prev.coins + spec.coins,
        hints: prev.hints + (spec.hints ?? 0),
        wands: prev.wands + (spec.wands ?? 0),
        bombs: prev.bombs + (spec.bombs ?? 0),
        scans: prev.scans + (spec.scans ?? 0),
        claimedPassTiers: [...prev.claimedPassTiers, tierNumber].sort((a, b) => a - b),
      };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleClaimCmsGift = (post: CmsAnnouncement) => {
    if (post.giftCoins <= 0 && post.giftWands <= 0) return;
    setPlayer((prev) => {
      const existing = prev.claimedCmsPostIds || [];
      if (existing.includes(post.postId)) return prev;
      soundEngine.playRewardClaim();
      const next: PlayerState = {
        ...prev,
        coins: prev.coins + Math.max(0, post.giftCoins),
        wands: prev.wands + Math.max(0, post.giftWands),
        claimedCmsPostIds: [...existing, post.postId].slice(-100),
      };
      const rewardParts: string[] = [];
      if (post.giftCoins > 0) rewardParts.push(`+${post.giftCoins.toLocaleString()} Xu`);
      if (post.giftWands > 0) rewardParts.push(`+${post.giftWands} Đũa`);
      showToast(`Đã nhận quà: ${rewardParts.join(' · ')}`);
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleShareResult = async (level: number, stars: number, score: number, streak: number) => {
    soundEngine.playClick();
    const starText = '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
    const shareMsg = `${t.appName} · ${t.level} ${level} ${starText} · ${score.toLocaleString()} pts${
      streak >= 2 ? ` · 🔥${streak}` : ''
    }`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: t.appName,
          text: shareMsg,
          url: window.location.href,
        });
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${shareMsg}\n${window.location.href}`);
      showToast(t.shareCopied);
    } catch {
      showToast(shareMsg);
    }
  };

  const handleToggleReminders = async (): Promise<boolean> => {
    if (player.remindersEnabled) {
      setPlayer((p) => {
        const next = { ...p, remindersEnabled: false };
        scheduleCloudSync(next);
        return next;
      });
      showToast('Đã tắt thông báo nhắc chơi game');
      return false;
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      setPlayer((p) => {
        const next = { ...p, remindersEnabled: true };
        scheduleCloudSync(next);
        return next;
      });
      await dispatchGameNotification(
        t.appName,
        'Đã bật nhắc điểm danh hàng ngày & hồi đầy Tim!',
        'reminder-enabled'
      );
      showToast('Đã bật thông báo nhắc chơi game!');
      return true;
    }
    showToast('Trình duyệt chưa cấp quyền Thông báo. Vui lòng bật trong cài đặt trình duyệt.');
    return false;
  };

  const handleChangeReminderHour = (hour: number) => {
    soundEngine.playClick();
    setPlayer((p) => {
      const next = { ...p, reminderHour: hour };
      scheduleCloudSync(next);
      return next;
    });
    showToast(`Đã đặt giờ nhắc điểm danh lúc ${String(hour).padStart(2, '0')}:00`);
  };

  const handleToggleHeartFullNotify = () => {
    soundEngine.playClick();
    setPlayer((p) => {
      const next = { ...p, heartFullNotify: !(p.heartFullNotify ?? true) };
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleSendTestNotification = async (): Promise<boolean> => {
    const perm = await requestNotificationPermission();
    if (perm !== 'granted') {
      showToast('Vui lòng cho phép quyền Thông báo trên trình duyệt để nhận nhắc nhở.');
      return false;
    }
    const sent = await dispatchGameNotification(
      'Arrow Puzzle 3D · Kiểm tra thông báo',
      'Thông báo nhắc điểm danh nhận Xu & chơi game đã hoạt động mượt mà!',
      'test-notify'
    );
    if (sent) showToast('Đã gửi thông báo thử nghiệm!');
    return sent;
  };

  const grantDailyInviteBonusIfEligible = useCallback(() => {
    const today = getTodayDateKey();
    try {
      if (localStorage.getItem('ap3d_invite_bonus_date') === today) return false;
      localStorage.setItem('ap3d_invite_bonus_date', today);
    } catch {
      return false;
    }
    soundEngine.playCoin();
    setPlayer((p) => {
      const next = { ...p, coins: p.coins + 100 };
      scheduleCloudSync(next);
      return next;
    });
    showToast(tRef.current.inviteBonusToast);
    return true;
  }, [scheduleCloudSync, showToast]);

  const handleChallengeFriend = async (level: number, seed: number) => {
    soundEngine.playClick();
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const challengeUrl = `${baseUrl}?challenge=${level}-${seed}`;
    const shareText = `${t.appName} · ${t.level} ${level} — ${t.challengeFriend}!`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: t.appName, text: shareText, url: challengeUrl });
        grantDailyInviteBonusIfEligible();
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(challengeUrl);
      if (!grantDailyInviteBonusIfEligible()) {
        showToast(t.inviteLinkCopied);
      }
    } catch {
      showToast(challengeUrl);
    }
  };

  const handleCopyInviteLink = async (roomCode?: string) => {
    soundEngine.playClick();
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const inviteUrl = roomCode
      ? `${baseUrl}?room=${encodeURIComponent(roomCode)}`
      : `${baseUrl}?challenge=${currentPuzzle.level}-${currentPuzzle.seed}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: t.appName,
          text: `${t.inviteFriendsTitle} — ${t.appName}`,
          url: inviteUrl,
        });
        grantDailyInviteBonusIfEligible();
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      if (!grantDailyInviteBonusIfEligible()) {
        showToast(t.inviteLinkCopied);
      }
    } catch {
      showToast(inviteUrl);
    }
  };

  const handleSendCheer = (emoji: string) => {
    soundEngine.playClick();
    const key = Date.now();
    setCheerBubble({ text: `${t.pvpYou}: ${emoji}`, key });
    window.setTimeout(() => {
      setCheerBubble((prev) => (prev && prev.key === key ? null : prev));
    }, 1500);
    // In Ghost Rival duels, the rival playfully responds!
    if (!activePvPMatch && ghostProgress !== null) {
      const replies = ['😎', '⚡', '🔥', '👏'];
      const reply = replies[Math.floor(Math.random() * replies.length)];
      window.setTimeout(() => {
        const rKey = Date.now() + 1;
        setCheerBubble({ text: `Ghost Rival: ${reply}`, key: rKey });
        window.setTimeout(() => {
          setCheerBubble((prev) => (prev && prev.key === rKey ? null : prev));
        }, 1400);
      }, 780);
    }
  };

  // --- PvP Handlers ---
  const handleCreatePvPRoom = async (tier: ArenaTierSpec) => {
    if (!authUser) return;
    setActiveArenaTier(tier);
    const difficulty = tier.level;
    const seed = Math.floor(Math.random() * 900_000_000) + 1000;
    const preview = generatePuzzleLevel(difficulty, seed);
    try {
      const match = await createPvPMatch(
        authUser.uid,
        player.displayName,
        difficulty,
        seed,
        preview.arrows.length
      );
      setActivePvPMatch(match);
      soundEngine.playClick();
    } catch (err) {
      console.error('Create room error:', err);
    }
  };

  const handleJoinPvPRoom = async (code: string): Promise<boolean> => {
    if (!authUser) return false;
    try {
      const joined = await joinPvPMatch(code, authUser.uid, player.displayName);
      if (!joined) return false;
      setActivePvPMatch(joined);
      setActiveArenaTier(getArenaTierByLevel(joined.levelDifficulty));
      setActiveModal(null);
      const pvpLvl = generatePuzzleLevel(joined.levelDifficulty, joined.seed);
      loadPuzzleIntoEngine(pvpLvl, 'pvp', null);
      soundEngine.playVictory();
      return true;
    } catch (err) {
      console.error('Join room error:', err);
      return false;
    }
  };

  const handleCancelWaitingRoom = async () => {
    if (!activePvPMatch) return;
    try {
      await cancelWaitingPvPMatch(activePvPMatch.matchId);
    } catch {
      // Ignore
    }
    setActivePvPMatch(null);
  };

  const handleStartGhostDuel = (tier: ArenaTierSpec) => {
    setActivePvPMatch(null);
    setActiveArenaTier(tier);
    setActiveModal(null);
    const seed = Math.floor(Math.random() * 900_000_000) + 1000;
    const lvl = generatePuzzleLevel(tier.level, seed);
    setGhostProgress(0);
    loadPuzzleIntoEngine(lvl, 'pvp', null);
    soundEngine.playClick();
  };

  const handleLeavePvP = () => {
    setActivePvPMatch(null);
    setGhostProgress(null);
    setOverlay(null);
    const lvl = generatePuzzleLevel(player.currentLevel);
    loadPuzzleIntoEngine(lvl, 'endless', null);
  };

  // --- Auth & Backup Handlers ---
  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      soundEngine.playCoin();
      showToast(t.cloudSynced);
    } catch (err) {
      console.error('Sign-in cancelled or failed:', err);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAuthUser(null);
    setIsAdmin(false);
    setAccountBanInfo(null);
    if (activeModal === 'admin') setActiveModal(null);
    setPlayer((p) => ({ ...p, uid: 'local-player' }));
  };

  const handleManualSync = async () => {
    if (!authUser || !isOnline) return;
    setSyncing(true);
    try {
      const now = Date.now();
      const updated: PlayerState = {
        ...player,
        lastActivePlatform: detectCurrentPlatform(),
        lastSyncedAtMs: now,
        localUpdatedAt: now,
      };
      setPlayer(updated);
      await syncCloudProfile(authUser.uid, updated);
      showToast(t.cloudSynced);
    } catch (err) {
      console.error('Manual sync error:', err);
    } finally {
      setSyncing(false);
    }
  };

  const handleImportJson = (text: string): boolean => {
    const parsed = parseBackupJSON(text, authUser?.uid || 'local-player');
    if (!parsed) return false;
    setPlayer(parsed);
    scheduleCloudSync(parsed);
    const lvl = generatePuzzleLevel(parsed.currentLevel);
    loadPuzzleIntoEngine(lvl, 'endless', null);
    return true;
  };

  const todayKey = getTodayDateKey();
  const canClaimLoginToday = player.lastLoginClaimDate !== todayKey;
  const canFreeSpinToday = player.lastLuckySpinDate !== todayKey;
  const dailyClearedToday =
    player.dailyIncomeDate === todayKey ? player.dailyLevelsClearedToday || 0 : 0;
  const claimedMilestonesToday =
    player.dailyIncomeDate === todayKey ? player.claimedIncomeMilestones || [] : [];

  const unclaimedMissionsCount = useMemo(() => {
    const missionsCount = player.dailyMissions.filter(
      (m) => !m.claimed && m.progress >= m.target
    ).length;
    const passCount = SEASON_PASS_TIERS.filter(
      (tier) =>
        player.totalStars >= tier.starsRequired && !player.claimedPassTiers.includes(tier.tier)
    ).length;
    const incomeMilestoneCount = DAILY_INCOME_MILESTONES.filter(
      (ms) =>
        dailyClearedToday >= ms.levelsRequired &&
        !claimedMilestonesToday.includes(ms.levelsRequired)
    ).length;
    return (
      missionsCount +
      passCount +
      incomeMilestoneCount +
      (canClaimLoginToday ? 1 : 0) +
      (canFreeSpinToday ? 1 : 0)
    );
  }, [
    player.dailyMissions,
    player.totalStars,
    player.claimedPassTiers,
    dailyClearedToday,
    claimedMilestonesToday,
    canClaimLoginToday,
    canFreeSpinToday,
  ]);

  const unclaimedNewsCount = useMemo(() => {
    const claimed = new Set(player.claimedCmsPostIds || []);
    return cmsAnnouncements.filter(
      (post) => (post.giftCoins > 0 || post.giftWands > 0) && !claimed.has(post.postId)
    ).length;
  }, [cmsAnnouncements, player.claimedCmsPostIds]);

  // Detect first unseen mechanic present on the current active puzzle for the 3-second micro-tutorial toast
  const activeMechanicTutorial: MechanicTutorialId | null = useMemo(() => {
    if (overlay || activeModal || mode === 'pvp') return null;
    const seen = new Set(player.seenMechanics || []);
    const candidates: MechanicTutorialId[] = [];
    if (currentPuzzle.arrows.some((a) => a.kind === 'dual')) candidates.push('dual');
    if (currentPuzzle.arrows.some((a) => a.kind === 'triple')) candidates.push('triple');
    if (currentPuzzle.obstacles.some((o) => o.type === 'redirect')) candidates.push('redirect');
    if (currentPuzzle.obstacles.some((o) => o.type === 'spinner')) candidates.push('spinner');
    if (currentPuzzle.obstacles.some((o) => o.type === 'reflect')) candidates.push('reflect');
    if (currentPuzzle.obstacles.some((o) => o.type === 'portal')) candidates.push('portal');
    if (currentPuzzle.obstacles.some((o) => o.type === 'stop')) candidates.push('stop');
    if (currentPuzzle.edgeRails.some((r) => r.mode !== 'face')) candidates.push('edgeRail');
    if (currentPuzzle.edgeRails.some((r) => r.mode === 'face')) candidates.push('faceRail');
    if (currentPuzzle.arrows.some((a) => (a.frozenLayers ?? 0) > 0)) candidates.push('frozen');
    if (currentPuzzle.arrows.some((a) => a.keyRole === 'locked')) candidates.push('keyLock');
    return candidates.find((c) => !seen.has(c)) ?? null;
  }, [overlay, activeModal, mode, currentPuzzle, player.seenMechanics]);

  const dailyCompletedToday = player.dailyCubeCompletedDate === getTodayDateKey();

  return (
    <ErrorBoundary>
      <div className="relative h-dvh w-screen overflow-hidden bg-[#F2F5FA] dark:bg-[#0D1117]">
        {/* Isolated Full-Viewport WebGL 3D Canvas Container */}
        <div
          ref={canvasMountRef}
          className="fixed inset-0 h-full w-full"
          aria-label="Arrow Puzzle 3D Interactive Board"
        />

        {/* WebGL Fallback Card if Context Lost */}
        {webglLost && (
          <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/70 p-6">
            <div className="rounded-xl bg-white dark:bg-[#161B22] p-6 text-center shadow-lg">
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                3D Graphics Context Interrupted
              </p>
              <button
                onClick={() => window.location.reload()}
                className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Reload
              </button>
            </div>
          </div>
        )}

        {/* Minimal Single-Row Top HUD */}
        <TopHud
          t={t}
          level={currentPuzzle.level}
          shapeName={currentPuzzle.shapeName}
          difficulty={currentPuzzle.difficulty}
          mode={mode}
          blocksRemaining={blocksRemaining}
          totalBlocks={currentPuzzle.arrows.length}
          score={stageScore}
          combo={combo}
          winStreak={player.winStreak}
          hearts={player.hearts}
          maxHearts={player.maxHearts}
          regenCountdownText={regenCountdownText}
          coins={player.coins}
          timeRemainingSec={timeRemainingSec}
          isOnline={isOnline}
          isSignedIn={!!authUser}
          isAdmin={isAdmin}
          unclaimedMissionsCount={unclaimedMissionsCount}
          unclaimedNewsCount={unclaimedNewsCount}
          cmsConfig={cmsConfig}
          activePvPMatch={activePvPMatch}
          ghostProgress={ghostProgress}
          currentUid={player.uid}
          musicStyle={player.musicStyle || (player.musicEnabled ? 'upbeat' : 'off')}
          onCycleMusicStyle={handleCycleMusicStyle}
          onOpenLevels={() => {
            soundEngine.playClick();
            setActiveModal('levels');
          }}
          onOpenEditor={() => {
            soundEngine.playClick();
            setActiveModal('editor');
          }}
          onOpenShop={() => {
            soundEngine.playClick();
            setActiveModal('shop');
          }}
          onOpenLeaderboard={() => {
            soundEngine.playClick();
            setActiveModal('leaderboard');
          }}
          onOpenMissions={() => {
            soundEngine.playClick();
            setActiveModal('missions');
          }}
          onOpenPvP={() => {
            soundEngine.playClick();
            setActiveModal('pvp');
          }}
          onOpenNews={() => {
            soundEngine.playClick();
            setActiveModal('news');
          }}
          onOpenAdmin={
            isAdmin
              ? () => {
                  soundEngine.playClick();
                  setActiveModal('admin');
                }
              : undefined
          }
          onSignIn={handleSignIn}
          onOpenSettings={() => {
            soundEngine.playClick();
            setActiveModal('settings');
          }}
          onSendCheer={mode === 'pvp' ? handleSendCheer : undefined}
        />

        {/* Floating PvP Cheer Emote Reaction */}
        {cheerBubble && (
          <div
            key={cheerBubble.key}
            className="pointer-events-none fixed top-[calc(5.8rem+env(safe-area-inset-top))] sm:top-28 left-1/2 z-30 -translate-x-1/2 max-w-[90vw] truncate rounded-full border border-cyan-400/50 bg-[#161B22]/90 px-4 py-1.5 text-xs sm:text-sm font-bold text-white shadow-lg whitespace-nowrap"
          >
            {cheerBubble.text}
          </div>
        )}

        {/* 5x Chain-Reaction Super-Magnet Banner */}
        {magnetBanner && (
          <div
            key={magnetBanner.key}
            className="pointer-events-none fixed top-[calc(5.8rem+env(safe-area-inset-top))] sm:top-28 left-1/2 z-30 -translate-x-1/2 max-w-[92vw] truncate rounded-full border border-cyan-400/70 bg-gradient-to-r from-cyan-500 via-sky-500 to-amber-400 px-3.5 py-1 text-[11px] sm:text-xs font-extrabold tracking-wide text-slate-950 shadow-lg whitespace-nowrap"
          >
            ⚡ {t.magnetChainBanner}
          </div>
        )}

        {/* Subtle Floating Combo / Fever x2 Callout */}
        {comboBanner && (
          <div
            key={comboBanner.key}
            className={`pointer-events-none fixed top-[calc(3.9rem+env(safe-area-inset-top))] sm:top-20 left-1/2 z-20 -translate-x-1/2 max-w-[90vw] truncate rounded-full border px-3.5 py-1 text-[11px] sm:text-xs font-extrabold tracking-wide shadow-md whitespace-nowrap ${
              comboBanner.isFever
                ? 'border-amber-400/70 bg-amber-500/95 text-slate-950'
                : 'border-fuchsia-400/40 bg-[#161B22]/90 text-amber-300'
            }`}
          >
            {comboBanner.isFever
              ? `${t.feverModeLabel} · ${comboBanner.combo}x · +${comboBanner.points}`
              : `${comboBanner.combo}x ${t.combo} · +${comboBanner.points}`}
          </div>
        )}

        {/* Non-intrusive Offline Connectivity Notice */}
        {!isOnline && (
          <div className="fixed top-[calc(3.9rem+env(safe-area-inset-top))] sm:top-20 left-1/2 z-20 -translate-x-1/2 max-w-[92vw] flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/90 px-3 py-1.5 text-[11px] sm:text-xs font-medium text-amber-800 dark:text-amber-200 shadow-sm whitespace-nowrap">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.offlineBanner}</span>
          </div>
        )}

        {/* Transient Toast */}
        {toast && (
          <div className="pointer-events-none fixed top-[calc(3.9rem+env(safe-area-inset-top))] sm:top-20 left-1/2 sm:left-auto sm:right-6 z-30 -translate-x-1/2 sm:translate-x-0 max-w-[90vw] truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-md">
            {toast}
          </div>
        )}

        {/* First-Encounter Mechanic Micro-Tutorial */}
        {activeMechanicTutorial && (
          <MechanicTutorialToast
            t={t}
            mechanic={activeMechanicTutorial}
            onDismiss={() => {
              soundEngine.playClick();
              setPlayer((p) => ({
                ...p,
                seenMechanics: Array.from(
                  new Set<MechanicTutorialId>([...(p.seenMechanics || []), activeMechanicTutorial])
                ),
              }));
            }}
          />
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
        <BottomDock
          t={t}
          collapsed={dockCollapsed}
          onToggleCollapse={() => {
            soundEngine.playClick();
            setDockCollapsed((v) => !v);
          }}
          mode={mode}
          dailyCompletedToday={dailyCompletedToday}
          onSelectMode={handleSelectMode}
          hints={player.hints}
          bombs={player.bombs}
          scans={player.scans}
          wands={player.wands}
          canUndo={canUndo}
          bombArmed={bombArmed}
          onUseHint={handleUseHint}
          onUseWand={handleUseWand}
          onUndo={handleUndo}
          onToggleBomb={handleToggleBomb}
          onUseScan={handleUseScan}
          onZoomIn={() => {
            soundEngine.playClick();
            engineRef.current?.zoomCamera(0.82);
          }}
          onZoomOut={() => {
            soundEngine.playClick();
            engineRef.current?.zoomCamera(1.24);
          }}
          onResetCamera={() => {
            soundEngine.playClick();
            engineRef.current?.resetCamera();
          }}
        />

        {/* Level Briefing / Complete / Out of Hearts / Time's Up / PvP Result Overlays */}
        <LevelOverlay
          t={t}
          overlay={overlay}
          coins={player.coins}
          onStartLevel={() => {
            soundEngine.unlockAudio();
            soundEngine.playLevelStart();
            setOverlay(null);
          }}
          onNextLevel={handleNextLevel}
          onReplay={handleReplayLevel}
          onRefillHearts={() => handleShopAction({ kind: 'full_heal', cost: 120 })}
          onOpenShop={() => setActiveModal('shop')}
          onLeavePvP={handleLeavePvP}
          onShareResult={handleShareResult}
          onChallengeFriend={handleChallengeFriend}
        />

        {/* Modals */}
        {activeModal === 'levels' && (
          <LevelSelectModal
            t={t}
            currentLevel={currentPuzzle.level}
            highestLevel={player.highestLevel}
            unlockedLevels={player.unlockedLevels}
            completedLevels={player.completedLevels}
            levelStars={player.levelStars}
            totalStars={player.totalStars}
            coins={player.coins}
            onSelectLevel={handleSelectLevel}
            onUnlockLevel={handleUnlockLevel}
            onOpenShop={() => setActiveModal('shop')}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'editor' && (
          <CubeEditorModal
            t={t}
            onPlayCustom={handlePlayCustomCube}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'shop' && (
          <ShopModal
            t={t}
            player={player}
            onAction={handleShopAction}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'leaderboard' && (
          <LeaderboardModal
            t={t}
            player={player}
            isSignedIn={!!authUser}
            onSignIn={handleSignIn}
            onAddFriend={(friendUid) => {
              setPlayer((p) => {
                if (p.friendIds.includes(friendUid)) return p;
                const next = { ...p, friendIds: [...p.friendIds, friendUid].slice(0, 50) };
                scheduleCloudSync(next);
                return next;
              });
            }}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'pvp' && (
          <PvPModal
            t={t}
            isSignedIn={!!authUser}
            isOnline={isOnline}
            waitingMatch={activePvPMatch?.status === 'waiting' ? activePvPMatch : null}
            initialRoomCode={invitedRoomCode}
            onSignIn={handleSignIn}
            onCreateRoom={handleCreatePvPRoom}
            onJoinRoom={handleJoinPvPRoom}
            onCancelWaitingRoom={handleCancelWaitingRoom}
            onStartGhostDuel={handleStartGhostDuel}
            onCopyInviteLink={handleCopyInviteLink}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'missions' && (
          <MissionsModal
            t={t}
            missions={player.dailyMissions}
            coins={player.coins}
            remindersEnabled={player.remindersEnabled}
            reminderHour={player.reminderHour ?? 19}
            heartFullNotify={player.heartFullNotify ?? true}
            loginStreakDay={player.loginStreakDay}
            canClaimLoginToday={canClaimLoginToday}
            totalCheckInDays={player.totalCheckInDays || 0}
            totalCheckInCoins={player.totalCheckInCoins || 0}
            dailyLevelsClearedToday={dailyClearedToday}
            claimedIncomeMilestones={claimedMilestonesToday}
            canFreeSpinToday={canFreeSpinToday}
            totalStars={player.totalStars}
            claimedPassTiers={player.claimedPassTiers}
            onClaimMission={handleClaimMission}
            onClaimLoginStreak={handleClaimLoginStreak}
            onClaimIncomeMilestone={handleClaimIncomeMilestone}
            onLuckySpinComplete={handleLuckySpinComplete}
            onClaimPassTier={handleClaimPassTier}
            onToggleReminders={handleToggleReminders}
            onChangeReminderHour={handleChangeReminderHour}
            onToggleHeartFullNotify={handleToggleHeartFullNotify}
            onSendTestNotification={handleSendTestNotification}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'news' && (
          <NewsInboxModal
            announcements={cmsAnnouncements}
            featuredCubes={cmsFeaturedCubes}
            claimedPostIds={player.claimedCmsPostIds || []}
            onClaimGift={handleClaimCmsGift}
            onPlayFeaturedCube={(cfg) => {
              setActiveModal(null);
              handlePlayCustomCube(cfg);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'admin' && isAdmin && authUser && (
          <AdminCmsModal
            currentAdminUid={authUser.uid}
            currentAdminName={player.displayName || authUser.displayName || 'Admin'}
            liveCmsConfig={cmsConfig}
            onPlayFeaturedCube={(cfg) => {
              setActiveModal(null);
              handlePlayCustomCube(cfg);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal === 'settings' && (
          <SettingsModal
            t={t}
            player={player}
            isSignedIn={!!authUser}
            isAdmin={isAdmin}
            isOnline={isOnline}
            syncing={syncing}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSyncNow={handleManualSync}
            onOpenAdmin={
              isAdmin
                ? () => {
                    soundEngine.playClick();
                    setActiveModal('admin');
                  }
                : undefined
            }
            onUpdateDisplayName={(name) => {
              setPlayer((p) => {
                const next = { ...p, displayName: name };
                scheduleCloudSync(next);
                return next;
              });
            }}
            onChangeLanguage={(lang: Language) => {
              setPlayer((p) => {
                const next = { ...p, language: lang };
                scheduleCloudSync(next);
                return next;
              });
            }}
            onChangeTheme={(theme: ThemeMode) => {
              setPlayer((p) => {
                const next = { ...p, theme };
                scheduleCloudSync(next);
                return next;
              });
            }}
            onChangeCubeOpacity={(cubeOpacityMode: CubeOpacityMode) => {
              soundEngine.playClick();
              setPlayer((p) => {
                const next = { ...p, cubeOpacityMode };
                scheduleCloudSync(next);
                return next;
              });
            }}
            onToggleReminders={handleToggleReminders}
            onSendTestNotification={handleSendTestNotification}
            onToggleSound={() => setPlayer((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
            onCycleMusicStyle={handleCycleMusicStyle}
            onToggleHaptics={() => setPlayer((p) => ({ ...p, hapticsEnabled: !p.hapticsEnabled }))}
            onExportJson={() => exportBackupJSON(player)}
            onExportCsv={() => exportStatsCSV(player)}
            onImportJson={handleImportJson}
            onClose={() => setActiveModal(null)}
          />
        )}

        {/* Maintenance Mode Gate (Admins bypass automatically; Sign-In provided so Admin can authenticate) */}
        {cmsConfig.maintenanceMode && !isAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
            <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-white dark:bg-[#161B22] p-6 text-center shadow-2xl space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400">
                <Wrench className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  Hệ thống đang bảo trì
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {cmsConfig.maintenanceMessage ||
                    'Máy chủ Arrow Puzzle 3D đang được nâng cấp. Vui lòng quay lại sau ít phút!'}
                </p>
              </div>
              {!authUser && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={!isOnline}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Đăng nhập Quản trị viên</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Account Banned Overlay (Non-admins only) */}
        {accountBanInfo?.banned && !isAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4">
            <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-white dark:bg-[#161B22] p-6 text-center shadow-2xl space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  Tài khoản đã bị tạm khóa
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {accountBanInfo.reason ||
                    'Tài khoản của bạn đã bị quản trị viên tạm khóa quyền truy cập.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Đăng xuất tài khoản</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
