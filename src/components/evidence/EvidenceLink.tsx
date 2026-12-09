"use client";

import Link from "next/link";
import {
  forwardRef,
  useCallback,
  type AnchorHTMLAttributes,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useEvidenceNavigation } from "./EvidenceVeilProvider";
import {
  isInternalTransitionHref,
  type EvidenceTransitionKind,
} from "@/lib/evidence-transitions";

export interface EvidenceLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  transition?: EvidenceTransitionKind;
  children?: ReactNode;
}

/**
 * Drop-in `<Link>` that plays the route-pair veil through the mounted
 * `EvidenceVeilProvider`. With no provider (SSR, renderToStaticMarkup tests)
 * it degrades to a completely ordinary Next `<Link>`.
 */
export const EvidenceLink = forwardRef(function EvidenceLink(
  { href, transition, onClick, onPointerEnter, onFocus, target, children, ...rest }: EvidenceLinkProps,
  ref: Ref<HTMLAnchorElement>,
) {
  const nav = useEvidenceNavigation();
  const internal = isInternalTransitionHref(href);

  const handlePointerEnter = useCallback(
    (event: PointerEvent<HTMLAnchorElement>) => {
      onPointerEnter?.(event);
      if (internal) nav?.prefetch(href);
    },
    [href, internal, nav, onPointerEnter],
  );

  const handleFocus = useCallback(
    (event: FocusEvent<HTMLAnchorElement>) => {
      onFocus?.(event);
      if (internal) nav?.prefetch(href);
    },
    [href, internal, nav, onFocus],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (
        !nav ||
        !internal ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        target === "_blank" ||
        href.startsWith("#")
      ) {
        return;
      }
      event.preventDefault();
      const { clientX, clientY } = event;
      const origin = clientX === 0 && clientY === 0
        ? (() => {
            const rect = event.currentTarget.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          })()
        : { x: clientX, y: clientY };
      nav.navigate({ href, origin, transition });
    },
    [href, internal, nav, onClick, target, transition],
  );

  return (
    <Link
      ref={ref}
      href={href}
      target={target}
      onClick={handleClick}
      onPointerEnter={handlePointerEnter}
      onFocus={handleFocus}
      {...rest}
    >
      {children}
    </Link>
  );
});
