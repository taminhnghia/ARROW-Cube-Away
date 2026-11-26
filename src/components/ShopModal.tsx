import React, { useState } from 'react';
import {
  X,
  Coins,
  Lightbulb,
  Flame,
  ScanEye,
  Heart,
  Zap,
  PlusCircle,
  Sparkles,
  Check,
  Package,
} from 'lucide-react';
import { Translations } from '../i18n/translations';
import { CubeSkinId, PlayerState } from '../types/game';
import { SHOP_BUNDLES, ShopBundleSpec } from '../game/rewardsConfig';

export type ShopAction =
  | { kind: 'buy_hints'; cost: number; qty: number }
  | { kind: 'buy_wands'; cost: number; qty: number }
  | { kind: 'buy_bombs'; cost: number; qty: number }
  | { kind: 'buy_scans'; cost: number; qty: number }
  | { kind: 'buy_bundle'; bundleId: ShopBundleSpec['id'] }
  | { kind: 'buy_or_equip_skin'; skin: CubeSkinId; cost: number }
  | { kind: 'full_heal'; cost: number }
  | { kind: 'upgrade_max_hearts'; cost: number }
  | { kind: 'upgrade_regen'; cost: number }
  | { kind: 'topup_coins'; amount: number };

interface ShopModalProps {
  t: Translations;
  player: PlayerState;
  onAction: (action: ShopAction) => boolean;
  onClose: () => void;
}

interface SkinCatalogEntry {
  id: CubeSkinId;
  cost: number;
  swatchCube: string;
  swatchArrow: string;
  swatchAccent: string;
}

const SKIN_CATALOG: SkinCatalogEntry[] = [
  {
    id: 'neon',
    cost: 0,
    swatchCube: 'linear-gradient(135deg, #2563eb 0%, #10b981 52%, #f59e0b 100%)',
    swatchArrow: '#f8fbff',
    swatchAccent: '#2ef2ff',
  },
  {
    id: 'ink',
    cost: 300,
    swatchCube: '#ffffff',
    swatchArrow: '#111622',
    swatchAccent: '#2563eb',
  },
  {
    id: 'arctic',
    cost: 450,
    swatchCube: '#d9f2ff',
    swatchArrow: '#0284c7',
    swatchAccent: '#38bdf8',
  },
  {
    id: 'luxury',
    cost: 650,
    swatchCube: '#18181f',
    swatchArrow: '#f5b82e',
    swatchAccent: '#fde68a',
  },
];

export const ShopModal: React.FC<ShopModalProps> = ({ t, player, onAction, onClose }) => {
  const [tab, setTab] = useState<'powerups' | 'skins' | 'upgrades' | 'coins'>('powerups');
  const [feedback, setFeedback] = useState<string | null>(null);

  const maxHeartsCost = 220 + (player.maxHearts - 5) * 180;
  const regenCost = 180 + player.regenLevel * 160;

  const trigger = (action: ShopAction) => {
    const ok = onAction(action);
    setFeedback(ok ? t.purchasedSuccess : t.notEnoughCoins);
    window.setTimeout(() => setFeedback(null), 2200);
  };

  const getSkinMeta = (id: CubeSkinId) => {
    switch (id) {
      case 'ink':
        return { name: t.skinInkName, desc: t.skinInkDesc };
      case 'arctic':
        return { name: t.skinArcticName, desc: t.skinArcticDesc };
      case 'luxury':
        return { name: t.skinLuxuryName, desc: t.skinLuxuryDesc };
      case 'neon':
      default:
        return { name: t.skinNeonName, desc: t.skinNeonDesc };
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.shop}
            </h2>
            <span className="flex items-center gap-1 font-mono-tabular text-sm font-bold text-amber-600 dark:text-amber-400">
              <Coins className="h-4 w-4" />
              {player.coins.toLocaleString()}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            {(['powerups', 'skins', 'upgrades', 'coins'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer truncate px-1 ${
                  tab === k
                    ? 'bg-white dark:bg-[#1E2530] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {k === 'powerups'
                  ? t.shopPowerups
                  : k === 'skins'
                  ? t.shopSkins
                  : k === 'upgrades'
                  ? t.shopUpgrades
                  : t.shopCoinPacks}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div className="mx-6 mt-3 rounded-lg bg-blue-50 dark:bg-blue-950/50 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {feedback}
          </div>
        )}

        {/* Body */}
        <div className="custom-scroll flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {tab === 'powerups' && (
            <>
              {/* Featured Commercial Value Bundles */}
              <div className="space-y-2.5 pb-2 border-b border-slate-200 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.shopBundles}
                </p>
                {SHOP_BUNDLES.filter((b) => !b.isTopUp).map((bundle) => {
                  const title =
                    bundle.id === 'starter' ? t.bundleStarterTitle : t.bundleMasterTitle;
                  const desc =
                    bundle.id === 'starter' ? t.bundleStarterDesc : t.bundleMasterDesc;
                  const canAfford = player.coins >= bundle.priceCoins;
                  return (
                    <div
                      key={bundle.id}
                      className={`flex items-center justify-between gap-4 rounded-xl border p-4 ${
                        bundle.bestValue
                          ? 'border-fuchsia-400/80 dark:border-fuchsia-600/70 bg-fuchsia-50/40 dark:bg-fuchsia-950/25'
                          : 'border-amber-300/80 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/20'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 dark:bg-slate-800 text-amber-400">
                          <Package className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {title}
                            </h3>
                            <span className="rounded bg-emerald-600/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {t.saveTag.replace('{pct}', String(bundle.savePercent))}
                            </span>
                            {bundle.bestValue && (
                              <span className="rounded bg-fuchsia-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                {t.bestValueTag}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{desc}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => trigger({ kind: 'buy_bundle', bundleId: bundle.id })}
                        disabled={!canAfford}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-fuchsia-600 px-3.5 py-2 font-mono-tabular text-xs font-bold text-white hover:bg-fuchsia-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span>{bundle.priceCoins}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <ShopRow
                icon={<Sparkles className="h-5 w-5 text-fuchsia-500" />}
                title={t.wandPackTitle}
                desc={t.wandPackDesc}
                meta={`${t.owned}: ${player.wands}`}
                actionLabel="220"
                disabled={player.coins < 220}
                onClick={() => trigger({ kind: 'buy_wands', cost: 220, qty: 3 })}
              />
              <ShopRow
                icon={<Lightbulb className="h-5 w-5 text-amber-500" />}
                title={t.hintPackTitle}
                desc={t.hintPackDesc}
                meta={`${t.owned}: ${player.hints}`}
                actionLabel="120"
                disabled={player.coins < 120}
                onClick={() => trigger({ kind: 'buy_hints', cost: 120, qty: 3 })}
              />
              <ShopRow
                icon={<Flame className="h-5 w-5 text-orange-500" />}
                title={t.bombPackTitle}
                desc={t.bombPackDesc}
                meta={`${t.owned}: ${player.bombs}`}
                actionLabel="180"
                disabled={player.coins < 180}
                onClick={() => trigger({ kind: 'buy_bombs', cost: 180, qty: 2 })}
              />
              <ShopRow
                icon={<ScanEye className="h-5 w-5 text-emerald-500" />}
                title={t.scanPackTitle}
                desc={t.scanPackDesc}
                meta={`${t.owned}: ${player.scans}`}
                actionLabel="140"
                disabled={player.coins < 140}
                onClick={() => trigger({ kind: 'buy_scans', cost: 140, qty: 3 })}
              />
            </>
          )}

          {tab === 'skins' && (
            <>
              {SKIN_CATALOG.map((skin) => {
                const meta = getSkinMeta(skin.id);
                const unlocked = skin.cost === 0 || player.unlockedSkins.includes(skin.id);
                const equipped = player.activeSkin === skin.id;
                const canBuy = unlocked || player.coins >= skin.cost;

                return (
                  <div
                    key={skin.id}
                    className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
                      equipped
                        ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/25'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {/* 3D Cube Material Swatch */}
                      <div
                        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300/70 dark:border-slate-700 shadow-inner overflow-hidden"
                        style={{ background: skin.swatchCube }}
                      >
                        <svg viewBox="0 0 24 24" className="h-6 w-6">
                          <path
                            d="M5 17V9h9V5l6 6-6 6v-4H9v4H5z"
                            fill={skin.swatchArrow}
                          />
                        </svg>
                        <span
                          className="absolute bottom-1 right-1 h-2 w-2 rounded-full"
                          style={{ backgroundColor: skin.swatchAccent }}
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {meta.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {meta.desc}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        trigger({
                          kind: 'buy_or_equip_skin',
                          skin: skin.id,
                          cost: unlocked ? 0 : skin.cost,
                        })
                      }
                      disabled={equipped || !canBuy}
                      className={`flex shrink-0 items-center gap-1 rounded-lg px-3.5 py-2 font-mono-tabular text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                        equipped
                          ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : unlocked
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                          : 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-45'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>{t.skinEquipped}</span>
                        </>
                      ) : unlocked ? (
                        <span>{t.skinEquip}</span>
                      ) : (
                        <>
                          <Coins className="h-3.5 w-3.5" />
                          <span>{skin.cost}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'upgrades' && (
            <>
              <ShopRow
                icon={<Heart className="h-5 w-5 text-rose-500 fill-rose-500" />}
                title={t.fullHealTitle}
                desc={t.fullHealDesc}
                meta={`${player.hearts}/${player.maxHearts} ${t.hearts}`}
                actionLabel={player.hearts >= player.maxHearts ? t.fullHearts : '120'}
                disabled={player.hearts >= player.maxHearts || player.coins < 120}
                onClick={() => trigger({ kind: 'full_heal', cost: 120 })}
              />
              <ShopRow
                icon={<PlusCircle className="h-5 w-5 text-blue-600" />}
                title={t.maxHeartsTitle}
                desc={t.maxHeartsDesc}
                meta={`${player.maxHearts}/10`}
                actionLabel={player.maxHearts >= 10 ? t.maxed : String(maxHeartsCost)}
                disabled={player.maxHearts >= 10 || player.coins < maxHeartsCost}
                onClick={() => trigger({ kind: 'upgrade_max_hearts', cost: maxHeartsCost })}
              />
              <ShopRow
                icon={<Zap className="h-5 w-5 text-emerald-500" />}
                title={t.regenUpgradeTitle}
                desc={t.regenUpgradeDesc}
                meta={`Lv. ${player.regenLevel}/5`}
                actionLabel={player.regenLevel >= 5 ? t.maxed : String(regenCost)}
                disabled={player.regenLevel >= 5 || player.coins < regenCost}
                onClick={() => trigger({ kind: 'upgrade_regen', cost: regenCost })}
              />
            </>
          )}

          {tab === 'coins' && (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.topUpSimulatedNote}
              </p>
              {SHOP_BUNDLES.filter((b) => b.isTopUp).map((bundle) => (
                <div
                  key={bundle.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-amber-400/80 dark:border-amber-600/70 bg-amber-50/50 dark:bg-amber-950/25 p-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
                      <Package className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {t.bundleLegendTitle}
                        </h3>
                        <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-950">
                          {t.bestValueTag}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {t.bundleLegendDesc}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => trigger({ kind: 'buy_bundle', bundleId: bundle.id })}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-2 font-mono-tabular text-xs font-bold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>+VIP</span>
                  </button>
                </div>
              ))}
              <ShopRow
                icon={<Coins className="h-5 w-5 text-amber-500" />}
                title={t.coinStarter}
                desc="+500 Xu"
                meta="Pack 01"
                actionLabel="+500"
                isTopUp
                onClick={() => trigger({ kind: 'topup_coins', amount: 500 })}
              />
              <ShopRow
                icon={<Coins className="h-5 w-5 text-amber-500" />}
                title={t.coinPro}
                desc="+1,500 Xu"
                meta="Pack 02"
                actionLabel="+1,500"
                isTopUp
                onClick={() => trigger({ kind: 'topup_coins', amount: 1500 })}
              />
              <ShopRow
                icon={<Coins className="h-5 w-5 text-amber-500" />}
                title={t.coinMaster}
                desc="+5,000 Xu"
                meta="Pack 03"
                actionLabel="+5,000"
                isTopUp
                onClick={() => trigger({ kind: 'topup_coins', amount: 5000 })}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface ShopRowProps {
  icon: React.ReactNode;
  title: string;
  desc: string;
  meta: string;
  actionLabel: string;
  disabled?: boolean;
  isTopUp?: boolean;
  onClick: () => void;
}

const ShopRow: React.FC<ShopRowProps> = ({
  icon,
  title,
  desc,
  meta,
  actionLabel,
  disabled,
  isTopUp,
  onClick,
}) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
    <div className="flex items-start gap-3 min-w-0">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {title}
          </h3>
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            · {meta}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{desc}</p>
      </div>
    </div>

    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex shrink-0 items-center gap-1 rounded-lg px-3.5 py-2 font-mono-tabular text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        isTopUp
          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
          : 'bg-blue-600 text-white hover:bg-blue-700'
      }`}
    >
      {!isTopUp && /^\d+$/.test(actionLabel) && <Coins className="h-3.5 w-3.5" />}
      <span>{actionLabel}</span>
    </button>
  </div>
);
