import type { Severity } from "@sitelens/core";

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code: number, close = 39) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[${close}m` : s);

export const c = {
  bold: wrap(1, 22),
  dim: wrap(2, 22),
  red: wrap(31),
  green: wrap(32),
  yellow: wrap(33),
  blue: wrap(34),
  magenta: wrap(35),
  cyan: wrap(36),
  gray: wrap(90),
};

export const log = (s: string) => process.stderr.write(`${s}\n`);

export function progressLine(s: string, done = false) {
  if (!process.stderr.isTTY) return;
  const width = (process.stderr.columns ?? 100) - 1;
  process.stderr.write(`\r\x1b[2K${s.slice(0, width)}${done ? "\r\x1b[2K" : ""}`);
}

export const scoreColor = (s: number) => (s >= 90 ? c.green : s >= 50 ? c.yellow : c.red);
export const sevColor = (s: Severity) => ({ critical: c.red, high: c.magenta, medium: c.yellow, low: c.blue, info: c.gray })[s];
