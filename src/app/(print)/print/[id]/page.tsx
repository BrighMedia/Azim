import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { loadReceipt, loadTxn } from "@/lib/billdata";
import { InvoiceA4, Receipt80 } from "@/components/ReceiptView";
import AutoPrint from "@/components/AutoPrint";

export const dynamic = "force-dynamic";

export default async function PrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fmt?: string; auto?: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const t = await loadTxn(Number(id));
  if (!t) notFound();
  if (session.role !== "owner" && !["sale", "sale_return"].includes(t.kind)) notFound();
  const r = await loadReceipt(t);
  const fmt = sp.fmt === "a4" ? "a4" : sp.fmt === "58" ? "58" : "80";
  return (
    <>
      <style>{fmt === "a4" ? "@page{size:A4;margin:12mm}" : `@page{size:${fmt}mm auto;margin:0} body{margin:0}`}</style>
      {fmt === "a4" ? <InvoiceA4 r={r} /> : <div style={fmt === "58" ? { zoom: 0.7 } : undefined}><Receipt80 r={r} /></div>}
      {sp.auto === "1" ? <AutoPrint /> : null}
    </>
  );
}
