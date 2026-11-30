import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { togglePermissionGroup, togglePermissionItem, type MenuPermissionGroup } from "@/lib/menu-permissions";

/**
 * Grade de checkboxes de menus e submenus de um aplicativo.
 *
 * O catálogo chega por propriedade: cada app tem a própria lista de telas, e o
 * Supply continua usando o catálogo dele. Assim a estrutura do Supply pode ser
 * replicada nos demais apps sem duplicar o componente.
 */
export function AppMenuPermissionSelector({
  groups,
  value,
  onChange,
  disabled = false,
  highlightedKeys = new Set<string>(),
}: {
  groups: MenuPermissionGroup[];
  value: Set<string>;
  onChange: (next: Set<string>) => void;
  disabled?: boolean;
  highlightedKeys?: Set<string>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map((group) => (
        <div key={group.key} className="space-y-2 rounded-md border border-border p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox
              checked={value.has(group.key)}
              disabled={disabled}
              onCheckedChange={(checked) => onChange(togglePermissionGroup(value, group, checked === true))}
            />
            {group.label}
          </label>
          {group.children.length > 0 ? (
            <div className="grid content-start gap-2 border-l border-border pl-4">
              {group.children.map((child) => (
                <label
                  key={child.key}
                  className={cn(
                    "flex items-center gap-2 rounded px-1 py-0.5 text-sm text-muted-foreground",
                    highlightedKeys.has(child.key) && "bg-primary/15 font-medium text-foreground",
                  )}
                >
                  <Checkbox
                    checked={value.has(child.key)}
                    disabled={disabled}
                    onCheckedChange={(checked) => onChange(togglePermissionItem(value, group, child.key, checked === true))}
                  />
                  {child.label}
                </label>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
