import { requireSession } from "@/lib/auth";
import { loadShop } from "@/lib/billdata";
import { Receipt80 } from "@/components/ReceiptView";
import AutoPrint from "@/components/AutoPrint";
import { sampleReceipt } from "@/lib/sample";

export const dynamic = "force-dynamic";

export default async function PrintTest({ searchParams }: { searchParams: Promise<{ fmt?: string; auto?: string }> }) {
  await requireSession();
  const sp = await searchParams;
  const fmt = sp.fmt === "58" ? "58" : "80";
  return (
    <>
      <style>{`@page{size:${fmt}mm auto;margin:0} body{margin:0}`}</style>
      <div style={fmt === "58" ? { zoom: 0.7 } : undefined}><Receipt80 r={sampleReceipt(await loadShop())} /></div>
      {sp.auto === "1" ? <AutoPrint /> : null}
    </>
  );
}
