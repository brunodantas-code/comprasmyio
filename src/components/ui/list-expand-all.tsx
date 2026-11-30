import { Button } from "@/components/ui/button";
import { CdeDisclosureIcon } from "@/components/cde/cde-button";
import { useDisclosureGroup } from "./disclosure-group";

// Shared "Exibir tudo / Recolher tudo" control for collapsible lists.
// Always rendered in the top-right corner above the list it controls.
export function ListExpandAllToggle({ ids, expanded, setExpanded, ariaLabel, onToggle, className }: {
  ids: string[];
  expanded: ReadonlySet<string>;
  setExpanded: (next: Set<string>) => void;
  ariaLabel?: { open: string; close: string };
  onToggle?: (open: boolean) => void;
  className?: string;
}) {
  const groupOpen = useDisclosureGroup();
  if (!ids.length || groupOpen !== null) return null;
  const allOpen = ids.every(id => expanded.has(id));
  const label = ariaLabel ?? { open: "Recolher todos", close: "Exibir todos" };
  return <div data-list-expand-all className={`flex justify-end ${className ?? ""}`.trim()}>
    <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-xs" title={allOpen ? "Recolher tudo" : "Exibir tudo"} aria-label={allOpen ? label.open : label.close} aria-expanded={allOpen} onClick={() => {
      const next = new Set(expanded);
      for (const id of ids) { if (allOpen) next.delete(id); else next.add(id); }
      setExpanded(next);
      onToggle?.(!allOpen);
    }}>{allOpen ? "Recolher tudo" : "Exibir tudo"}<CdeDisclosureIcon open={allOpen} screen="components/ui/list-expand-all.tsx" /></Button>
  </div>;
}
