"use client";
import { useState } from "react";
import { Icon } from "./ui";

/** Opens WhatsApp with the message ready for a saved number or any number typed here. Nothing is sent without your tap. */
export default function ShareToNumber({ text, saved }: { text: string; saved: string[] }) {
  const [num, setNum] = useState("");
  const open = (n: string) => {
    const d = n.replace(/\D/g, "").slice(-10);
    window.open(`https://wa.me/${d.length === 10 ? `91${d}` : ""}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };
  return (
    <div className="flex flex-col gap-3">
      {saved.length ? saved.map((n) => (
        <button key={n} type="button" onClick={() => open(n)} className="flex min-h-12 cursor-pointer items-center justify-between rounded-xl border border-money bg-ok-soft px-4 text-[15px] font-semibold text-ok">
          <span>{n.slice(0, 5)} {n.slice(5)}</span><span className="flex items-center gap-1.5"><Icon name="chat" size={17} />Open in WhatsApp</span>
        </button>
      )) : <p className="text-[13px] text-muted">No saved numbers yet. Save the owner&apos;s number below, or type one here.</p>}
      <div className="flex gap-2">
        <input inputMode="tel" value={num} onChange={(e) => setNum(e.target.value)} placeholder="Another number" aria-label="Another WhatsApp number" className="h-12 min-w-0 flex-1 rounded-xl border border-[#D8DEE8] px-3 text-[15px] outline-none focus:border-brand" />
        <button type="button" disabled={num.replace(/\D/g, "").length < 10} onClick={() => open(num)} className="min-h-12 cursor-pointer rounded-xl border-0 bg-money px-4 text-[15px] font-semibold text-white disabled:opacity-50">Send</button>
      </div>
      <button type="button" onClick={() => open("")} className="min-h-11 cursor-pointer rounded-xl border border-line bg-white text-[14px] font-semibold text-[#334155]">Choose a contact in WhatsApp</button>
    </div>
  );
}
