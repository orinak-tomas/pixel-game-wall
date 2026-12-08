import { z } from "zod";
import { q, tx } from "@/lib/db";
import { grantUnits } from "@/lib/credits";
import { handle, HttpError, json, requireUser } from "@/lib/http";
import { appUrl, creditsForEur, MAX_PURCHASE_EUR, MIN_PURCHASE_EUR, testPaymentsEnabled, UNITS_PER_CREDIT, validPurchaseEur } from "@/lib/config";
import { getStripe } from "@/lib/stripe";

const Body = z.object({ eur: z.number().int() });

/** Start a Stripe Checkout for a package or a custom whole-EUR amount. Bigger amounts get bonus credits. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const parsed = Body.safeParse(await req.json());
  const eur = parsed.success ? parsed.data.eur : 0;
  if (!validPurchaseEur(eur)) throw new HttpError(400, `Choose a whole amount from ${MIN_PURCHASE_EUR} to ${MAX_PURCHASE_EUR} €.`);
  const credits = creditsForEur(eur);
  const stripe = getStripe();
  if (!stripe && testPaymentsEnabled()) {
    // Test site without Stripe: hand out the package right away, no money moves.
    await tx((c) => grantUnits(c, user.id, credits * UNITS_PER_CREDIT, "test_purchase", `${eur} EUR test purchase`));
    const notice = `Test purchase: ${credits} credits added for ${eur} €. No real payment was made.`;
    return json({ url: `/credits?notice=${encodeURIComponent(notice)}` });
  }
  if (!stripe) throw new HttpError(503, "Payments are not set up yet (STRIPE_SECRET_KEY missing).");

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: user.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: eur * 100,
          product_data: {
            name: credits > eur ? `${credits} credits (${credits - eur} bonus)` : `${credits} credits`,
            description: "Pixel Game Wall credits: 1 credit = 1 pixel or 3 AI turns. Every plot includes 3 free AI turns per pixel (up to 100). Not refundable or cashable.",
          },
        },
      },
    ],
    metadata: { user_id: String(user.id), credits: String(credits) },
    success_url: `${appUrl()}/credits?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/credits?canceled=1`,
  });
  await q("insert into payments (stripe_session_id, user_id, amount_cents, credits) values ($1, $2, $3, $4)", [
    session.id,
    user.id,
    eur * 100,
    credits,
  ]);
  return json({ url: session.url });
});
