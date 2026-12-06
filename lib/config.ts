export const WALL_SIZE = 1000;

// 1 credit = 3 units. A pixel costs 1 credit, an AI turn costs 1/3 credit.
export const UNITS_PER_CREDIT = 3;
export const UNITS_PER_PIXEL = 3;
export const UNITS_PER_TURN = 1;

// Credit packages in EUR (1 EUR = 1 credit).
export const PACKAGES = [5, 10, 20, 50] as const;

export const MAX_PLOT_PIXELS = 250_000;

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
