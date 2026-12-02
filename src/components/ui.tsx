import Link from "next/link";
import type { ReactNode } from "react";

export const inputCls =
  "h-11 w-full rounded-[10px] border border-[#D8DEE8] bg-white px-3 text-[14px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
export const labelCls = "mb-1.5 block text-[13px] font-semibold text-[#475569]";

export function Card({ children, className = "", pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={`card-shadow min-w-0 rounded-[18px] border border-line bg-white ${pad ? "p-5" : ""} ${className}`}>{children}</section>;
}

export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[17px] font-bold tracking-tight">{children}</h2>
      {right}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[24px] font-bold leading-tight tracking-tight sm:text-[26px]">{title}</h1>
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
  ghost: "border border-[#D8DEE8] bg-white text-ink hover:bg-[#F1F4F9]",
  danger: "border border-danger bg-white text-danger hover:bg-danger-soft",
  money: "bg-money text-white hover:bg-ok",
  moneyOutline: "border border-money bg-white text-ok hover:bg-ok-soft",
} as const;
export type BtnVariant = keyof typeof btnVariants;

export function LinkBtn({ href, children, variant = "primary", className = "", target }: { href: string; children: ReactNode; variant?: BtnVariant; className?: string; target?: string }) {
  return <Link href={href} target={target} className={`${btnBase} ${btnVariants[variant]} ${className}`}>{children}</Link>;
}

export function Btn({ children, variant = "primary", className = "", ...rest }: { variant?: BtnVariant } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} className={`${btnBase} ${btnVariants[variant]} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${className}`}>{children}</button>;
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "due" | "warn" }) {
  const tones = { neutral: "bg-[#EEF2F7] text-[#475569]", ok: "bg-ok-soft text-ok", due: "bg-danger-soft text-danger", warn: "bg-warn-bg text-warn-ink" };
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
export const td = "border-b border-[#F1F4F9] px-3 py-2.5 align-middle";

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[#D8DEE8] px-4 py-8 text-center text-muted">{children}</div>;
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
    truck: <path d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />,
    tag: <path d="M3 12V3h9l9 9-9 9zM7.5 7.5h.01" />,
    phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
    edit: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
    trend: <path d="M3 17 9 11l4 4 8-8M15 7h6v6" />,
    cash: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 14.5h2" /></>,
    download: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
    refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    x: <path d="M6 6l12 12M18 6 6 18" />,
    out: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p[name]}
    </svg>
  );
}
