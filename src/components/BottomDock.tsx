import React from 'react';
import {
  Lightbulb,
  Flame,
  ScanEye,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Infinity as InfinityIcon,
  Timer,
  Swords,
  CalendarDays,
  Sparkles,
  Undo2,
  Check,
  Leaf,
} from 'lucide-react';
import { Translations } from '../i18n/translations';
import { GameMode } from '../types/game';

interface BottomDockProps {
  t: Translations;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mode: GameMode;
  dailyCompletedToday: boolean;
  onSelectMode: (mode: GameMode) => void;
  hints: number;
  bombs: number;
  scans: number;
  wands: number;
  canUndo: boolean;
  bombArmed: boolean;
  onUseHint: () => void;
  onUseWand: () => void;
  onUndo: () => void;
  onToggleBomb: () => void;
  onUseScan: () => void;
  onResetCamera: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  t,
  collapsed,
  onToggleCollapse,
  mode,
  dailyCompletedToday,
  onSelectMode,
  hints,
  bombs,
  scans,
  wands,
  canUndo,
  bombArmed,
  onUseHint,
  onUseWand,
  onUndo,
  onToggleBomb,
  onUseScan,
  onResetCamera,
}) => {
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[min(980px,96vw)] -translate-x-1/2 flex-col items-center">
      {/* Contextual concise 1-line helper above dock */}
      {!collapsed && (
        <p
          className={`mb-2 text-center text-xs font-medium tracking-tight ${
            bombArmed
              ? 'text-orange-600 dark:text-orange-400 font-semibold'
              : mode === 'zen'
              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {bombArmed ? t.bombArmedTip : mode === 'zen' ? t.zenActiveTip : t.dragOrTapTip}
        </p>
      )}

      {/* Collapse / Expand toggle handle (Zen Mode) */}
      <button
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-lg border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#161B22]/95 px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            <span>{t.showControls}</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            <span>{t.hideControls}</span>
          </>
        )}
      </button>

      {/* Unified Horizontal Control Dock (no backdrop-blur over WebGL) */}
      <div
        className={`pointer-events-auto w-full transition-all duration-200 ease-out ${
          collapsed ? 'translate-y-24 opacity-0 pointer-events-none h-0 overflow-hidden' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#161B22]/95 px-3 py-2.5 shadow-sm lg:flex-nowrap sm:px-4">
          {/* Segmented Mode Switcher */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            <button
              onClick={() => onSelectMode('endless')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'endless'
                  ? 'bg-white dark:bg-[#1E2530] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <InfinityIcon className="h-3.5 w-3.5" />
              <span>{t.modeEndless}</span>
            </button>
            <button
              onClick={() => onSelectMode('zen')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'zen'
                  ? 'bg-white dark:bg-[#1E2530] text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-300'
              }`}
            >
              <Leaf className="h-3.5 w-3.5" />
              <span>{t.modeZen}</span>
            </button>
            <button
              onClick={() => onSelectMode('timed')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'timed'
                  ? 'bg-white dark:bg-[#1E2530] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              <span>{t.modeTimed}</span>
            </button>
            <button
              onClick={() => onSelectMode('daily')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'daily'
                  ? 'bg-white dark:bg-[#1E2530] text-amber-600 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>{t.modeDaily}</span>
              {dailyCompletedToday && (
                <Check className="h-3 w-3 text-emerald-500 stroke-[3]" />
              )}
            </button>
            <button
              onClick={() => onSelectMode('pvp')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'pvp'
                  ? 'bg-white dark:bg-[#1E2530] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              <span>{t.modePvP}</span>
            </button>
          </div>

          {/* Power-Up Action Cluster */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onUndo}
              disabled={!canUndo || mode === 'pvp'}
              title={`${t.undo} (Z)`}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Undo2 className="h-4 w-4 text-sky-500" />
              <span className="hidden xl:inline">{t.undo}</span>
            </button>

            <button
              onClick={onUseHint}
              title={t.hint}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lightbulb className="h-4 w-4 text-amber-500" />
              <span className="hidden sm:inline">{t.hint}</span>
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{hints}</span>
            </button>

            <button
              onClick={onUseWand}
              title={t.wand}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-fuchsia-400 hover:text-fuchsia-600 dark:hover:text-fuchsia-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-fuchsia-500" />
              <span className="hidden sm:inline">{t.wand}</span>
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{wands}</span>
            </button>

            <button
              onClick={onToggleBomb}
              title={t.bomb}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bombArmed
                  ? 'border-orange-500 bg-orange-500 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 hover:border-orange-400 hover:text-orange-700 dark:hover:text-orange-300'
              }`}
            >
              <Flame className={`h-4 w-4 ${bombArmed ? 'text-white' : 'text-orange-500'}`} />
              <span className="hidden md:inline">{t.bomb}</span>
              <span className={`font-mono-tabular ${bombArmed ? 'text-orange-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {bombs}
              </span>
            </button>

            <button
              onClick={onUseScan}
              title={t.scan}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanEye className="h-4 w-4 text-emerald-500" />
              <span className="hidden lg:inline">{t.scan}</span>
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{scans}</span>
            </button>

            <button
              onClick={onResetCamera}
              title={t.resetView}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
