import Stripe from "stripe";
import { tx } from "./db";
import { grantUnits } from "./credits";
import { UNITS_PER_CREDIT } from "./config";

let stripe: Stripe | null = null;

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!stripe) stripe = new Stripe(key);
  return stripe;
}

/** Credits a paid Checkout session exactly once. Safe to call from the webhook and the success page. */
export async function fulfillCheckout(session: Stripe.Checkout.Session): Promise<boolean> {
  if (session.payment_status !== "paid") return false;
  return tx(async (c) => {
    const res = await c.query(
      "update payments set status = 'paid', completed_at = now() where stripe_session_id = $1 and status = 'pending' returning user_id, credits",
      [session.id],
    );
    if (res.rowCount === 0) return false;
    const { user_id, credits } = res.rows[0];
    await grantUnits(c, user_id, credits * UNITS_PER_CREDIT, "purchase", session.id);
    return true;
  });
}
