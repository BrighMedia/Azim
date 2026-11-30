"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

export type NavItem = { href: string; label: string; icon: string; group?: string };

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

/** Sidebar: full labels on desktop, icons only on tablet. Hidden on phones (they use the bottom bar). */
export default function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  let lastGroup = "";
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((it) => {
        const active = isActive(path, it.href);
        const heading = it.group && it.group !== lastGroup ? it.group : null;
        if (it.group) lastGroup = it.group;
        return (
          <div key={it.href} className="contents">
            {heading ? <div className="mt-3 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#7F9A8A] max-lg:hidden">{heading}</div> : null}
            <Link
              href={it.href}
              title={it.label}
              aria-label={it.label}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14px] no-underline max-lg:justify-center ${
                active ? "bg-side-active font-semibold text-white" : "font-medium text-side-text hover:bg-side-active/60"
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
