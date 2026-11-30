"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

const tabs = [
  { href: "/", label: "Home", icon: "grid" },
  { href: "/parties", label: "Parties", icon: "users" },
  { href: "/sales/new", label: "New sale", icon: "plus", big: true },
  { href: "/items", label: "Stock", icon: "box" },
  { href: "/more", label: "More", icon: "gear" },
];

/** Phone-only bar fixed to the bottom, so the main actions are always under the thumb. */
export default function TabBar() {
  const path = usePathname();
  return (
    <nav aria-label="Quick menu" className="no-print fixed inset-x-0 bottom-0 z-30 flex h-16 items-stretch border-t border-line bg-white md:hidden">
      {tabs.map((t) => {
        const active = t.href === "/" ? path === "/" : path === t.href || (t.href !== "/sales/new" && path.startsWith(t.href + "/"));
        return (
          <Link key={t.href} href={t.href} prefetch aria-current={active ? "page" : undefined} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-medium no-underline">
            {t.big ? (
              <span className="-mt-6 flex size-14 items-center justify-center rounded-full bg-brand text-white shadow-lg"><Icon name="plus" size={26} /></span>
            ) : (
              <span className={active ? "text-brand" : "text-muted"}><Icon name={t.icon} size={22} /></span>
            )}
            <span className={t.big ? "text-brand" : active ? "text-brand" : "text-muted"}>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
