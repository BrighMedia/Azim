"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

export type NavItem = { href: string; label: string; icon: string; badge?: string };

export default function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1 max-md:flex-row max-md:overflow-x-auto max-md:pb-1">
      {items.map((it) => {
        const active = it.href === "/" ? path === "/" : path === it.href || path.startsWith(it.href + "/");
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14px] no-underline max-md:shrink-0 max-md:whitespace-nowrap ${
              active ? "bg-side-active font-semibold text-white" : "font-medium text-side-text hover:bg-side-active/60"
            }`}
          >
            <Icon name={it.icon} />
            {it.label}
            {it.badge ? <span className="ml-auto rounded-full bg-[#E9B25A] px-2 text-[12px] font-bold text-[#3A2403]">{it.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
