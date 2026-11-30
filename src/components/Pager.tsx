import Link from "next/link";

/** Previous / next links that keep the current filters. */
export default function Pager({ base, params, page, pages }: { base: string; params: Record<string, string | undefined>; page: number; pages: number }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set("p", String(p));
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  const cls = "inline-flex min-h-11 items-center rounded-xl border border-[#D4CEC0] bg-white px-5 font-semibold no-underline";
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      {page > 1 ? <Link href={href(page - 1)} className={`${cls} text-ink`}>Previous</Link> : <span />}
      <span className="text-[13px] text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className={`${cls} text-ink`}>Next</Link> : <span />}
    </nav>
  );
}
