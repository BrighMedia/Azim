"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "./ui";

/** Search box that filters the list as you type (no Search button needed). Keeps the other filters in the address. */
export default function LiveSearch({ placeholder, param = "q", className = "" }: { placeholder: string; param?: string; className?: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [v, setV] = useState(sp.get(param) ?? "");
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => {
      const next = new URLSearchParams(sp.toString());
      if (v.trim()) next.set(param, v.trim()); else next.delete(param);
      next.delete("p");
      router.replace(`${path}${next.toString() ? `?${next}` : ""}`, { scroll: false });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <label className={`flex h-12 items-center gap-2 rounded-xl border border-[#D8DEE8] bg-white px-3.5 text-muted focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 ${className}`}>
      <Icon name="search" size={17} />
      <span className="sr-only">{placeholder}</span>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none" />
      {v ? <button type="button" aria-label="Clear search" onClick={() => setV("")} className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted hover:bg-[#F1F4F9]"><Icon name="x" size={16} /></button> : null}
    </label>
  );
}
