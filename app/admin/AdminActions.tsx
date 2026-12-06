"use client";

import { api } from "../components/api";

export default function AdminActions({ reportId, plotId, hidden }: { reportId?: number; plotId: number; hidden: boolean }) {
  async function run(url: string, body: unknown) {
    await api(url, body);
    window.location.reload();
  }
  return (
    <div className="row">
      {hidden ? (
        <button className="secondary" onClick={() => run(`/api/admin/plots/${plotId}`, { hidden: false })}>Restore</button>
      ) : (
        <button className="danger" onClick={() => run(`/api/admin/plots/${plotId}`, { hidden: true })}>Take down</button>
      )}
      {reportId && <button className="secondary" onClick={() => run(`/api/admin/reports/${reportId}`, {})}>Dismiss</button>}
    </div>
  );
}
