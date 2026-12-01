import { cn } from "@/lib/utils";

// Compact "label + value" readout kept on the same line as a screen title,
// so a summary never needs its own card above the list.
export function InlineStat({ label, value, className }: { label: string; value: string; className?: string }) {
  return <p className={cn("flex items-baseline gap-2 whitespace-nowrap text-sm", className)}>
    <span className="text-muted-foreground">{label}</span>
    <span className="shrink-0 font-bold text-foreground">{value}</span>
  </p>;
}
