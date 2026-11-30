import type { ReceiptData } from "@/lib/billing";
import { dmy, plain2 } from "@/lib/format";

const dash = <div className="my-2 border-t border-dashed border-ink" />;

/** 80 mm thermal receipt. Used for the live preview, the print page and the browser print dialog. */
export function Receipt80({ r }: { r: ReceiptData }) {
  return (
    <div className="mx-auto w-[300px] max-w-full bg-white px-4 pb-6 pt-5 text-[12.5px] leading-[1.5] text-ink" style={{ fontFamily: "'Courier New', ui-monospace, monospace" }}>
      <div className="text-center text-[16px] font-bold tracking-wide">{r.shop.name.toUpperCase()}</div>
      {r.shop.tagline ? <div className="text-center">{r.shop.tagline}</div> : null}
      {r.shop.address ? <div className="text-center">{r.shop.address}</div> : null}
      {r.shop.phone ? <div className="text-center">Ph: {r.shop.phone}</div> : null}
      {dash}
      <div className="flex justify-between"><span>{r.title} {r.number}</span><span>{dmy(r.date)}</span></div>
      {r.title === "Estimate" ? <div className="text-center text-[11px] uppercase tracking-wide">Estimate only, not a tax invoice</div> : null}
      <div>Party: {r.partyName}</div>
      {dash}
      {r.lines.map((l, i) => (
        <div key={i} className={i ? "mt-1" : ""}>
          <div className="font-bold">{l.name}</div>
          <div className="flex justify-between"><span>{l.qty} {l.unit} x {plain2(l.rate)}</span><span>{plain2(l.amount)}</span></div>
        </div>
      ))}
      {dash}
      {r.extraCharge ? <div className="flex justify-between"><span>{r.extraName || "Extra"}</span><span>{plain2(r.extraCharge)}</span></div> : null}
      <div className="flex justify-between"><span>Subtotal</span><span>{plain2(r.subtotal + r.extraCharge)}</span></div>
      {r.roundOff ? <div className="flex justify-between"><span>Round off</span><span>{plain2(r.roundOff)}</span></div> : null}
      <div className="mt-1 flex justify-between text-[15px] font-bold"><span>TOTAL</span><span>{plain2(r.total)}</span></div>
      {r.paid > 0 ? <div className="mt-1 flex justify-between"><span>Received ({r.mode})</span><span>{plain2(r.paid)}</span></div> : null}
      {r.balance > 0 ? <div className="flex justify-between font-bold"><span>Balance due</span><span>{plain2(r.balance)}</span></div> : null}
      {r.prevBalance !== null && r.prevBalance !== 0 ? (
        <>
          {dash}
          <div className="flex justify-between"><span>Previous balance</span><span>{plain2(r.prevBalance)}</span></div>
          <div className="flex justify-between font-bold"><span>Total outstanding</span><span>{plain2(r.prevBalance + r.balance)}</span></div>
        </>
      ) : null}
      {dash}
      <div className="text-center">{r.shop.footer ?? "Thank you. Visit again."}</div>
    </div>
  );
}

/** A4 estimate for the office printer. */
export function InvoiceA4({ r }: { r: ReceiptData }) {
  return (
    <div className="mx-auto w-[794px] max-w-full bg-white p-10 text-[13px] text-ink">
      <div className="flex items-start justify-between border-b-2 border-ink pb-4">
        <div>
          <div className="text-[24px] font-bold tracking-wide">{r.shop.name.toUpperCase()}</div>
          {r.shop.tagline ? <div>{r.shop.tagline}</div> : null}
          {r.shop.address ? <div>{r.shop.address}</div> : null}
          {r.shop.phone ? <div>Phone: {r.shop.phone}</div> : null}
        </div>
        <div className="text-right">
          <div className="text-[20px] font-bold uppercase">{r.title}</div>
          {r.title === "Estimate" ? <div className="text-[11px] uppercase tracking-wide text-muted">Not a tax invoice</div> : null}
          <div>No. {r.number}</div>
          <div>Date: {dmy(r.date)}</div>
        </div>
      </div>
      <div className="mt-4"><span className="text-muted">Billed to: </span><span className="text-[15px] font-bold">{r.partyName}</span></div>
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-b border-ink text-left text-[12px] uppercase">
            <th className="py-2">#</th><th>Item</th><th className="text-right">Qty</th><th>Unit</th><th className="text-right">Rate</th><th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i} className="border-b border-[#ddd]">
              <td className="py-2">{i + 1}</td><td className="font-semibold">{l.name}</td>
              <td className="text-right">{l.qty}</td><td className="pl-2">{l.unit}</td>
              <td className="text-right">{plain2(l.rate)}</td><td className="text-right">{plain2(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ml-auto mt-4 w-[280px]">
        <div className="flex justify-between py-0.5"><span>Subtotal</span><span>{plain2(r.subtotal)}</span></div>
        {r.extraCharge ? <div className="flex justify-between py-0.5"><span>{r.extraName || "Extra"}</span><span>{plain2(r.extraCharge)}</span></div> : null}
        {r.roundOff ? <div className="flex justify-between py-0.5"><span>Round off</span><span>{plain2(r.roundOff)}</span></div> : null}
        <div className="mt-1 flex justify-between border-t border-ink py-1 text-[16px] font-bold"><span>Total</span><span>₹{plain2(r.total)}</span></div>
        {r.paid > 0 ? <div className="flex justify-between py-0.5"><span>Received ({r.mode})</span><span>{plain2(r.paid)}</span></div> : null}
        {r.balance > 0 ? <div className="flex justify-between py-0.5 font-bold"><span>Balance due</span><span>{plain2(r.balance)}</span></div> : null}
        {r.prevBalance ? <div className="flex justify-between py-0.5"><span>Previous balance</span><span>{plain2(r.prevBalance)}</span></div> : null}
        {r.prevBalance ? <div className="flex justify-between py-0.5 font-bold"><span>Total outstanding</span><span>{plain2(r.prevBalance + r.balance)}</span></div> : null}
      </div>
      <div className="mt-10 border-t border-[#ccc] pt-3 text-center text-muted">{r.shop.footer ?? "Thank you. Visit again."}</div>
    </div>
  );
}
