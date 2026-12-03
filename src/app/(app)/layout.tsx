import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/lib/auth";
import { getShop } from "@/lib/shop";
import { menuFor } from "@/lib/menu";
import Nav from "@/components/Nav";
import TabBar from "@/components/TabBar";
import NavProgress from "@/components/NavProgress";
import GlobalSearch from "@/components/GlobalSearch";
import { QuickViewProvider } from "@/components/QuickView";
import { Icon } from "@/components/ui";
import { signOut } from "@/app/actions/auth";
import InstallApp from "@/components/InstallApp";

export const dynamic = "force-dynamic";

const initials = (n: string) => n.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "SS";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [s, shop] = await Promise.all([requireSession(), getShop()]);
  const owner = s.role === "owner";
  const items = menuFor(owner);

  return (
    <QuickViewProvider>
      <Suspense fallback={null}><NavProgress /></Suspense>
      <div className="min-h-screen md:flex">
        {/* Tablet and desktop: blue sidebar (icons only on tablet) */}
        <aside className="sidebar-bg no-print hidden shrink-0 flex-col text-white md:sticky md:top-0 md:flex md:h-screen md:w-[76px] lg:w-[248px]">
          <Link href="/" className="flex items-center gap-3 border-b border-white/15 px-4 py-5 no-underline max-lg:justify-center lg:px-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[15px] font-extrabold text-brand">SS</span>
            <span className="flex flex-col max-lg:hidden">
              <span className="text-[17px] font-bold tracking-tight text-white">{shop.name}</span>
              <span className="text-[12px] text-[#D6E4F7]">{shop.tagline ?? ""}</span>
            </span>
          </Link>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4"><Nav items={items} /></div>
          <InstallApp />
          <div className="flex items-center gap-3 border-t border-white/15 px-4 py-4 max-lg:justify-center lg:px-5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-[13px] font-bold">{initials(s.name)}</span>
            <span className="flex min-w-0 flex-1 flex-col max-lg:hidden">
              <span className="truncate text-[14px] font-semibold">{s.name}</span>
              <span className="text-[12px] text-[#D6E4F7]">{owner ? "Owner" : "Billing"}</span>
            </span>
            <form action={signOut} className="max-lg:hidden">
              <button title="Sign out" aria-label="Sign out" className="flex size-10 cursor-pointer items-center justify-center rounded-xl border-0 bg-white/10 text-white hover:bg-white/20"><Icon name="out" /></button>
            </form>
          </div>
        </aside>

        <div className="min-w-0 flex-1 overflow-x-clip">
          {/* Tablet and desktop: top bar with search everywhere */}
          <header className="no-print sticky top-0 z-30 hidden h-[68px] items-center justify-between gap-4 border-b border-line bg-white/95 px-6 backdrop-blur md:flex lg:px-8">
            <GlobalSearch />
            <div className="flex items-center gap-2">
              <Link href="/sales/new" className="hidden min-h-11 items-center gap-2 rounded-xl bg-brand px-4 text-[14px] font-semibold text-white no-underline hover:bg-brand-dark lg:inline-flex"><Icon name="plus" size={16} />New sale</Link>
              <Link href="/reminders" aria-label="Reminders" className="flex size-11 items-center justify-center rounded-xl border border-line bg-white text-[#334155] no-underline hover:bg-[#F8FAFC]"><Icon name="bell" size={19} /></Link>
              <span title={s.name} className="flex size-10 items-center justify-center rounded-full bg-brand text-[13px] font-bold text-white">{initials(s.name)}</span>
            </div>
          </header>
          {/* Phone: blue top bar */}
          <header className="no-print sticky top-0 z-30 flex h-[60px] items-center justify-between bg-brand px-3 text-white md:hidden">
            <Link href="/" className="flex items-center gap-2.5 px-1 no-underline">
              <span className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[13px] font-extrabold text-brand">SS</span>
              <span className="text-[16px] font-bold text-white">{shop.name}</span>
            </Link>
            <div className="flex items-center">
              <GlobalSearch phone />
              <Link href="/reminders" aria-label="Reminders" className="flex size-11 items-center justify-center rounded-xl text-white no-underline"><Icon name="bell" size={20} /></Link>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-5 sm:px-6 md:px-8 md:pb-12 md:pt-7">{children}</main>
        </div>
        <TabBar />
      </div>
    </QuickViewProvider>
  );
}
