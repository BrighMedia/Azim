"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

export type NavItem = { href: string; label: string; icon: string; group?: string };

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

/** Sidebar: full labels on desktop, icons only on tablet. Hidden on phones (they use the bottom bar). */
export default function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  // Only the closest match lights up (New sale, not Sales, on /sales/new).
  const best = items.filter((it) => isActive(path, it.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  let lastGroup = "";
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((it) => {
        const active = it.href === best;
        const heading = it.group && it.group !== lastGroup ? it.group : null;
        if (it.group) lastGroup = it.group;
        return (
          <div key={it.href} className="contents">
            {heading ? <div className="mt-4 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#BFD3EE] max-lg:hidden">{heading}</div> : null}
            <Link
              href={it.href}
              title={it.label}
              aria-label={it.label}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14px] no-underline max-lg:justify-center ${
                active ? "bg-side-active font-semibold text-white shadow-[0_1px_2px_rgba(0,0,0,0.15)]" : "font-medium text-side-text hover:bg-white/10"
              }`}
            >
              <Icon name={it.icon} />
              <span className="max-lg:hidden">{it.label}</span>
            </Link>
          </div>
        );
      })}
    </nav>
  );
}
