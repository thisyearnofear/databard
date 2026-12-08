"use client";

import Link from "next/link";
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
    <Link href={href} className={className} onClick={() => track("home_door_click", { door })}>
      {children}
    </Link>
  );
}
