"use client";

import { usePathname } from "next/navigation";
import { EvidenceLink } from "@/components/evidence/EvidenceLink";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DitherAvatar } from "@/components/dither-kit";

export function PublicReportHeader() {
  const pathname = usePathname();
  const linkClass = (active: boolean) =>
    `inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] sm:px-3 ${
      active ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
    }`;

  const items = [
    { href: "/earn", label: "Reports", active: pathname === "/earn" || pathname.startsWith("/earn/") || pathname === "/superteam", extra: "" },
    { href: "/agents", label: "Agents", active: pathname === "/agents" || pathname.startsWith("/probe"), extra: "" },
    { href: "/verify", label: "Verify", active: pathname === "/verify", extra: "" },
    { href: "/#divisions", label: "Connect", active: false, extra: "" },
  ];

  return (
    <header className="border-b border-[var(--border)] bg-[var(--bg)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
        <EvidenceLink
          href="/"
          className="flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap no-underline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          aria-label="DataBard home"
        >
          <DitherAvatar name="DataBard" size={22} animate={false} />
          <span className="font-display text-sm font-bold tracking-tight text-[var(--text)]">
            DataBard
          </span>
        </EvidenceLink>
        <nav aria-label="Reports navigation" className="flex min-w-0 flex-wrap items-center justify-end gap-1">
          {items.map((item) => (
            <EvidenceLink
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`${linkClass(item.active)}${item.extra ? ` ${item.extra}` : ""}`}
            >
              {item.label}
            </EvidenceLink>
          ))}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
