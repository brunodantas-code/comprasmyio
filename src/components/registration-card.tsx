import { useId, useState, type ReactNode } from "react";
import { CdeDisclosureIcon } from "@/components/cde/cde-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Keep drafts mounted while only the card's presentation is collapsed. */
export function RegistrationCard({ title, children, actions, headerContent, open: controlledOpen, onOpenChange }: {
  title: string;
  children: ReactNode;
  actions?: (open: boolean) => ReactNode;
  headerContent?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const id = useId();
  const label = `${open ? "Recolher" : "Exibir"} ${title}`;
  return <Card data-registration-card={title}>
    <CardHeader className="flex flex-row items-center justify-between gap-2">
      <CardTitle className="min-w-0 break-words">{title}</CardTitle>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {actions?.(open)}
        <Button type="button" variant="ghost" size="compactIcon" aria-label={label} title={label} aria-expanded={open} aria-controls={id} onClick={() => { setLocalOpen(!open); onOpenChange?.(!open); }}>
          <CdeDisclosureIcon open={open} screen="components/registration-card.tsx" />
        </Button>
      </div>
    </CardHeader>
    <div id={id} hidden={!open}>
      <CardContent>{headerContent}{children}</CardContent>
    </div>
  </Card>;
}