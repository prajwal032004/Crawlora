"use client";
import { Switch as RSwitch, Tabs as RTabs, Tooltip as RTooltip } from "radix-ui";
import { Check, Copy, Loader2 } from "lucide-react";
import { forwardRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import type { Severity } from "@sitelens/core";
import { cn, scoreTone, SEV_STYLES, TONE_TEXT, TONE_VAR } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
const BTN: Record<ButtonVariant, string> = {
  primary: "bg-fg text-bg hover:opacity-90 shadow-sm",
  secondary: "bg-sunken text-fg hover:bg-line border border-line",
  outline: "border border-line-strong text-fg hover:bg-sunken",
  ghost: "text-muted hover:text-fg hover:bg-sunken",
  danger: "bg-bad text-white hover:opacity-90",
};
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ className, variant = "primary", size = "md", loading, children, disabled, ...props }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-[background,opacity,color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-9 px-4 text-sm",
        size === "lg" && "h-11 px-5 text-[15px]",
        size === "icon" && "h-8 w-8",
        BTN[variant],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn("h-9 w-full rounded-lg border border-line bg-elev px-3 text-sm text-fg placeholder:text-subtle outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]", className)}
      {...props}
    />
  );
});

export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card", className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action, className, as: Heading = "h2" }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string; as?: "h2" | "h3" }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-line px-5 py-3.5", className)}>
      <div className="min-w-0">
        <Heading className="text-sm font-semibold text-fg">{title}</Heading>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, className, tone = "neutral" }: { children: ReactNode; className?: string; tone?: "neutral" | "accent" | "good" | "warn" | "bad" }) {
  const tones = {
    neutral: "bg-sunken text-muted border-line",
    accent: "bg-accent-soft text-accent border-transparent",
    good: "bg-good/12 text-good border-transparent",
    warn: "bg-warn/15 text-warn border-transparent",
    bad: "bg-bad/12 text-bad border-transparent",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none", tones[tone], className)}>{children}</span>;
}

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const s = SEV_STYLES[severity];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide", s.bg, s.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

export function ScoreRing({ score, size = 120, stroke = 9, label }: { score: number | null; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const tone = scoreTone(score);
  const pct = score === null ? 0 : score / 100;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label ?? "Score"}: ${score ?? "not measured"}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={TONE_VAR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn("font-semibold tabular-nums tracking-tight", TONE_TEXT[tone])} style={{ fontSize: size * 0.3 }}>
          {score ?? "–"}
        </span>
        {label && <span className="text-[11px] text-muted">{label}</span>}
      </div>
    </div>
  );
}

export function ScoreBar({ score }: { score: number | null }) {
  const tone = scoreTone(score);
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${score ?? 0}%`, background: TONE_VAR[tone] }} />
    </div>
  );
}

export const Tabs = RTabs.Root;
export function TabsList({ className, children }: { className?: string; children: ReactNode }) {
  return <RTabs.List className={cn("flex items-center gap-1 overflow-x-auto scroll-thin", className)}>{children}</RTabs.List>;
}
export function TabsTrigger({ value, children, className }: { value: string; children: ReactNode; className?: string }) {
  return (
    <RTabs.Trigger
      value={value}
      className={cn(
        "relative inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium text-muted transition hover:text-fg data-[state=active]:text-fg data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-[9px] data-[state=active]:after:h-[2px] data-[state=active]:after:rounded-full data-[state=active]:after:bg-accent",
        className,
      )}
    >
      {children}
    </RTabs.Trigger>
  );
}
export const TabsContent = RTabs.Content;

export function Switch({ checked, onCheckedChange, id, disabled }: { checked: boolean; onCheckedChange: (v: boolean) => void; id?: string; disabled?: boolean }) {
  return (
    <RSwitch.Root
      id={id}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
      className="relative h-5 w-9 shrink-0 rounded-full bg-line-strong transition data-[state=checked]:bg-accent disabled:opacity-50"
    >
      <RSwitch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition data-[state=checked]:translate-x-[18px]" />
    </RSwitch.Root>
  );
}

export function Tip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <RTooltip.Root delayDuration={250}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content sideOffset={6} className="z-50 max-w-xs rounded-md border border-line bg-elev px-2.5 py-1.5 text-xs text-fg shadow-card">
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export function CopyButton({ text, className, label }: { text: string; className?: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-sunken hover:text-fg", className)}
      aria-label="Copy to clipboard"
    >
      {done ? <Check className="h-3.5 w-3.5 text-good" /> : <Copy className="h-3.5 w-3.5" />}
      {label && <span>{done ? "Copied" : label}</span>}
    </button>
  );
}

export function CodeBlock({ code, language, title, maxHeight = 360 }: { code: string; language?: string; title?: string; maxHeight?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-sunken">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-[11px] text-muted">{title ?? language}</span>
        <CopyButton text={code} label="Copy" />
      </div>
      <pre className="scroll-thin overflow-auto p-3 font-mono text-[12px] leading-relaxed text-fg" style={{ maxHeight }}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function EmptyState({ title, description, icon, action, scribble }: { title: string; description?: ReactNode; icon?: ReactNode; action?: ReactNode; scribble?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-sunken text-muted">{icon}</div>}
      <h3 className="display text-2xl text-fg">{title}</h3>
      {scribble && <p className="scribble mt-1 text-lg">{scribble}</p>}
      {description && <div className="mt-2 max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-fg">{value}</div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-subtle">{hint}</div>}
    </div>
  );
}

export function Field({ label, description, children, htmlFor }: { label: string; description?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-sm font-medium text-fg">
          {label}
        </label>
        {description && <div className="mt-0.5 text-[13px] text-muted">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Select({ value, onChange, options, className, id }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string; id?: string }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn("h-9 rounded-lg border border-line bg-elev px-2.5 text-sm text-fg outline-none focus:border-accent", className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Branded spinner: a lens ring with a sweeping accent arc. */
export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-block h-5 w-5", className)}>
      <svg viewBox="0 0 24 24" className="h-full w-full animate-spin [animation-duration:900ms]" fill="none">
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" />
        <path d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Full-area loader with a short message, used for route and tab transitions. */
export function PageLoader({ message = "Loading…", className }: { message?: string; className?: string }) {
  return (
    <div className={cn("flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-muted", className)}>
      <Spinner className="h-8 w-8 text-fg" />
      <span className="animate-pulse">{message}</span>
    </div>
  );
}

/** Skeleton block for content that is still loading. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-sunken", className)} aria-hidden />;
}
