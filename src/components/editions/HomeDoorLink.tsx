"use client";

import { EvidenceLink } from "@/components/evidence/EvidenceLink";
import type { ReactNode } from "react";
import { track } from "@/lib/track";

export function HomeDoorLink({
  href,
  door,
  className,
  children,
}: {
  href: string;
  door: "reports" | "agents" | "connect" | "verify";
  className?: string;
  children: ReactNode;
}) {
  return (
    <EvidenceLink href={href} className={className} onClick={() => track("home_door_click", { door })}>
      {children}
    </EvidenceLink>
  );
}
