import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { menuFor } from "@/lib/menu";
import { signOut } from "@/app/actions/auth";
import { Icon, PageHeader } from "@/components/ui";
import InstallApp from "@/components/InstallApp";

export default async function More() {
  const s = await requireSession();
  const items = menuFor(s.role === "owner");
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div>
      <PageHeader title="Menu" sub={`${s.name}, ${s.role === "owner" ? "owner" : "billing"}`} />
      <div className="flex flex-col gap-5">
        <InstallApp variant="card" />
        {groups.map((g) => (
          <section key={g}>
            <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted">{g}</h2>
            <div className="grid grid-cols-2 gap-3">
              {items.filter((i) => i.group === g).map((i) => (
                <Link key={i.href} href={i.href} className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-white px-4 font-semibold text-ink no-underline">
                  <span className="text-brand"><Icon name={i.icon} size={22} /></span>{i.label}
                </Link>
              ))}
            </div>
          </section>
        ))}
        <form action={signOut}><button className="min-h-12 w-full cursor-pointer rounded-xl border border-[#D8DEE8] bg-white font-semibold">Sign out</button></form>
      </div>
    </div>
  );
}
