export interface LoginStreakReward {
  day: number;
  coins: number;
  hints?: number;
  wands?: number;
  bombs?: number;
  scans?: number;
  isGrand?: boolean;
}

export interface SeasonPassTier {
  tier: number;
  starsRequired: number;
  coins: number;
  hints?: number;
  wands?: number;
  bombs?: number;
  scans?: number;
}

export interface ShopBundleSpec {
  id: 'starter' | 'master' | 'legend';
  priceCoins: number;
  isTopUp?: boolean;
  savePercent: number;
  bestValue?: boolean;
  coinsGrant: number;
  hintsGrant: number;
  wandsGrant: number;
  bombsGrant: number;
  scansGrant: number;
}

export const LOGIN_STREAK_REWARDS: LoginStreakReward[] = [
  { day: 1, coins: 150 },
  { day: 2, coins: 120, hints: 1 },
  { day: 3, coins: 220, scans: 1 },
  { day: 4, coins: 250, wands: 1 },
  { day: 5, coins: 350, bombs: 2 },
  { day: 6, coins: 480, wands: 2 },
  { day: 7, coins: 1000, wands: 3, hints: 3, isGrand: true },
];

export const SEASON_PASS_TIERS: SeasonPassTier[] = [
  { tier: 1, starsRequired: 5, coins: 180, hints: 1 },
  { tier: 2, starsRequired: 12, coins: 260, scans: 1 },
  { tier: 3, starsRequired: 20, coins: 350, wands: 1 },
  { tier: 4, starsRequired: 32, coins: 450, bombs: 2 },
  { tier: 5, starsRequired: 45, coins: 600, wands: 2, hints: 2 },
  { tier: 6, starsRequired: 60, coins: 800, bombs: 2, scans: 2 },
  { tier: 7, starsRequired: 80, coins: 1100, wands: 3, hints: 2 },
  { tier: 8, starsRequired: 100, coins: 2000, wands: 5, hints: 5, bombs: 3 },
];

export const SHOP_BUNDLES: ShopBundleSpec[] = [
  {
    id: 'starter',
    priceCoins: 360,
    savePercent: 35,
    coinsGrant: 0,
    hintsGrant: 4,
    wandsGrant: 3,
    bombsGrant: 2,
    scansGrant: 2,
  },
  {
    id: 'master',
    priceCoins: 720,
    savePercent: 45,
    bestValue: true,
    coinsGrant: 0,
    hintsGrant: 8,
    wandsGrant: 7,
    bombsGrant: 5,
    scansGrant: 5,
  },
  {
    id: 'legend',
    priceCoins: 0,
    isTopUp: true,
    savePercent: 60,
    coinsGrant: 3200,
    hintsGrant: 5,
    wandsGrant: 5,
    bombsGrant: 3,
    scansGrant: 3,
  },
];
