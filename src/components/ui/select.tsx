"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

import { cn } from "@/lib/utils";
import { resolveCdeModel, useCdeStandards } from "@/components/cde/cde-button";
import { styleOf } from "@/components/cde/cde-render";
import { useFieldContentWidth } from './field-content-width';
import { Input } from './input';
import { dropdownSearchScore } from '@/lib/dropdown-search';

const SelectSearchContext = React.createContext("");
const SelectOpenContext = React.createContext(false);

const SelectWidthContext = React.createContext<string[]>([]);
function selectOptionTexts(node: React.ReactNode): string[] {
  return React.Children.toArray(node).flatMap(child => {
    if (!React.isValidElement<{ children?: React.ReactNode; textValue?: string }>(child)) return [];
    if (child.type === SelectItem) return [child.props.textValue ?? textOf(child.props.children)];
    return selectOptionTexts(child.props.children);
  });
}
function textOf(node: React.ReactNode): string {
  return React.Children.toArray(node).map(child => typeof child === 'string' || typeof child === 'number' ? String(child) : React.isValidElement<{ children?: React.ReactNode }>(child) ? textOf(child.props.children) : '').join('');
}

const SelectFontContext = React.createContext<{ format: React.CSSProperties; setFormat: (value: React.CSSProperties) => void; fontSize: string; setFontSize: (value: string) => void }>({ format: {}, setFormat: () => {}, fontSize: "14px", setFontSize: () => {} });
function Select(props: React.ComponentProps<typeof SelectPrimitive.Root>) {
  const [format, setFormat] = React.useState<React.CSSProperties>({});
  const [fontSize, setFontSize] = React.useState("14px");
  const [internalOpen, setInternalOpen] = React.useState(props.defaultOpen ?? false);
  const open = props.open ?? internalOpen;
  return <SelectWidthContext.Provider value={selectOptionTexts(props.children)}><SelectFontContext.Provider value={{ fontSize, setFontSize, format, setFormat }}><SelectOpenContext.Provider value={open}><SelectPrimitive.Root {...props} open={open} onOpenChange={(value) => { setInternalOpen(value); props.onOpenChange?.(value); }} /></SelectOpenContext.Provider></SelectFontContext.Provider></SelectWidthContext.Provider>;
}

const SelectGroup = SelectPrimitive.Group;

const SelectValue = SelectPrimitive.Value;

/** Drops height utilities from the CDE field model so selects and inputs keep the same height and base line. */
export function fieldClassWithoutHeight(cls?: string) {
  return (cls ?? "").split(/\s+/).filter((t) => t && !/^(?:[a-z]+:)*!?h-(?:\d|\[|px|auto|full)/.test(t)).join(" ");
}

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, style, ...props }, ref) => {
  const { setFontSize, setFormat } = React.useContext(SelectFontContext);
  const formatRef = React.useRef("");
  const setFormatPrevious = (next: React.CSSProperties) => { const key = JSON.stringify(next); if (key !== formatRef.current) { formatRef.current = key; setFormat(next); } };
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  useFieldContentWidth(triggerRef, React.useContext(SelectWidthContext));
  React.useLayoutEffect(() => {
    if (triggerRef.current) {
      const css = getComputedStyle(triggerRef.current);
      setFontSize(css.fontSize);
      const next = { fontWeight: css.fontWeight, fontStyle: css.fontStyle, textDecorationLine: css.textDecorationLine };
      setFormatPrevious(next);
    }
  });
  const { data } = useCdeStandards();
  const model = resolveCdeModel(data, "fields_select");
  const selected = data?.selected.some((row) => row.group_key === "fields_select" && row.is_primary);
  const appearance = styleOf(model.style);
  return (
  <SelectPrimitive.Trigger
    ref={(node) => { triggerRef.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; }}
    className={cn(
      "flex h-9 w-full items-center justify-between whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background cursor-pointer data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
      className,
      // Height follows the caller (default h-9, like Input) so green underlines of side-by-side fields share the same base line.
      selected ? fieldClassWithoutHeight(model.className) : undefined,
      selected ? appearance.cls : undefined,
    )}
    style={selected ? { ...style, ...appearance.css } : style}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="h-4 w-4 opacity-50" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
);
});
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1", className)}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1", className)}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName;

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", style, ...props }, ref) => {
  const { fontSize, format } = React.useContext(SelectFontContext);
  const [query, setQuery] = React.useState("");
  const searchRef = React.useRef<HTMLInputElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [hasResults, setHasResults] = React.useState(true);
  const open = React.useContext(SelectOpenContext);
  React.useEffect(() => {
    if (!open) { setQuery(""); return; }
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);
  React.useLayoutEffect(() => {
    setHasResults(!!contentRef.current?.querySelector('[role="option"]:not([hidden])'));
  }, [query, children, open]);
  return (
  <SelectPrimitive.Portal>
    <SelectSearchContext.Provider value={query}>
    <SelectPrimitive.Content
      ref={(node) => { contentRef.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; }}
      className={cn(
        "relative z-50 max-h-(--radix-select-content-available-height) min-w-[8rem] overflow-y-auto overflow-x-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-(--radix-select-content-transform-origin)",
        position === "popper" &&
          "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
        className,
      )}
      style={{ ...format, ...style, fontSize }}
      position={position}
      {...props}
    >
      <div className="sticky top-0 z-10 bg-popover p-1">
        <Input
          ref={searchRef}
          type="search"
          aria-label="Buscar opções"
          placeholder="Digite para buscar..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="max-w-full"
          style={{ ...format, fontSize }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !query) return;
            event.stopPropagation();
            if (event.key === "Escape") { event.preventDefault(); setQuery(""); }
            if (event.key === "ArrowDown" || event.key === "Enter") {
              event.preventDefault();
              const option = contentRef.current?.querySelector<HTMLElement>('[role="option"]:not([hidden]):not([data-disabled])');
              option?.focus();
              if (event.key === "Enter") option?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
            }
          }}
        />
      </div>
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
        className={cn(
          "p-1",
          position === "popper" &&
            "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]",
        )}
      >
        {children}
        {!hasResults && <p role="status" className="px-2 py-4 text-center text-muted-foreground">Nenhuma opção encontrada</p>}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
    </SelectSearchContext.Provider>
  </SelectPrimitive.Portal>
);
});
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("px-2 py-1.5 text-sm font-semibold", className)}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, disabled, ...props }, ref) => {
  const query = React.useContext(SelectSearchContext);
  const matches = dropdownSearchScore(props.textValue ?? textOf(children), query) >= 0;
  return (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-2 pr-8 outline-none focus:bg-dropdown-highlight focus:text-dropdown-highlight-foreground data-[state=checked]:bg-dropdown-highlight data-[state=checked]:text-dropdown-highlight-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
      "!text-[length:inherit]",
      !matches && "!hidden",
    )}
    {...props}
    hidden={!matches}
    disabled={disabled || !matches}
  >
    <span className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
  );
});
SelectItem.displayName = SelectPrimitive.Item.displayName;

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
};
