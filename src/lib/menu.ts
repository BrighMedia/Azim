import type { NavItem } from "@/components/Nav";

export function menuFor(owner: boolean): NavItem[] {
  return [
    { href: "/", label: "Dashboard", icon: "grid", group: "Daily" },
    { href: "/sales/new", label: "New sale", icon: "plus", group: "Daily" },
    { href: "/sales", label: "Sales", icon: "receipt", group: "Daily" },
    { href: "/payments", label: "Payments", icon: "arrows", group: "Daily" },
    { href: "/parties", label: "Parties", icon: "users", group: "Daily" },
    { href: "/items", label: "Stock", icon: "box", group: "Daily" },
    { href: "/price-list", label: "Price list", icon: "tag", group: "Daily" },
    ...(owner ? [
      { href: "/purchases", label: "Purchases", icon: "bag", group: "Office" },
      { href: "/expenses", label: "Expenses", icon: "wallet", group: "Office" },
      { href: "/reminders", label: "Reminders", icon: "bell", group: "Office" },
      { href: "/day-close", label: "Day close", icon: "lock", group: "Office" },
      { href: "/reports", label: "Reports", icon: "chart", group: "Office" },
      { href: "/whatsapp", label: "WhatsApp report", icon: "chat", group: "Office" },
    ] : [{ href: "/reminders", label: "Reminders", icon: "bell", group: "Office" }]),
    { href: "/settings/printers", label: "Printers", icon: "printer", group: "Setup" },
    ...(owner ? [{ href: "/settings", label: "Settings", icon: "gear", group: "Setup" }] : []),
  ];
}
