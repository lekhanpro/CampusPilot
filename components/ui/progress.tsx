import { cn } from "@/lib/utils";

export function Progress({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0, Math.min(100, value))} className={cn("h-2 w-full overflow-hidden rounded-full border border-border/60 bg-muted/58 backdrop-blur-xs", className)}>
      <div className="h-full rounded-full bg-primary/85 transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
