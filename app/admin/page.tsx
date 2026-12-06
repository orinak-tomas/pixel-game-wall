import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import AdminActions from "./AdminActions";

export default async function AdminPage() {
  const user = await getUser();
  if (!user?.is_admin) notFound();
  const reports = await q<{ id: number; plot_id: number; reason: string; created_at: string; title: string; hidden: boolean }>(
    `select r.id, r.plot_id, r.reason, r.created_at::text, p.title, p.hidden
       from reports r join plots p on p.id = r.plot_id where not r.resolved order by r.id`,
  );
  const hidden = await q<{ id: number; title: string }>("select id, title from plots where hidden order by id");
  const cost = await q<{ kind: string; model: string; turns: number; input_tokens: number; output_tokens: number }>(
    `select kind, model, count(*)::int as turns, coalesce(sum(input_tokens),0)::int as input_tokens, coalesce(sum(output_tokens),0)::int as output_tokens
       from ai_turns where created_at > now() - interval '30 days' group by kind, model order by kind, model`,
  );
  const money = await q<{ eur: number; payments: number }>(
    "select coalesce(sum(amount_cents),0)::int / 100 as eur, count(*)::int as payments from payments where status = 'paid'",
  );
  return (
    <main>
      <h1>Admin</h1>
      <h2>Open reports ({reports.length})</h2>
      {reports.length === 0 ? (
        <p className="muted">No open reports.</p>
      ) : (
        <table>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id}>
                <td><a href={`/play/${r.plot_id}`}>{r.title}</a><div className="small muted">{r.created_at.slice(0, 16)}</div></td>
                <td>{r.reason}</td>
                <td><AdminActions reportId={r.id} plotId={r.plot_id} hidden={r.hidden} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>Taken-down games</h2>
      {hidden.length === 0 ? <p className="muted">None.</p> : (
        <table><tbody>{hidden.map((p) => (
          <tr key={p.id}><td>{p.title} (#{p.id})</td><td><AdminActions plotId={p.id} hidden /></td></tr>
        ))}</tbody></table>
      )}
      <h2>Last 30 days</h2>
      <p>Paid: {money[0].eur} EUR in {money[0].payments} payments.</p>
      <table>
        <thead><tr><th>AI call</th><th>Model</th><th>Calls</th><th>Input tokens</th><th>Output tokens</th></tr></thead>
        <tbody>{cost.map((c) => (
          <tr key={c.kind + c.model}><td>{c.kind}</td><td>{c.model}</td><td>{c.turns}</td><td>{c.input_tokens}</td><td>{c.output_tokens}</td></tr>
        ))}</tbody>
      </table>
    </main>
  );
}
