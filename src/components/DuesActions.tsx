"use client";
import { useState } from "react";
import { Icon } from "./ui";
import type { ShopInfo } from "@/lib/billing";
import { duesText, type DuesData } from "@/lib/printdoc";
import { printDoc } from "@/lib/directPrint";
import { todayIST } from "@/lib/format";

type PartyApi = { name: string; phone: string | null; balance: number; bills: DuesData["bills"]; shopInfo: ShopInfo };

/** Print what a party owes (every unpaid bill and the total), or send it on WhatsApp. Works from the panel or the party page. */
export default function DuesActions({ partyId, data, compact = false }: { partyId: number; data?: PartyApi; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function get(): Promise<DuesData | null> {
    let p = data;
    if (!p) {
      setBusy(true);
      const r = await fetch(`/api/quick/party/${partyId}`, { credentials: "same-origin", cache: "no-store" });
      setBusy(false);
      if (!r.ok) { setErr("Could not load the dues. Try again."); return null; }
      p = (await r.json()) as PartyApi;
    }
    return { shop: p.shopInfo, party: p.name, phone: p.phone, date: todayIST(), balance: p.balance, bills: [...p.bills].sort((a, b) => a.txn_date.localeCompare(b.txn_date)) };
  }
  const print = async (fmt: "80" | "a4") => { const d = await get(); if (d) await printDoc({ kind: "dues", d }, fmt === "a4" ? "a4" : undefined); };
  const wa = async () => {
    const d = await get();
    if (!d) return;
    const digits = (d.phone ?? "").replace(/\D/g, "").slice(-10);
    window.open(`https://wa.me/${digits ? `91${digits}` : ""}?text=${encodeURIComponent(duesText(d))}`, "_blank", "noopener");
  };
  const btn = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-[14px] font-semibold disabled:opacity-60";
  return (
    <div className={compact ? "grid grid-cols-3 gap-2" : "flex flex-wrap gap-2.5"}>
      <button type="button" disabled={busy} onClick={() => print("80")} className={`${btn} border-brand bg-brand text-white`}><Icon name="printer" size={16} />{compact ? "Dues 80mm" : "Print dues (receipt)"}</button>
      <button type="button" disabled={busy} onClick={() => print("a4")} className={`${btn} border-brand bg-white text-brand`}>{compact ? "Dues A4" : "Print dues (A4)"}</button>
      <button type="button" disabled={busy} onClick={wa} className={`${btn} border-money bg-white text-ok`}>{compact ? "WhatsApp" : "WhatsApp the dues"}</button>
      {err ? <span role="status" className="text-[13px] text-danger">{err}</span> : null}
    </div>
  );
}
