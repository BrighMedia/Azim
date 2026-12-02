"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { inputCls } from "./ui";

export type ComboOption = { id: number; label: string; hint?: string; tone?: "danger" | "ok"; sub?: string; right?: string; rightNote?: string };

/** Type-ahead picker. Arrow keys and Enter work, so billing never needs the mouse. The list is as wide as the box and never clipped. */
export default function Combo({
  options, value, onChange, onPick, placeholder, ariaLabel, inputRef, autoFocus, big, rich, onEnterEmpty, icon,
}: {
  options: ComboOption[]; value: string; onChange: (text: string) => void; onPick: (o: ComboOption) => void;
  placeholder?: string; ariaLabel: string; inputRef?: (el: HTMLInputElement | null) => void; autoFocus?: boolean; big?: boolean; rich?: boolean;
  onEnterEmpty?: () => void; icon?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => {
    const t = value.trim().toLowerCase();
    if (!t) return options.slice(0, 8);
    const starts = options.filter((o) => o.label.toLowerCase().startsWith(t));
    const has = options.filter((o) => !o.label.toLowerCase().startsWith(t) && o.label.toLowerCase().includes(t));
    return [...starts, ...has].slice(0, 8);
  }, [options, value]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={box} className="relative">
      <div className="relative">
        {icon ? <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-brand">{icon}</span> : null}
        <input
          ref={inputRef} autoFocus={autoFocus} aria-label={ariaLabel} role="combobox" aria-expanded={open} aria-autocomplete="list"
          value={value} placeholder={placeholder} autoComplete="off"
          className={`${inputCls} ${big ? "h-[52px] text-[16px] font-semibold" : ""} ${icon ? "pl-11" : ""}`}
          onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, matches.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
            else if (e.key === "Enter") {
              if (open && value.trim() && matches[hi]) { e.preventDefault(); onPick(matches[hi]); setOpen(false); }
              else if (!value.trim() && onEnterEmpty) { e.preventDefault(); setOpen(false); onEnterEmpty(); }
            } else if (e.key === "Escape") setOpen(false);
          }}
        />
      </div>
      {open && matches.length > 0 ? (
        <ul role="listbox" className="absolute left-0 right-0 z-40 mt-1.5 max-h-[360px] overflow-auto rounded-2xl border border-[#DCE3EC] bg-white py-1 shadow-[0_16px_40px_rgba(15,23,42,0.16)]">
          {matches.map((o, i) => (
            <li
              key={o.id} role="option" aria-selected={i === hi}
              onMouseDown={(e) => { e.preventDefault(); onPick(o); setOpen(false); }}
              onMouseEnter={() => setHi(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-4 ${rich ? "min-h-[60px] py-2" : "min-h-11"} ${i === hi ? "bg-brand-soft" : ""}`}
            >
              <span className="flex min-w-0 flex-col">
                <span className={`truncate ${rich ? "text-[15px] font-semibold" : "font-medium"}`}>{o.label}</span>
                {o.sub ? <span className={`truncate text-[12px] font-medium ${o.tone === "danger" ? "text-danger" : o.tone === "ok" ? "text-ok" : "text-muted"}`}>{o.sub}</span> : null}
              </span>
              {o.right ? (
                <span className="flex shrink-0 flex-col items-end"><span className="tnum text-[15px] font-bold">{o.right}</span>{o.rightNote ? <span className="text-[11px] text-muted">{o.rightNote}</span> : null}</span>
              ) : o.hint ? <span className={`shrink-0 text-[13px] ${o.tone === "danger" ? "text-danger" : o.tone === "ok" ? "text-ok" : "text-muted"}`}>{o.hint}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
