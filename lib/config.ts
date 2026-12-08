export const WALL_SIZE = 1000;

// 1 credit = 3 units. A pixel costs 1 credit, an AI turn costs 1/3 credit.
export const UNITS_PER_CREDIT = 3;
export const UNITS_PER_PIXEL = 3;
export const UNITS_PER_TURN = 1;

// Credit packages in EUR. Base rate 1 EUR = 1 credit, bigger buys get bonus credits.
export const PACKAGES = [5, 10, 20, 50, 100] as const;

// Custom amounts: any whole EUR amount in this range (the minimum keeps Stripe's fixed fee small).
export const MIN_PURCHASE_EUR = 5;
// High enough to cover the largest plot (MAX_PLOT_PIXELS credits at the top bonus).
export const MAX_PURCHASE_EUR = 200_000;

// Bonus credits by amount paid, highest tier first: 10 EUR -> 11 credits, 20 -> 23, 50 -> 60, 100 -> 125.
export const BONUS_TIERS: readonly { minEur: number; percent: number }[] = [
  { minEur: 100, percent: 25 },
  { minEur: 50, percent: 20 },
  { minEur: 20, percent: 15 },
  { minEur: 10, percent: 10 },
];

export function bonusPercent(eur: number): number {
  return BONUS_TIERS.find((t) => eur >= t.minEur)?.percent ?? 0;
}

/** Credits received for a whole EUR amount, bonus included. */
export function creditsForEur(eur: number): number {
  return eur + Math.floor((eur * bonusPercent(eur)) / 100);
}

/** The smallest valid EUR amount that buys at least `credits` credits (capped at the maximum). */
export function eurForCredits(credits: number): number {
  let eur = Math.max(MIN_PURCHASE_EUR, Math.min(MAX_PURCHASE_EUR, Math.ceil(credits / 1.25)));
  while (eur < MAX_PURCHASE_EUR && creditsForEur(eur) < credits) eur++;
  while (eur > MIN_PURCHASE_EUR && creditsForEur(eur - 1) >= credits) eur--;
  return eur;
}

export function validPurchaseEur(eur: number): boolean {
  return Number.isInteger(eur) && eur >= MIN_PURCHASE_EUR && eur <= MAX_PURCHASE_EUR;
}

export const MAX_PLOT_PIXELS = 250_000;

// Every new plot comes with free AI turns so the first game gets built without paying again.
export const FREE_TURNS_PER_PIXEL = 3;
export const MAX_FREE_TURNS = 100;

/** Free AI turns that come with a plot of this many pixels. */
export function freeTurnsForPixels(pixels: number): number {
  return Math.min(MAX_FREE_TURNS, Math.max(0, pixels) * FREE_TURNS_PER_PIXEL);
}

export function unitsToCredits(units: number): string {
  const whole = Math.floor(units / UNITS_PER_CREDIT);
  const rest = units % UNITS_PER_CREDIT;
  return rest === 0 ? String(whole) : `${whole} ${rest}/3`;
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function isAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export function devCreditsEnabled(): boolean {
  return process.env.DEV_FREE_CREDITS === "1" && process.env.NODE_ENV !== "production";
}

/**
 * Test site only: credit packages are granted for free instead of going through Stripe,
 * so buying can be tried without a Stripe key. On when DEPLOY_ENV=test (set by the deploy
 * workflow for the dev branch) or TEST_PAYMENTS=1; never on production (DEPLOY_ENV=prod).
 */
export function testPaymentsEnabled(): boolean {
  if (process.env.DEPLOY_ENV === "prod") return false;
  return process.env.DEPLOY_ENV === "test" || process.env.TEST_PAYMENTS === "1";
}
