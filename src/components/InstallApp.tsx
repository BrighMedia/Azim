"use client";
import { useEffect, useState } from "react";
import { Icon } from "./ui";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Registers the service worker and offers "Install app" where the browser allows it (Chrome, Edge, Android, Samsung).
 *  On iPhone and iPad Safari, which has no install button, it shows the two Share-menu steps instead. */
export default function InstallApp({ variant = "sidebar" }: { variant?: "sidebar" | "card" }) {
  const [prompt, setPrompt] = useState<BIP | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BIP); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (installed || (!prompt && !ios)) return null;
  const install = async () => {
    if (prompt) { await prompt.prompt(); await prompt.userChoice; setPrompt(null); }
    else setShowIos((v) => !v);
  };
  const box = variant === "sidebar"
    ? "flex w-full min-h-11 cursor-pointer items-center gap-3 rounded-[10px] border border-white/25 bg-white/10 px-3 text-[14px] font-semibold text-white hover:bg-white/20 max-lg:justify-center"
    : "inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-0 bg-brand px-5 text-[15px] font-bold text-white";
  return (
    <div className={variant === "sidebar" ? "px-3 pb-3" : ""}>
      <button type="button" onClick={install} className={box} title="Install app"><Icon name="download" size={18} /><span className={variant === "sidebar" ? "max-lg:hidden" : ""}>Install app</span></button>
      {showIos ? (
        <div className={`mt-2 rounded-xl p-3 text-[13px] leading-relaxed ${variant === "sidebar" ? "bg-white/10 text-white" : "border border-line bg-white text-[#334155]"}`}>
          On iPhone or iPad: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.
        </div>
      ) : null}
    </div>
  );
}
