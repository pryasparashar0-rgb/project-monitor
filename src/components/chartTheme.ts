import { useEffect, useState } from "react";

const KEYS = ["accent", "violet", "ok", "warn", "high", "bad", "muted", "faint", "line", "panel", "text"] as const;
export type Colors = Record<(typeof KEYS)[number], string>;

function read(): Colors {
  const cs = getComputedStyle(document.documentElement);
  return Object.fromEntries(KEYS.map((k) => [k, cs.getPropertyValue(`--${k}`).trim()])) as Colors;
}

/** Chart libraries need real colour values, so read the theme's CSS variables (and follow theme changes). */
export function useColors(): Colors {
  const [c, setC] = useState<Colors>(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setC(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return c;
}

export function levelColor(c: Colors, level: string): string {
  return ({ critical: c.bad, high: c.high, medium: c.warn, low: c.ok, done: c.accent, not_started: c.faint } as Record<string, string>)[level] ?? c.muted;
}

export const tooltipStyle = (c: Colors) => ({
  contentStyle: { background: c.panel, border: `1px solid ${c.line}`, borderRadius: 10, color: c.text, fontSize: 13 },
  labelStyle: { color: c.text, fontWeight: 600 },
  itemStyle: { color: c.text },
});
