"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

type ReturnTrigger = {
  originPath: string;
  selector: string;
};

type RouteFocusState = {
  lastPath?: string;
  pendingPath?: string | null;
  heading?: HTMLElement | null;
  main?: HTMLElement | null;
  returnTrigger?: ReturnTrigger | null;
};

declare global {
  interface Window {
    __gymOneRouteFocusState?: RouteFocusState;
  }
}

const PATH_STORAGE_KEY = "gym-one-fitness:route-focus-path";
const TRIGGER_STORAGE_KEY = "gym-one-fitness:route-focus-trigger";

function state() {
  window.__gymOneRouteFocusState ??= {};
  return window.__gymOneRouteFocusState;
}

function readStorage(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

function parseTrigger(value: string | null): ReturnTrigger | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "originPath" in parsed &&
      "selector" in parsed &&
      typeof parsed.originPath === "string" &&
      typeof parsed.selector === "string"
    ) {
      return { originPath: parsed.originPath, selector: parsed.selector };
    }
  } catch {
    return null;
  }
  return null;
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

function findTrigger(selector: string) {
  const triggers = Array.from(document.querySelectorAll<HTMLElement>(selector));
  if (canMeasureLayout()) {
    return triggers.find((trigger) => !isHidden(trigger) && trigger.getClientRects().length > 0) ?? null;
  }
  return triggers.find((trigger) => !isHidden(trigger)) ?? null;
}

export function resetRouteFocusManager() {
  delete window.__gymOneRouteFocusState;
  writeStorage(PATH_STORAGE_KEY, null);
  writeStorage(TRIGGER_STORAGE_KEY, null);
}

export function RouteFocusManager() {
  const pathname = usePathname();

  useEffect(() => {
    const rememberTrigger = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const trigger = event.target.closest<HTMLAnchorElement>("a[data-portal-trigger]");
      const triggerKey = trigger?.dataset.portalTrigger;
      if (!trigger || !triggerKey) return;

      const returnTrigger: ReturnTrigger = {
        originPath: window.location.pathname,
        selector: `[data-portal-trigger="${triggerKey}"]`,
      };
      state().returnTrigger = returnTrigger;
      writeStorage(TRIGGER_STORAGE_KEY, JSON.stringify(returnTrigger));
    };

    document.addEventListener("click", rememberTrigger, true);
    return () => document.removeEventListener("click", rememberTrigger, true);
  }, []);

  useEffect(() => {
    const focusState = state();
    const storedPath = readStorage(PATH_STORAGE_KEY);
    const storedTrigger = parseTrigger(readStorage(TRIGGER_STORAGE_KEY));
    if (!focusState.returnTrigger && storedTrigger) {
      focusState.returnTrigger = storedTrigger;
    }

    let loadedFromAnotherPath = false;
    if (focusState.lastPath === undefined) {
      focusState.lastPath = pathname;
      loadedFromAnotherPath = storedPath !== null && storedPath !== pathname;
      focusState.heading = loadedFromAnotherPath ? null : findHeading();
      focusState.main = loadedFromAnotherPath ? null : findMain();
      focusState.pendingPath = loadedFromAnotherPath ? pathname : null;
    } else if (focusState.lastPath !== pathname) {
      focusState.lastPath = pathname;
      focusState.pendingPath = pathname;
    }

    writeStorage(PATH_STORAGE_KEY, pathname);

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
      const returnTrigger = focusState.returnTrigger;

      if (returnTrigger && returnTrigger.originPath === pathname) {
        const trigger = findTrigger(returnTrigger.selector);
        if (trigger) {
          trigger.focus();
          focusState.returnTrigger = null;
          writeStorage(TRIGGER_STORAGE_KEY, null);
          focusState.heading = heading;
          focusState.main = main;
          focusState.pendingPath = null;
          return;
        }
      }

      const headingIsFresh = heading !== null && (!measurable || heading !== oldHeading);
      if (headingIsFresh) {
        heading.focus();
        focusState.heading = heading;
        focusState.main = main;
        focusState.pendingPath = null;
        return;
      }

      attempts += 1;
      const mainIsFresh = main !== null && (!measurable || main !== oldMain);
      if (attempts === 40 && mainIsFresh) {
        main.focus();
        focusState.returnTrigger = null;
        writeStorage(TRIGGER_STORAGE_KEY, null);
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
