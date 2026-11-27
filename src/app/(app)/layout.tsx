import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import Nav, { type NavItem } from "@/components/Nav";
import { signOut } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const owner = s.role === "owner";
  const [shop] = await sql<{ value: { name: string; tagline: string } }[]>`select value from app_settings where key = 'shop'`;

  const items: NavItem[] = [
    { href: "/", label: "Dashboard", icon: "grid" },
    { href: "/sales", label: "Sales", icon: "receipt" },
    ...(owner ? [{ href: "/purchases", label: "Purchases", icon: "bag" }] : []),
    { href: "/payments", label: "Payments", icon: "arrows" },
    ...(owner ? [{ href: "/expenses", label: "Expenses", icon: "wallet" }] : []),
    { href: "/parties", label: "Parties", icon: "users" },
    { href: "/reminders", label: "Reminders", icon: "bell" },
    { href: "/items", label: "Items and stock", icon: "box" },
    ...(owner ? [{ href: "/day-close", label: "Day close", icon: "lock" }, { href: "/reports", label: "Reports", icon: "chart" }, { href: "/whatsapp", label: "WhatsApp report", icon: "chat" }] : []),
    { href: "/settings/printers", label: "Printers", icon: "printer" },
    ...(owner ? [{ href: "/settings", label: "Settings", icon: "gear" }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-wrap items-stretch">
      <aside className="no-print min-w-0 max-w-full flex flex-[1_1_236px] flex-col gap-1 bg-side px-3.5 py-5 text-side-text md:max-w-[260px] max-md:basis-full max-md:flex-none max-md:py-3">
        <Link href="/" className="flex items-center gap-3 px-2.5 pb-5 pt-1 no-underline max-md:pb-2">
          <span className="flex size-10 items-center justify-center rounded-[11px] border border-[#3C6B50] bg-brand text-[15px] font-bold tracking-wide text-white">SS</span>
          <span className="flex flex-col">
            <span className="text-[15px] font-semibold text-white">{shop?.value.name ?? "S.S Tradings"}</span>
            <span className="text-[12px] text-[#9DB6A5]">{shop?.value.tagline ?? ""}</span>
          </span>
        </Link>
        <Nav items={items} />
        <div className="mt-auto border-t border-side-active px-2.5 pt-4 max-md:mt-1 max-md:flex max-md:items-center max-md:justify-between max-md:border-t-0 max-md:pt-1">
          <div className="text-[13px] font-semibold text-white">{s.name}</div>
          <div className="text-[12px] text-[#9DB6A5]">{owner ? "Owner access" : "Billing access"}</div>
          <form action={signOut}>
            <button className="mt-2 min-h-9 cursor-pointer rounded-lg border border-[#3C6B50] bg-transparent px-3 text-[13px] text-side-text hover:bg-side-active">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-[999_1_560px] px-5 py-6 sm:px-8">{children}</main>
    </div>
  );
}
