import { z } from "zod";
import { q } from "@/lib/db";
import { handle, HttpError, json, requireUser } from "@/lib/http";
import { appUrl, PACKAGES } from "@/lib/config";
import { getStripe } from "@/lib/stripe";

const Body = z.object({ eur: z.number().int() });

/** Start a Stripe Checkout for a credit package. 1 EUR = 1 credit. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const parsed = Body.safeParse(await req.json());
  const eur = parsed.success ? parsed.data.eur : 0;
  if (!(PACKAGES as readonly number[]).includes(eur)) throw new HttpError(400, "Unknown package.");
  const stripe = getStripe();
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
            name: `${eur} credits`,
            description: "Pixel Game Wall credits: 1 credit = 1 pixel or 3 AI turns. Not refundable or cashable.",
          },
        },
      },
    ],
    metadata: { user_id: String(user.id), credits: String(eur) },
    success_url: `${appUrl()}/credits?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/credits?canceled=1`,
  });
  await q("insert into payments (stripe_session_id, user_id, amount_cents, credits) values ($1, $2, $3, $4)", [
    session.id,
    user.id,
    eur * 100,
    eur,
  ]);
  return json({ url: session.url });
});
