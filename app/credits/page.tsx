import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { devCreditsEnabled, PACKAGES, unitsToCredits } from "@/lib/config";
import { fulfillCheckout, getStripe } from "@/lib/stripe";
import BuyCredits from "./BuyCredits";

export default async function CreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  let notice = "";
  // Back from Stripe: credit right away even if the webhook hasn't arrived yet (fulfilment is idempotent).
  if (sp.session_id) {
    const stripe = getStripe();
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.retrieve(sp.session_id);
        if (session.metadata?.user_id === String(user.id)) {
          await fulfillCheckout(session);
          notice = session.payment_status === "paid" ? "Payment received, your credits are added." : "Payment is processing. Credits appear once it clears.";
        }
      } catch {
        notice = "Could not confirm the payment yet. Refresh in a minute.";
      }
    }
    redirect(`/credits?notice=${encodeURIComponent(notice)}`);
  }
  if (sp.notice) notice = sp.notice;
  if (sp.canceled) notice = "Payment canceled. Nothing was charged.";

  return (
    <main style={{ maxWidth: 720 }}>
      <h1>Credits</h1>
      <p>
        You have <b>{unitsToCredits(user.balance_units)} credits</b>. 1 credit = 1 pixel or 3 AI turns.
      </p>
      {notice && <p className="success">{notice}</p>}
      <BuyCredits packages={[...PACKAGES]} stripeReady={!!getStripe()} devCredits={devCreditsEnabled()} />
      <p className="small muted" style={{ marginTop: 20 }}>
        1 EUR = 1 credit. Payments by card through Stripe. Credits can only be used on this site; they are not refundable and cannot be
        cashed out.
      </p>
    </main>
  );
}
