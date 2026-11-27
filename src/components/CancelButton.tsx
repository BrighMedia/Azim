"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn } from "./ui";
import { cancelTxn } from "@/app/actions/billing";

export default function CancelButton({ id, label = "Cancel bill" }: { id: number; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Btn type="button" variant="danger" disabled={busy}
      onClick={async () => {
        if (!confirm("Cancel this entry? Stock and the party's balance will be corrected. This cannot be undone.")) return;
        setBusy(true);
        await cancelTxn(id);
        router.refresh();
        setBusy(false);
      }}>{label}</Btn>
  );
}
