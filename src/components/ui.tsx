import Link from "next/link";
import type { ReactNode } from "react";

export const inputCls =
  "h-11 w-full rounded-[10px] border border-[#D4CEC0] bg-white px-3 text-[14px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
export const labelCls = "mb-1.5 block text-[13px] font-semibold text-[#4F4B43]";

export function Card({ children, className = "", pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={`min-w-0 rounded-[14px] border border-line bg-white ${pad ? "p-5" : ""} ${className}`}>{children}</section>;
}

export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[16px] font-semibold">{children}</h2>
      {right}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
        {sub ? <p className="mt-1 text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

const btnBase = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-semibold no-underline transition-colors";
const btnVariants = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  outline: "border border-brand bg-white text-brand hover:bg-brand-soft",
  ghost: "border border-[#D4CEC0] bg-white text-ink hover:bg-[#F2EFE8]",
  danger: "border border-danger bg-white text-danger hover:bg-danger-soft",
} as const;
export type BtnVariant = keyof typeof btnVariants;

export function LinkBtn({ href, children, variant = "primary", className = "", target }: { href: string; children: ReactNode; variant?: BtnVariant; className?: string; target?: string }) {
  return <Link href={href} target={target} className={`${btnBase} ${btnVariants[variant]} ${className}`}>{children}</Link>;
}

export function Btn({ children, variant = "primary", className = "", ...rest }: { variant?: BtnVariant } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} className={`${btnBase} ${btnVariants[variant]} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${className}`}>{children}</button>;
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "due" | "warn" }) {
  const tones = { neutral: "bg-[#EEEBE3] text-[#4F4B43]", ok: "bg-brand-soft text-brand", due: "bg-[#FBE4E1] text-[#A32017]", warn: "bg-[#FBEFD8] text-[#7A430A]" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

export function Table({ children, min = 640 }: { children: ReactNode; min?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[14px]" style={{ minWidth: min }}>{children}</table>
    </div>
  );
}
export const th = "border-b border-line px-3 py-2 text-left text-[12px] font-semibold text-muted";
export const td = "border-b border-[#F2EFE8] px-3 py-2.5 align-middle";

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[#D4CEC0] px-4 py-8 text-center text-muted">{children}</div>;
}

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "ok" | "danger" }) {
  const t = { warn: "border-warn-line bg-warn-bg text-warn-ink", ok: "border-brand/30 bg-brand-soft text-brand-dark", danger: "border-danger/30 bg-danger-soft text-danger" };
  return <div className={`rounded-xl border px-4 py-3 text-[13px] ${t[tone]}`}>{children}</div>;
}

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const p: Record<string, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
    bag: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8a3 3 0 0 1 6 0" /></>,
    arrows: <path d="M4 8h14l-3-3M20 16H6l3 3" />,
    wallet: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 14.5h2" /></>,
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.2.6 3.5 2.4 3.5 5.6" /></>,
    box: <><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>,
    chart: <><path d="M4 20V4M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
    chat: <path d="M4 5h16v11H9l-5 4z" />,
    printer: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    alert: <><path d="M12 3 2 20h20z" /><path d="M12 10v5M12 17.5v.5" /></>,
    lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
    bell: <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></>,
    check: <path d="m5 12 5 5 9-10" />,
    back: <path d="M15 5l-7 7 7 7" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p[name]}
    </svg>
  );
}
