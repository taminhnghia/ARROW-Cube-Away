import React, { useMemo, useState } from 'react';
import {
  X,
  Target,
  Coins,
  Lightbulb,
  Bell,
  Check,
  CalendarCheck2,
  Award,
  Sparkles,
  Flame,
  ScanEye,
  Star,
  Gift,
} from 'lucide-react';
import { Translations } from '../i18n/translations';
import { DailyMission } from '../types/game';
import { LOGIN_STREAK_REWARDS, SEASON_PASS_TIERS } from '../game/rewardsConfig';

type RewardsTab = 'missions' | 'streak' | 'pass';

interface MissionsModalProps {
  t: Translations;
  missions: DailyMission[];
  remindersEnabled: boolean;
  loginStreakDay: number;
  canClaimLoginToday: boolean;
  totalStars: number;
  claimedPassTiers: number[];
  onClaimMission: (missionId: string) => void;
  onClaimLoginStreak: () => void;
  onClaimPassTier: (tierNumber: number) => void;
  onToggleReminders: () => Promise<boolean>;
  onClose: () => void;
}

export const MissionsModal: React.FC<MissionsModalProps> = ({
  t,
  missions,
  remindersEnabled,
  loginStreakDay,
  canClaimLoginToday,
  totalStars,
  claimedPassTiers,
  onClaimMission,
  onClaimLoginStreak,
  onClaimPassTier,
  onToggleReminders,
  onClose,
}) => {
  const unclaimedMissions = useMemo(
    () => missions.filter((m) => !m.claimed && m.progress >= m.target).length,
    [missions]
  );
  const unclaimedPass = useMemo(
    () =>
      SEASON_PASS_TIERS.filter(
        (tier) => totalStars >= tier.starsRequired && !claimedPassTiers.includes(tier.tier)
      ).length,
    [totalStars, claimedPassTiers]
  );

  const [tab, setTab] = useState<RewardsTab>(() => {
    if (canClaimLoginToday && unclaimedMissions === 0) return 'streak';
    if (unclaimedPass > 0 && unclaimedMissions === 0 && !canClaimLoginToday) return 'pass';
    return 'missions';
  });
  const [notice, setNotice] = useState<string | null>(null);

  const getMissionLabel = (m: DailyMission): string => {
    switch (m.type) {
      case 'clear_blocks':
        return t.missionClearBlocks.replace('{target}', String(m.target));
      case 'complete_levels':
        return t.missionCompleteLevels.replace('{target}', String(m.target));
      case 'combo_streak':
        return t.missionComboStreak.replace('{target}', String(m.target));
      case 'timed_or_pvp':
        return t.missionTimedOrPvP.replace('{target}', String(m.target));
    }
  };

  const handleToggle = async () => {
    const enabled = await onToggleReminders();
    if (enabled) {
      setNotice(t.reminderEnabledMsg);
      window.setTimeout(() => setNotice(null), 2500);
    }
  };

  // Next active claimable day (1..7)
  const nextClaimDay = loginStreakDay >= 7 ? 1 : loginStreakDay + 1;
  const maxPassStars = SEASON_PASS_TIERS[SEASON_PASS_TIERS.length - 1].starsRequired;
  const passPct = Math.min(100, Math.round((totalStars / maxPassStars) * 100));

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            {tab === 'missions' ? (
              <Target className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            ) : tab === 'streak' ? (
              <CalendarCheck2 className="h-5 w-5 text-amber-500" />
            ) : (
              <Award className="h-5 w-5 text-fuchsia-500" />
            )}
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {tab === 'missions'
                ? t.dailyMissionsTitle
                : tab === 'streak'
                ? t.loginStreakTitle
                : t.seasonPassTitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div className="px-6 pt-3.5">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            {(
              [
                { id: 'missions' as const, label: t.tabMissions, badge: unclaimedMissions },
                { id: 'streak' as const, label: t.tabLoginStreak, badge: canClaimLoginToday ? 1 : 0 },
                { id: 'pass' as const, label: t.tabSeasonPass, badge: unclaimedPass },
              ]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center justify-center gap-1.5 rounded-md py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#1E2530] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.badge > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 font-mono-tabular text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="custom-scroll flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {tab === 'missions' && (
            <>
              {missions.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
                const canClaim = m.progress >= m.target && !m.claimed;
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {getMissionLabel(m)}
                        </p>
                        <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                          <span>
                            {Math.min(m.progress, m.target)}/{m.target}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                            <Coins className="h-3.5 w-3.5" />+{m.rewardCoins}
                          </span>
                          <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold">
                            <Lightbulb className="h-3.5 w-3.5" />+{m.rewardHints}
                          </span>
                        </div>
                      </div>

                      {m.claimed ? (
                        <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          <Check className="h-4 w-4" />
                          {t.claimed}
                        </span>
                      ) : (
                        <button
                          onClick={() => onClaimMission(m.id)}
                          disabled={!canClaim}
                          className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                        >
                          {t.claim}
                        </button>
                      )}
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full transition-all duration-300 ${
                          m.claimed ? 'bg-emerald-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {/* Daily Reminder Notification Switch */}
              <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                <div className="flex items-start gap-3">
                  <Bell className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.dailyReminderToggle}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t.dailyReminderDesc}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleToggle}
                  role="switch"
                  aria-checked={remindersEnabled}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    remindersEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                      remindersEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {notice && (
                <p className="text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {notice}
                </p>
              )}
            </>
          )}

          {tab === 'streak' && (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.loginStreakSub}</p>

              <div className="grid grid-cols-3 gap-2.5">
                {LOGIN_STREAK_REWARDS.map((reward) => {
                  const isClaimed =
                    canClaimLoginToday
                      ? loginStreakDay < 7 && reward.day <= loginStreakDay
                      : reward.day <= loginStreakDay;
                  const isToday = canClaimLoginToday && reward.day === nextClaimDay;

                  return (
                    <div
                      key={reward.day}
                      className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                        reward.isGrand ? 'col-span-3' : ''
                      } ${
                        isToday
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 shadow-sm'
                          : isClaimed
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                          {t.dayLabel.replace('{day}', String(reward.day))}
                        </span>
                        {isClaimed ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : reward.isGrand ? (
                          <Gift className="h-4 w-4 text-amber-500" />
                        ) : null}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-tabular text-xs font-bold">
                        <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Coins className="h-3.5 w-3.5" />+{reward.coins}
                        </span>
                        {reward.hints ? (
                          <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                            <Lightbulb className="h-3.5 w-3.5" />+{reward.hints}
                          </span>
                        ) : null}
                        {reward.wands ? (
                          <span className="flex items-center gap-1 text-fuchsia-600 dark:text-fuchsia-400">
                            <Sparkles className="h-3.5 w-3.5" />+{reward.wands}
                          </span>
                        ) : null}
                        {reward.bombs ? (
                          <span className="flex items-center gap-1 text-orange-600 dark:text-orange-400">
                            <Flame className="h-3.5 w-3.5" />+{reward.bombs}
                          </span>
                        ) : null}
                        {reward.scans ? (
                          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <ScanEye className="h-3.5 w-3.5" />+{reward.scans}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={onClaimLoginStreak}
                disabled={!canClaimLoginToday}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {canClaimLoginToday ? (
                  <>
                    <Gift className="h-4 w-4" />
                    <span>{t.claimToday}</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    <span>{t.claimedToday}</span>
                  </>
                )}
              </button>
            </>
          )}

          {tab === 'pass' && (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.seasonPassSub}</p>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-extrabold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                    <span>
                      {totalStars}/{maxPassStars}
                    </span>
                  </div>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-fuchsia-500 to-cyan-400 transition-all duration-300"
                    style={{ width: `${passPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {SEASON_PASS_TIERS.map((tier) => {
                  const unlocked = totalStars >= tier.starsRequired;
                  const claimed = claimedPassTiers.includes(tier.tier);
                  return (
                    <div
                      key={tier.tier}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        claimed
                          ? 'border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/15'
                          : unlocked
                          ? 'border-fuchsia-400/70 bg-fuchsia-50/40 dark:bg-fuchsia-950/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-slate-100">
                            {t.tierLabel.replace('{tier}', String(tier.tier))}
                          </span>
                          <span className="flex items-center gap-0.5 font-mono-tabular text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                            {t.starsRequired.replace('{stars}', String(tier.starsRequired))}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-tabular text-xs font-semibold">
                          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Coins className="h-3.5 w-3.5" />+{tier.coins}
                          </span>
                          {tier.hints ? (
                            <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                              <Lightbulb className="h-3.5 w-3.5" />+{tier.hints}
                            </span>
                          ) : null}
                          {tier.wands ? (
                            <span className="flex items-center gap-1 text-fuchsia-600 dark:text-fuchsia-400">
                              <Sparkles className="h-3.5 w-3.5" />+{tier.wands}
                            </span>
                          ) : null}
                          {tier.bombs ? (
                            <span className="flex items-center gap-1 text-orange-600 dark:text-orange-400">
                              <Flame className="h-3.5 w-3.5" />+{tier.bombs}
                            </span>
                          ) : null}
                          {tier.scans ? (
                            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <ScanEye className="h-3.5 w-3.5" />+{tier.scans}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {claimed ? (
                        <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          <Check className="h-4 w-4" />
                          {t.claimed}
                        </span>
                      ) : (
                        <button
                          onClick={() => onClaimPassTier(tier.tier)}
                          disabled={!unlocked}
                          className="rounded-lg bg-fuchsia-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-fuchsia-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                        >
                          {t.claim}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
