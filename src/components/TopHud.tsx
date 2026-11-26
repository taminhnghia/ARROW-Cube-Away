import React from 'react';
import {
  Coins,
  Heart,
  Trophy,
  ShoppingBag,
  Settings,
  Target,
  Swords,
  Timer,
  Cloud,
  CloudOff,
  Music,
  Headphones,
  LayoutGrid,
  ChevronDown,
  Flame,
  Leaf,
  PenTool,
} from 'lucide-react';
import { Translations } from '../i18n/translations';
import { GameMode, MusicStyle, PvPMatch } from '../types/game';

interface TopHudProps {
  t: Translations;
  level: number;
  shapeName: string;
  difficulty: string;
  mode: GameMode;
  blocksRemaining: number;
  totalBlocks: number;
  score: number;
  combo: number;
  winStreak: number;
  hearts: number;
  maxHearts: number;
  regenCountdownText: string | null;
  coins: number;
  timeRemainingSec: number | null;
  isOnline: boolean;
  isSignedIn: boolean;
  unclaimedMissionsCount: number;
  activePvPMatch: PvPMatch | null;
  ghostProgress: number | null;
  currentUid: string;
  musicStyle: MusicStyle;
  onCycleMusicStyle: () => void;
  onOpenLevels: () => void;
  onOpenEditor: () => void;
  onOpenShop: () => void;
  onOpenLeaderboard: () => void;
  onOpenMissions: () => void;
  onOpenPvP: () => void;
  onOpenSettings: () => void;
  onSendCheer?: (emoji: string) => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  t,
  level,
  shapeName,
  difficulty,
  mode,
  blocksRemaining,
  totalBlocks,
  score,
  combo,
  winStreak,
  hearts,
  maxHearts,
  regenCountdownText,
  coins,
  timeRemainingSec,
  isOnline,
  isSignedIn,
  unclaimedMissionsCount,
  activePvPMatch,
  ghostProgress,
  currentUid,
  musicStyle,
  onCycleMusicStyle,
  onOpenLevels,
  onOpenEditor,
  onOpenShop,
  onOpenLeaderboard,
  onOpenMissions,
  onOpenPvP,
  onOpenSettings,
  onSendCheer,
}) => {
  const clearedCount = Math.max(0, totalBlocks - blocksRemaining);
  const progressPct = totalBlocks > 0 ? Math.round((clearedCount / totalBlocks) * 100) : 0;

  // PvP opponent progress calculation
  let rivalName = t.pvpOpponent;
  let rivalPct = 0;
  const showPvPBar = mode === 'pvp' && (activePvPMatch || ghostProgress !== null);
  if (activePvPMatch) {
    const isHost = activePvPMatch.hostId === currentUid;
    rivalName = isHost ? activePvPMatch.guestName || t.pvpOpponent : activePvPMatch.hostName;
    const rivalCleared = isHost ? activePvPMatch.guestProgress : activePvPMatch.hostProgress;
    rivalPct = activePvPMatch.totalBlocks > 0 ? Math.round((rivalCleared / activePvPMatch.totalBlocks) * 100) : 0;
  } else if (ghostProgress !== null) {
    rivalName = 'Ghost Rival';
    rivalPct = totalBlocks > 0 ? Math.round((ghostProgress / totalBlocks) * 100) : 0;
  }

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const musicLabel =
    musicStyle === 'upbeat' ? t.musicUpbeat : musicStyle === 'chill' ? t.musicChill : t.musicOff;

  const difficultyLabel =
    difficulty === 'Easy'
      ? t.difficultyEasy
      : difficulty === 'Normal'
      ? t.difficultyNormal
      : difficulty === 'Hard'
      ? t.difficultyHard
      : difficulty === 'Master'
      ? t.difficultyMaster
      : difficulty === 'Legend'
      ? t.difficultyLegend
      : difficulty;

  const difficultyColorClass =
    difficulty === 'Easy'
      ? 'text-emerald-600 dark:text-emerald-400'
      : difficulty === 'Normal'
      ? 'text-sky-600 dark:text-sky-400'
      : difficulty === 'Hard'
      ? 'text-violet-600 dark:text-violet-400'
      : difficulty === 'Master'
      ? 'text-fuchsia-600 dark:text-fuchsia-400'
      : 'text-amber-600 dark:text-amber-400';

  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 px-4 pt-3 sm:px-6 sm:pt-4">
      <div className="pointer-events-auto relative mx-auto flex max-w-6xl items-center justify-between gap-4 overflow-hidden rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#161B22]/95 px-4 py-2.5 shadow-sm">
        {/* Razor-thin glowing completion progress bar along bottom edge */}
        <div
          className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-400 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />

        {/* Zone 1: Brand & Clickable Level Selector Trigger */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            {t.appName}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
          <button
            onClick={onOpenLevels}
            title={t.levelsTitle}
            className="hidden sm:flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="font-semibold text-slate-900 dark:text-slate-200 font-mono-tabular">
              {level === 0 ? t.customCubeLabel : `${t.level} ${level}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${difficultyColorClass}`}>{difficultyLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="max-w-28 truncate">{shapeName}</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>

        {/* Zone 2: Core Gameplay Telemetry (Remaining Arrows, Hearts/Zen, Coins, Timed Clock, Combo) */}
        <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm font-medium">
          {/* Prominent Total Remaining Arrows Counter (always visible on mobile & desktop!) */}
          <div
            title={`${t.arrowsCountLabel}: ${blocksRemaining} / ${totalBlocks}`}
            className="flex items-center gap-1 rounded-lg border border-fuchsia-200/90 dark:border-fuchsia-800/70 bg-fuchsia-50 dark:bg-fuchsia-950/50 px-2 py-0.5 font-mono-tabular text-xs font-bold text-fuchsia-700 dark:text-fuchsia-300 whitespace-nowrap shrink-0"
          >
            <span aria-hidden="true">↗</span>
            <span>{blocksRemaining}</span>
            <span className="text-[11px] font-semibold text-fuchsia-500/80 dark:text-fuchsia-400/75">
              /{totalBlocks}
            </span>
          </div>

          {/* Hearts or Zen Chill ∞ Badge */}
          {mode === 'zen' ? (
            <div
              title={t.zenActiveTip}
              className="flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0"
            >
              <Leaf className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t.zenBadge}</span>
            </div>
          ) : (
            <button
              onClick={onOpenShop}
              title={regenCountdownText ? `${t.regenIn} ${regenCountdownText}` : t.fullHearts}
              className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Heart className="h-4 w-4 text-rose-500 fill-rose-500" />
              <span className="font-mono-tabular font-semibold">
                {hearts}/{maxHearts}
              </span>
              {regenCountdownText && (
                <span className="hidden md:inline font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  ({regenCountdownText})
                </span>
              )}
            </button>
          )}

          {/* Coins */}
          <button
            onClick={onOpenShop}
            className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:text-amber-600 dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Coins className="h-4 w-4 text-amber-500" />
            <span className="font-mono-tabular font-semibold">{coins.toLocaleString()}</span>
          </button>

          {/* Timed Countdown */}
          {mode === 'timed' && timeRemainingSec !== null && (
            <div
              className={`flex items-center gap-1.5 font-mono-tabular font-bold whitespace-nowrap shrink-0 ${
                timeRemainingSec <= 10
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              <Timer className="h-4 w-4" />
              <span>{formatTimer(timeRemainingSec)}</span>
            </div>
          )}

          {/* Win Streak indicator when >= 2 */}
          {winStreak >= 2 && (
            <div
              title={t.winStreakLabel}
              className="hidden sm:flex items-center gap-1 font-mono-tabular text-xs font-bold text-orange-600 dark:text-orange-400 whitespace-nowrap shrink-0"
            >
              <Flame className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
              <span>{winStreak}</span>
            </div>
          )}

          {/* Score & Combo / Fever x2 */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <span className="font-mono-tabular text-slate-800 dark:text-slate-200 font-semibold">
              {score.toLocaleString()} pts
            </span>
            {combo >= 6 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-extrabold text-amber-500 dark:text-amber-400">
                  {t.feverModeLabel}
                </span>
              </>
            ) : combo >= 2 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-bold text-blue-600 dark:text-blue-400">
                  {combo}x {t.combo}
                </span>
              </>
            ) : null}
          </div>
        </div>

        {/* Zone 3: Navigation Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={onOpenLevels}
            aria-label={t.selectLevel}
            title={t.levelsTitle}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenEditor}
            aria-label={t.cubeEditor}
            title={t.cubeEditor}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 transition-colors cursor-pointer"
          >
            <PenTool className="h-4 w-4" />
          </button>

          <button
            onClick={onCycleMusicStyle}
            aria-label={musicLabel}
            title={musicLabel}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              musicStyle === 'upbeat'
                ? 'text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-50 dark:bg-fuchsia-950/40 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900/50'
                : musicStyle === 'chill'
                ? 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/40 hover:bg-cyan-100 dark:hover:bg-cyan-900/50'
                : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {musicStyle === 'chill' ? <Headphones className="h-4 w-4" /> : <Music className="h-4 w-4" />}
          </button>

          <button
            onClick={onOpenMissions}
            aria-label={t.missions}
            title={t.missions}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Target className="h-4 w-4" />
            {unclaimedMissionsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 font-mono-tabular text-[10px] font-bold text-white">
                {unclaimedMissionsCount}
              </span>
            )}
          </button>

          <button
            onClick={onOpenPvP}
            aria-label={t.pvpArena}
            title={t.pvpArena}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              mode === 'pvp'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Swords className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenLeaderboard}
            aria-label={t.leaderboard}
            title={t.leaderboard}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Trophy className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenShop}
            aria-label={t.shop}
            title={t.shop}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenSettings}
            aria-label={t.settings}
            title={t.settings}
            className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isOnline && isSignedIn ? (
              <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : !isOnline ? (
              <CloudOff className="h-4 w-4 text-amber-500" />
            ) : (
              <Settings className="h-4 w-4" />
            )}
            <span className="hidden md:inline whitespace-nowrap">{t.settings}</span>
          </button>
        </div>
      </div>

      {/* Compact mobile progress strip & live PvP Duel Progress Bar */}
      <div className="mx-auto mt-2 flex max-w-6xl flex-col gap-1.5">
        {showPvPBar && (
          <div className="pointer-events-auto rounded-lg border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#161B22]/95 px-4 py-2 shadow-sm">
            <div className="flex items-center justify-between gap-4 text-xs font-medium">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                  {t.pvpYou}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-slate-700 dark:text-slate-300 w-9 text-right">
                  {progressPct}%
                </span>
              </div>

              <span className="text-slate-400 font-display font-bold text-[11px]">VS</span>

              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="font-mono-tabular text-slate-700 dark:text-slate-300 w-9">
                  {rivalPct}%
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-rose-500 transition-all duration-200"
                    style={{ width: `${rivalPct}%` }}
                  />
                </div>
                <span className="font-semibold text-rose-600 dark:text-rose-400 truncate max-w-24 text-right">
                  {rivalName}
                </span>
              </div>

              {onSendCheer && (
                <div className="hidden sm:flex items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-3">
                  {['🔥', '⚡', '👏', '😎'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onSendCheer(emoji)}
                      className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-110 transition-transform text-sm cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile-only concise clickable stage line */}
        <button
          onClick={onOpenLevels}
          className="pointer-events-auto flex sm:hidden items-center justify-between px-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
        >
          <span className="font-semibold text-slate-900 dark:text-slate-200 font-mono-tabular flex items-center gap-1">
            {level === 0 ? t.customCubeLabel : `${t.level} ${level}`} ·{' '}
            <span className={difficultyColorClass}>{difficultyLabel}</span> · {shapeName}
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </span>
          <span className="font-mono-tabular font-semibold text-fuchsia-600 dark:text-fuchsia-400">
            ↗ {blocksRemaining}/{totalBlocks}
          </span>
        </button>
      </div>
    </header>
  );
};
