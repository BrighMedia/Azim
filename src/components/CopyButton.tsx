"use client";
import { useState } from "react";
import { Btn } from "./ui";

export default function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <Btn type="button" variant="ghost" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }}>{done ? "Copied" : "Copy message"}</Btn>;
}
