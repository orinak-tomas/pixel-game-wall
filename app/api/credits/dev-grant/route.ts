import { tx } from "@/lib/db";
import { grantUnits } from "@/lib/credits";
import { handle, HttpError, json, requireUser } from "@/lib/http";
import { devCreditsEnabled, UNITS_PER_CREDIT } from "@/lib/config";

/** Local development only: free credits without Stripe. Off unless DEV_FREE_CREDITS=1. */
export const POST = handle(async () => {
  if (!devCreditsEnabled()) throw new HttpError(404, "Not found");
  const user = await requireUser();
  const balance = await tx((c) => grantUnits(c, user.id, 20 * UNITS_PER_CREDIT, "dev_grant"));
  return json({ balance_units: balance });
});
