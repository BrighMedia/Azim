import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getShop } from "@/lib/shop";
import { menuFor } from "@/lib/menu";
import Nav from "@/components/Nav";
import TabBar from "@/components/TabBar";
import NavProgress from "@/components/NavProgress";
import { QuickViewProvider } from "@/components/QuickView";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [s, shop] = await Promise.all([requireSession(), getShop()]);
  const owner = s.role === "owner";
  const items = menuFor(owner);

  return (
    <QuickViewProvider>
    <div className="min-h-screen md:flex">
      <Suspense fallback={null}><NavProgress /></Suspense>
      {/* Tablet and desktop: sidebar (icons only on tablet) */}
      <aside className="no-print hidden shrink-0 flex-col gap-1 bg-side px-2.5 py-5 text-side-text md:sticky md:top-0 md:flex md:h-screen md:w-[72px] lg:w-[248px] lg:px-3.5">
        <Link href="/" className="flex items-center gap-3 px-1 pb-4 pt-1 no-underline max-lg:justify-center lg:px-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] border border-[#3C6B50] bg-brand text-[15px] font-bold tracking-wide text-white">SS</span>
          <span className="flex flex-col max-lg:hidden">
            <span className="text-[15px] font-semibold text-white">{shop.name}</span>
            <span className="text-[12px] text-[#9DB6A5]">{shop.tagline ?? ""}</span>
          </span>
        </Link>
        <div className="min-h-0 flex-1 overflow-y-auto"><Nav items={items} /></div>
        <div className="border-t border-side-active px-1 pt-3 max-lg:text-center lg:px-2.5">
          <div className="text-[13px] font-semibold text-white max-lg:hidden">{s.name}</div>
          <div className="text-[12px] text-[#9DB6A5] max-lg:hidden">{owner ? "Owner" : "Billing"}</div>
          <form action={signOut}>
            <button title="Sign out" className="mt-2 min-h-10 cursor-pointer rounded-lg border border-[#3C6B50] bg-transparent px-3 text-[13px] text-side-text hover:bg-side-active">
              <span className="lg:hidden">Out</span><span className="max-lg:hidden">Sign out</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1 overflow-x-clip">
        {/* Phone: slim top bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between bg-side px-4 text-white md:hidden">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            <span className="flex size-9 items-center justify-center rounded-[10px] border border-[#3C6B50] bg-brand text-[13px] font-bold text-white">SS</span>
            <span className="text-[15px] font-semibold text-white">{shop.name}</span>
          </Link>
          <span className="text-[13px] text-[#9DB6A5]">{s.name}</span>
        </header>
        <main className="px-4 pb-28 pt-5 sm:px-6 md:px-8 md:pb-10 md:pt-6">{children}</main>
      </div>
      <TabBar />
    </div>
    </QuickViewProvider>
  );
}
