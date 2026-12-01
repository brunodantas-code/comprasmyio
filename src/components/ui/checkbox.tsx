import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { resolveCdeModel, useCdeStandards } from "@/components/cde/cde-button";
import { styleOf } from "@/components/cde/cde-render";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & { screen?: string }
>(({ className, screen, ...props }, ref) => {
  const { data } = useCdeStandards();
  const model = resolveCdeModel(data, "fields_selector", screen);
  const selected = data?.selected.some((row) => row.group_key === "fields_selector" && (row.is_primary || (screen ? (row.screens ?? []).includes(screen) : false)));
  const appearance = styleOf(model.style);
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "grid place-content-center peer h-4 w-4 shrink-0 rounded-sm border border-primary shadow cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
        className,
        selected ? model.className : undefined,
        selected ? appearance.cls : undefined,
      )}
      style={selected ? appearance.css : undefined}
      {...props}
    >
      <CheckboxPrimitive.Indicator className={cn("grid place-content-center text-current")}>
        <Check className="h-4 w-4" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
