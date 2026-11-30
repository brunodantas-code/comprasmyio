import * as React from "react";
import { Popover, PopoverAnchor, PopoverContent } from "./popover";
import { dropdownSearchScore } from "@/lib/dropdown-search";

/** Adds tolerant suggestions to existing free-text inputs without restricting their values. */
export function InputSuggestions({ listId, inputRef, children }: {
  listId: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  children: React.ReactElement;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [options, setOptions] = React.useState<string[]>([]);
  const [active, setActive] = React.useState(0);
  const results = options.map((value, index) => ({ value, index, score: dropdownSearchScore(value, query) }))
    .filter(option => option.score >= 0).sort((a, b) => a.score - b.score || a.index - b.index);
  const pick = (value: string) => {
    const input = inputRef.current;
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    setOpen(false);
  };
  React.useEffect(() => {
    const input = inputRef.current;
    const list = document.getElementById(listId);
    if (!input) return;
    const read = () => setOptions(Array.from(list?.querySelectorAll("option") ?? []).filter(option => !option.disabled).map(option => option.value));
    read();
    const observer = new MutationObserver(read);
    if (list) observer.observe(list, { subtree: true, childList: true, attributes: true });
    const show = () => { setQuery(input.value); setActive(0); setOpen(true); };
    const hide = () => setOpen(false);
    input.addEventListener("focus", show);
    input.addEventListener("input", show);
    input.addEventListener("blur", hide);
    return () => {
      observer.disconnect();
      input.removeEventListener("focus", show);
      input.removeEventListener("input", show);
      input.removeEventListener("blur", hide);
    };
  }, [inputRef, listId]);
  React.useEffect(() => {
    const input = inputRef.current;
    if (!input || !open) return;
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setActive(index => Math.max(0, Math.min(results.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))));
      }
      if (event.key === "Enter" && results[active]) { event.preventDefault(); pick(results[active].value); }
    };
    input.addEventListener("keydown", keyDown);
    return () => input.removeEventListener("keydown", keyDown);
  }, [open, active, results, inputRef]);
  return <Popover open={open && results.length > 0} onOpenChange={setOpen}>
    <PopoverAnchor asChild>{children}</PopoverAnchor>
    <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1.5rem)] p-1" onOpenAutoFocus={event => event.preventDefault()} onInteractOutside={event => { if (event.target === inputRef.current) event.preventDefault(); }}>
      <div role="listbox" className="max-h-64 overflow-y-auto">
        {results.map((option, index) => <div key={option.value} role="option" aria-selected={active === index} className={`cursor-pointer px-2 py-1.5 whitespace-normal break-words ${active === index ? "bg-dropdown-highlight text-dropdown-highlight-foreground" : ""}`} onPointerDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => pick(option.value)}>{option.value}</div>)}
      </div>
    </PopoverContent>
  </Popover>;
}