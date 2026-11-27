"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { inputCls } from "./ui";

export type ComboOption = { id: number; label: string; hint?: string; tone?: "danger" | "ok" };

/** Type-ahead picker. Arrow keys and Enter work, so billing never needs the mouse. */
export default function Combo({
  options, value, onChange, onPick, placeholder, ariaLabel, inputRef, autoFocus, big,
}: {
  options: ComboOption[]; value: string; onChange: (text: string) => void; onPick: (o: ComboOption) => void;
  placeholder?: string; ariaLabel: string; inputRef?: (el: HTMLInputElement | null) => void; autoFocus?: boolean; big?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => {
    const t = value.trim().toLowerCase();
    const list = t ? options.filter((o) => o.label.toLowerCase().includes(t)) : options;
    return list.slice(0, 8);
  }, [options, value]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={box} className="relative">
      <input
        ref={inputRef} autoFocus={autoFocus} aria-label={ariaLabel} role="combobox" aria-expanded={open} aria-autocomplete="list"
        value={value} placeholder={placeholder} autoComplete="off"
        className={`${inputCls} ${big ? "h-12 text-[16px] font-semibold" : ""}`}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && open && matches[hi]) { e.preventDefault(); onPick(matches[hi]); setOpen(false); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && matches.length > 0 ? (
        <ul role="listbox" className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-auto rounded-xl border border-[#D4CEC0] bg-white py-1 shadow-[0_8px_24px_rgba(27,26,23,0.12)]">
          {matches.map((o, i) => (
            <li
              key={o.id} role="option" aria-selected={i === hi}
              onMouseDown={(e) => { e.preventDefault(); onPick(o); setOpen(false); }}
              onMouseEnter={() => setHi(i)}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3.5 ${i === hi ? "bg-brand-soft" : ""}`}
            >
              <span className="font-medium">{o.label}</span>
              {o.hint ? <span className={`text-[13px] ${o.tone === "danger" ? "text-danger" : o.tone === "ok" ? "text-brand" : "text-muted"}`}>{o.hint}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
