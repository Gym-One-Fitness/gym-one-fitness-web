import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import tokens from "@/ui/tokens.json";

function luminance(hex: string) {
  expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  const channels = hex
    .slice(1)
    .match(/../g)!
    .map((pair) => {
      const value = Number.parseInt(pair, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("shared design tokens", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`${theme} theme meets text, control, border and focus contrast`, () => {
      const colours = tokens.themes[theme];
      for (const background of ["canvas", "surface"] as const) {
        for (const text of ["text", "muted", "action", "pressed", "error"] as const) {
          expect(contrast(colours[text], colours[background]), `${theme} ${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(colours.focus, colours[background]), `${theme} focus on ${background}`).toBeGreaterThanOrEqual(3);
        expect(contrast(colours.border, colours[background]), `${theme} border on ${background}`).toBeGreaterThanOrEqual(3);
      }
      expect(contrast(colours.onAction, colours.action), `${theme} onAction on action`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colours.onAction, colours.pressed), `${theme} onAction on pressed`).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("maps the shared palette and sizing values in the CSS tokens", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8").toLowerCase();
    for (const theme of Object.values(tokens.themes)) {
      for (const colour of Object.values(theme)) {
        expect(css).toContain(colour.toLowerCase());
      }
    }
    expect(css).toContain("--target-min: 48px");
    expect(css).toContain("--focus-width: 3px");
    expect(css).toContain("--focus-offset: 3px");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("forced-colors: active");
    expect(tokens.targetMin).toBe(48);
  });
});
