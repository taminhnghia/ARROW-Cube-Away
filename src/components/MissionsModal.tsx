import React, { useMemo, useState } from 'react';
import {
  X,
  Target,
  Coins,
  Lightbulb,
  Bell,
  BellRing,
  Check,
  CalendarCheck2,
  Award,
  Sparkles,
  Flame,
  ScanEye,
  Star,
  Gift,
  Dices,
  Wallet,
  Clock,
  Heart,
} from 'lucide-react';
import { Translations } from '../i18n/translations';
import { DailyMission } from '../types/game';
import {
  DAILY_INCOME_MILESTONES,
  LOGIN_STREAK_REWARDS,
  LUCKY_SPIN_SLICES,
  LuckySpinSlice,
  SEASON_PASS_TIERS,
} from '../game/rewardsConfig';

type RewardsTab = 'streak' | 'spin' | 'missions' | 'pass';

interface MissionsModalProps {
  t: Translations;
  missions: DailyMission[];
  coins: number;
  remindersEnabled: boolean;
  reminderHour: number;
  heartFullNotify: boolean;
  loginStreakDay: number;
  canClaimLoginToday: boolean;
  totalCheckInDays: number;
  totalCheckInCoins: number;
  dailyLevelsClearedToday: number;
  claimedIncomeMilestones: number[];
  canFreeSpinToday: boolean;
  totalStars: number;
  claimedPassTiers: number[];
  onClaimMission: (missionId: string) => void;
  onClaimLoginStreak: () => void;
  onClaimIncomeMilestone: (levelsRequired: number) => void;
  onLuckySpinComplete: (slice: LuckySpinSlice, isFree: boolean) => void;
  onClaimPassTier: (tierNumber: number) => void;
  onToggleReminders: () => Promise<boolean>;
  onChangeReminderHour: (hour: number) => void;
  onToggleHeartFullNotify: () => void;
  onSendTestNotification: () => Promise<boolean>;
  onClose: () => void;
}

const REMINDER_HOURS = [8, 12, 19, 21];
const EXTRA_SPIN_COST = 120;

export const MissionsModal: React.FC<MissionsModalProps> = ({
  t,
  missions,
  coins,
  remindersEnabled,
  reminderHour,
  heartFullNotify,
  loginStreakDay,
  canClaimLoginToday,
  totalCheckInDays,
  totalCheckInCoins,
  dailyLevelsClearedToday,
  claimedIncomeMilestones,
  canFreeSpinToday,
  totalStars,
  claimedPassTiers,
  onClaimMission,
  onClaimLoginStreak,
  onClaimIncomeMilestone,
  onLuckySpinComplete,
  onClaimPassTier,
  onToggleReminders,
  onChangeReminderHour,
  onToggleHeartFullNotify,
  onSendTestNotification,
  onClose,
}) => {
  const unclaimedMissions = useMemo(
    () => missions.filter((m) => !m.claimed && m.progress >= m.target).length,
    [missions]
  );
  const unclaimedIncome = useMemo(
    () =>
      DAILY_INCOME_MILESTONES.filter(
        (m) => dailyLevelsClearedToday >= m.levelsRequired && !claimedIncomeMilestones.includes(m.levelsRequired)
      ).length,
    [dailyLevelsClearedToday, claimedIncomeMilestones]
  );
  const unclaimedPass = useMemo(
    () =>
      SEASON_PASS_TIERS.filter(
        (tier) => totalStars >= tier.starsRequired && !claimedPassTiers.includes(tier.tier)
      ).length,
    [totalStars, claimedPassTiers]
  );

  const [tab, setTab] = useState<RewardsTab>(() => {
    if (canClaimLoginToday || unclaimedIncome > 0) return 'streak';
    if (canFreeSpinToday) return 'spin';
    if (unclaimedMissions > 0) return 'missions';
    if (unclaimedPass > 0) return 'pass';
    return 'streak';
  });
  const [notice, setNotice] = useState<string | null>(null);

  // Lucky Spin Wheel animation state
  const [spinning, setSpinning] = useState(false);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [lastWonSlice, setLastWonSlice] = useState<LuckySpinSlice | null>(null);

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

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleToggle = async () => {
    const enabled = await onToggleReminders();
    if (enabled) {
      flashNotice(`Đã bật nhắc nhở lúc ${String(reminderHour).padStart(2, '0')}:00 hằng ngày!`);
    } else if (!remindersEnabled) {
      flashNotice('Trình duyệt chưa cấp quyền thông báo. Hãy bật trong cài đặt trình duyệt.');
    }
  };

  const handleTestNotify = async () => {
    const ok = await onSendTestNotification();
    flashNotice(
      ok
        ? 'Đã gửi thông báo nhắc chơi game!'
        : 'Chưa thể gửi thông báo — hãy cho phép quyền Notification trên trình duyệt.'
    );
  };

  const handleSpin = () => {
    if (spinning) return;
    const isFree = canFreeSpinToday;
    if (!isFree && coins < EXTRA_SPIN_COST) {
      flashNotice(`Cần ${EXTRA_SPIN_COST} Xu để quay thêm lượt!`);
      return;
    }

    // Weighted random selection
    const totalWeight = LUCKY_SPIN_SLICES.reduce((acc, s) => acc + s.weight, 0);
    let r = Math.random() * totalWeight;
    let chosenIdx = 0;
    for (let i = 0; i < LUCKY_SPIN_SLICES.length; i++) {
      r -= LUCKY_SPIN_SLICES[i].weight;
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }

    const sliceCount = LUCKY_SPIN_SLICES.length;
    const sliceAngle = 360 / sliceCount;
    // Align chosen slice center to top pointer (0 deg)
    const sliceCenterDeg = chosenIdx * sliceAngle + sliceAngle / 2;
    const targetMod = (360 - sliceCenterDeg) % 360;
    const currentMod = ((wheelDeg % 360) + 360) % 360;
    const delta = ((targetMod - currentMod) + 360) % 360;
    const nextDeg = wheelDeg + 360 * 5 + delta;

    setSpinning(true);
    setLastWonSlice(null);
    setWheelDeg(nextDeg);

    const wonSlice = LUCKY_SPIN_SLICES[chosenIdx];
    window.setTimeout(() => {
      setSpinning(false);
      setLastWonSlice(wonSlice);
      onLuckySpinComplete(wonSlice, isFree);
    }, 3400);
  };

  const nextClaimDay = loginStreakDay >= 7 ? 1 : loginStreakDay + 1;
  const maxPassStars = SEASON_PASS_TIERS[SEASON_PASS_TIERS.length - 1].starsRequired;
  const passPct = Math.min(100, Math.round((totalStars / maxPassStars) * 100));

  const sliceAngle = 360 / LUCKY_SPIN_SLICES.length;
  const wheelGradient = LUCKY_SPIN_SLICES.map(
    (s, idx) => `${s.color} ${idx * sliceAngle}deg ${(idx + 1) * sliceAngle}deg`
  ).join(', ');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {tab === 'streak' ? (
              <CalendarCheck2 className="h-5 w-5 text-amber-500 shrink-0" />
            ) : tab === 'spin' ? (
              <Dices className="h-5 w-5 text-fuchsia-500 shrink-0" />
            ) : tab === 'missions' ? (
              <Target className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" />
            ) : (
              <Award className="h-5 w-5 text-violet-500 shrink-0" />
            )}
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {tab === 'streak'
                ? 'Điểm danh & Thu nhập mỗi ngày'
                : tab === 'spin'
                ? 'Vòng Quay May Mắn'
                : tab === 'missions'
                ? t.dailyMissionsTitle
                : t.seasonPassTitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4-Tab Switcher */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            {(
              [
                { id: 'streak' as const, label: 'Điểm danh', badge: (canClaimLoginToday ? 1 : 0) + unclaimedIncome },
                { id: 'spin' as const, label: 'Vòng quay', badge: canFreeSpinToday ? 1 : 0 },
                { id: 'missions' as const, label: t.tabMissions, badge: unclaimedMissions },
                { id: 'pass' as const, label: t.tabSeasonPass, badge: unclaimedPass },
              ]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center justify-center gap-1 rounded-md py-2 px-1.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#1E2530] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.badge > 0 && (
                  <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-amber-500 px-1 font-mono-tabular text-[10px] font-bold text-slate-950">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="custom-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {tab === 'streak' && (
            <>
              {/* Member Daily Earnings Wallet Summary */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Tổng thu nhập điểm danh</span>
                  </div>
                  <p className="mt-1 font-mono-tabular text-lg font-extrabold text-amber-600 dark:text-amber-400">
                    +{totalCheckInCoins.toLocaleString()} Xu
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                    <span>Chuỗi điểm danh</span>
                  </div>
                  <p className="mt-1 font-mono-tabular text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {totalCheckInDays} ngày · Ngày {loginStreakDay}/7
                  </p>
                </div>
              </div>

              {/* 7-Day Check-In Calendar */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  {LOGIN_STREAK_REWARDS.map((reward) => {
                    const isClaimed =
                      canClaimLoginToday
                        ? loginStreakDay < 7 && reward.day <= loginStreakDay
                        : reward.day <= loginStreakDay;
                    const isToday = canClaimLoginToday && reward.day === nextClaimDay;

                    return (
                      <div
                        key={reward.day}
                        className={`flex flex-col justify-between rounded-xl border p-2.5 transition-colors ${
                          reward.isGrand ? 'col-span-3' : ''
                        } ${
                          isToday
                            ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/35 shadow-sm'
                            : isClaimed
                            ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {t.dayLabel.replace('{day}', String(reward.day))}
                            {reward.isGrand ? ' · Quà lớn' : ''}
                          </span>
                          {isClaimed ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : reward.isGrand ? (
                            <Gift className="h-4 w-4 text-amber-500" />
                          ) : null}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono-tabular text-xs font-bold">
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
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {canClaimLoginToday ? (
                    <>
                      <Gift className="h-4 w-4" />
                      <span>Điểm danh nhận thu nhập hôm nay</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Hôm nay đã điểm danh · Hẹn ngày mai!</span>
                    </>
                  )}
                </button>
              </div>

              {/* Daily Play Income Milestones */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Thu nhập chơi game hôm nay
                  </span>
                  <span className="font-mono-tabular font-semibold text-blue-600 dark:text-blue-400">
                    {dailyLevelsClearedToday}/5 màn
                  </span>
                </div>
                <div className="space-y-2">
                  {DAILY_INCOME_MILESTONES.map((ms) => {
                    const reached = dailyLevelsClearedToday >= ms.levelsRequired;
                    const claimed = claimedIncomeMilestones.includes(ms.levelsRequired);
                    return (
                      <div
                        key={ms.levelsRequired}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {ms.label} ({Math.min(dailyLevelsClearedToday, ms.levelsRequired)}/{ms.levelsRequired} màn)
                          </p>
                          <div className="mt-1 flex items-center gap-2.5 font-mono-tabular text-xs font-semibold">
                            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <Coins className="h-3.5 w-3.5" />+{ms.coins} Xu
                            </span>
                            {ms.hints ? (
                              <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                                <Lightbulb className="h-3.5 w-3.5" />+{ms.hints}
                              </span>
                            ) : null}
                            {ms.wands ? (
                              <span className="flex items-center gap-1 text-fuchsia-600 dark:text-fuchsia-400">
                                <Sparkles className="h-3.5 w-3.5" />+{ms.wands}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {claimed ? (
                          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            <Check className="h-4 w-4" />
                            Đã nhận
                          </span>
                        ) : (
                          <button
                            onClick={() => onClaimIncomeMilestone(ms.levelsRequired)}
                            disabled={!reached}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Nhận Xu
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Smart Notification Reminder Center */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <BellRing className="mt-0.5 h-4.5 w-4.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Nhắc chơi game &amp; Điểm danh hằng ngày
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Gửi thông báo giữ chuỗi thu nhập &amp; báo khi đầy Tim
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

                {remindersEnabled && (
                  <div className="space-y-2.5 border-t border-slate-200/80 dark:border-slate-800 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        Giờ nhắc mỗi ngày
                      </span>
                      <div className="flex items-center gap-1">
                        {REMINDER_HOURS.map((hr) => (
                          <button
                            key={hr}
                            type="button"
                            onClick={() => onChangeReminderHour(hr)}
                            className={`rounded-md px-2 py-1 font-mono-tabular text-[11px] font-bold transition-colors cursor-pointer ${
                              reminderHour === hr
                                ? 'bg-blue-600 text-white'
                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {String(hr).padStart(2, '0')}:00
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={onToggleHeartFullNotify}
                        className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${
                            heartFullNotify ? 'text-rose-500 fill-rose-500' : 'text-slate-400'
                          }`}
                        />
                        <span>Báo khi Tim hồi đầy: {heartFullNotify ? 'Bật' : 'Tắt'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleTestNotify}
                        className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"
                      >
                        Thử thông báo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {notice && (
                <p className="text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {notice}
                </p>
              )}
            </>
          )}

          {tab === 'spin' && (
            <div className="flex flex-col items-center space-y-4 py-1">
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                Mỗi ngày tặng <strong>1 lượt quay miễn phí</strong> nhận Xu &amp; Vật phẩm hiếm (đồng bộ toàn tài khoản).
              </p>

              {/* Animated Wheel */}
              <div className="relative flex items-center justify-center py-2">
                {/* Top Pointer Triangle */}
                <div
                  className="absolute -top-0.5 z-20 h-0 w-0 border-x-[10px] border-t-[16px] border-x-transparent border-t-amber-400 drop-shadow"
                  aria-hidden="true"
                />

                <div
                  className="relative h-60 w-60 rounded-full border-4 border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden"
                  style={{
                    background: `conic-gradient(${wheelGradient})`,
                    transform: `rotate(${wheelDeg}deg)`,
                    transition: spinning
                      ? 'transform 3.3s cubic-bezier(0.14, 0.85, 0.22, 1)'
                      : 'none',
                  }}
                >
                  {LUCKY_SPIN_SLICES.map((slice, idx) => {
                    const angle = idx * sliceAngle + sliceAngle / 2;
                    return (
                      <div
                        key={slice.id}
                        className="absolute inset-0 flex justify-center pt-4 pointer-events-none"
                        style={{ transform: `rotate(${angle}deg)` }}
                      >
                        <span className="font-mono-tabular text-[11px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
                          {slice.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                  {/* Center Hub */}
                  <div className="absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-amber-400 shadow-md">
                    <Sparkles className="h-5 w-5" />
                  </div>
                </div>
              </div>

              {lastWonSlice && (
                <div className="w-full rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/35 px-4 py-2.5 text-center">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Chúc mừng! Bạn vừa trúng:
                  </p>
                  <p className="font-display text-base font-extrabold text-amber-600 dark:text-amber-400">
                    {lastWonSlice.label}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleSpin}
                disabled={spinning || (!canFreeSpinToday && coins < EXTRA_SPIN_COST)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-600 px-4 py-3 text-sm font-bold text-white hover:bg-fuchsia-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Dices className="h-4 w-4" />
                <span>
                  {spinning
                    ? 'Đang quay thưởng...'
                    : canFreeSpinToday
                    ? 'Quay MIỄN PHÍ hôm nay'
                    : `Quay thêm (${EXTRA_SPIN_COST} Xu)`}
                </span>
              </button>

              {notice && (
                <p className="text-center text-xs font-semibold text-amber-600 dark:text-amber-400">
                  {notice}
                </p>
              )}
            </div>
          )}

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

              <div className="mt-2 flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                <div className="flex items-start gap-3">
                  <Bell className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {t.dailyReminderToggle}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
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
