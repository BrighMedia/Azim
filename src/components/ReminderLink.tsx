"use client";
import { logReminder } from "@/app/actions/parties";

export default function ReminderLink({ href, partyId, amount, label = "Remind on WhatsApp" }: { href: string; partyId: number; amount: number; label?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" onClick={() => { void logReminder(partyId, amount); }}
      className="inline-flex min-h-10 items-center rounded-xl bg-brand px-4 text-[13px] font-semibold text-white no-underline hover:bg-brand-dark">{label}</a>
  );
}
