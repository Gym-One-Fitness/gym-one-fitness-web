"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

type RouteFocusState = {
  lastPath?: string;
  pendingPath?: string | null;
  heading?: HTMLElement | null;
  main?: HTMLElement | null;
};

declare global {
  interface Window {
    __gymOneRouteFocusState?: RouteFocusState;
  }
}

function state() {
  window.__gymOneRouteFocusState ??= {};
  return window.__gymOneRouteFocusState;
}

function isHidden(element: HTMLElement) {
  return Boolean(element.closest("[hidden], [inert], [aria-hidden='true']"));
}

function canMeasureLayout() {
  return document.body.getClientRects().length > 0;
}

function findHeading() {
  const headings = Array.from(document.querySelectorAll<HTMLElement>("#main-heading"));
  if (canMeasureLayout()) {
    return headings.find((heading) => !isHidden(heading) && heading.getClientRects().length > 0) ?? null;
  }
  return headings.find((heading) => !isHidden(heading)) ?? null;
}

function findMain() {
  const mains = Array.from(document.querySelectorAll<HTMLElement>("#main-content"));
  if (canMeasureLayout()) {
    return mains.find((main) => !isHidden(main) && main.getClientRects().length > 0) ?? null;
  }
  return mains.find((main) => !isHidden(main)) ?? null;
}

export function resetRouteFocusManager() {
  delete window.__gymOneRouteFocusState;
}

export function RouteFocusManager() {
  const pathname = usePathname();

  useEffect(() => {
    const focusState = state();

    if (focusState.lastPath === undefined) {
      focusState.lastPath = pathname;
      focusState.heading = findHeading();
      focusState.main = findMain();
      focusState.pendingPath = null;
      return;
    }

    if (focusState.lastPath !== pathname) {
      focusState.lastPath = pathname;
      focusState.pendingPath = pathname;
    }

    if (focusState.pendingPath !== pathname) {
      return;
    }

    const oldHeading = focusState.heading ?? null;
    const oldMain = focusState.main ?? null;
    let attempts = 0;
    let timer = 0;

    const focusWhenReady = () => {
      const heading = findHeading();
      const main = findMain();
      const measurable = canMeasureLayout();
      const headingIsFresh = heading !== null && (!measurable || heading !== oldHeading);
      const mainIsFresh = main !== null && (!measurable || main !== oldMain);

      if (headingIsFresh) {
        heading.focus();
        focusState.heading = heading;
        focusState.main = main;
        focusState.pendingPath = null;
        return;
      }

      attempts += 1;
      if (attempts === 40 && mainIsFresh) {
        main.focus();
        focusState.heading = heading;
        focusState.main = main;
        focusState.pendingPath = null;
        return;
      }

      if (attempts < 100) {
        timer = window.setTimeout(focusWhenReady, 16);
      }
    };

    timer = window.setTimeout(focusWhenReady, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
