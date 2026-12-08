import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { devCreditsEnabled, FREE_TURNS_PER_PIXEL, MAX_FREE_TURNS, PACKAGES, testPaymentsEnabled, unitsToCredits } from "@/lib/config";
import { fulfillCheckout, getStripe } from "@/lib/stripe";
import BuyCredits from "./BuyCredits";
import PendingSelection from "./PendingSelection";

export default async function CreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await getUser();
  if (!user) redirect("/login?next=/credits");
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
  const need = Math.max(0, Math.min(1_000_000, Number.parseInt(sp.need ?? "", 10) || 0));

  return (
    <main style={{ maxWidth: 720 }}>
      <h1>Credits</h1>
      <p>
        You have <b>{unitsToCredits(user.balance_units)} credits</b>. 1 credit = 1 pixel or 3 AI turns.
      </p>
      <p className="free-turns">
        🎁 Every plot you claim comes with <b>{FREE_TURNS_PER_PIXEL} free AI turns per pixel</b>, up to {MAX_FREE_TURNS} per plot, so the AI can build your game
        without spending credits. Credits you don&apos;t spend on pixels buy extra turns.
      </p>
      {need > 0 && <p>Your selected plot needs <b>{need} more credit{need === 1 ? "" : "s"}</b>. You can buy exactly that below.</p>}
      {notice && <p className="success">{notice}</p>}
      <PendingSelection />
      <BuyCredits packages={[...PACKAGES]} stripeReady={!!getStripe()} testPayments={!getStripe() && testPaymentsEnabled()} devCredits={devCreditsEnabled()} need={need} />
      <p className="small muted" style={{ marginTop: 20 }}>
        🔒 1 € = 1 credit, plus bonus credits from 10 €. Card payments are handled by Stripe; we never see your card details. Credits can only be used on this site; they are not refundable and cannot be
        cashed out.
      </p>
    </main>
  );
}
