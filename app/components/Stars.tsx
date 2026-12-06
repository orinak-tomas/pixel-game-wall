/** Read-only average rating, like "★ 4.3 (12)". */
export default function Stars({ avg, count }: { avg: number | null; count: number }) {
  if (!count || avg === null) return <span className="muted">no ratings yet</span>;
  return (
    <span title={`${avg} out of 5 from ${count} rating${count === 1 ? "" : "s"}`}>
      <span className="star on">★</span> {avg.toFixed(1)} <span className="muted">({count})</span>
    </span>
  );
}
