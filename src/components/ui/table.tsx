import * as React from "react";

import { cn } from "@/lib/utils";
import { columnPermutation, useTableColumnOrders } from "@/components/cde/table-column-order";
import { applyColumnName, useTableColumnNames, type TableColumnNames } from "@/components/cde/table-column-names";
import { TableAutoExports } from '@/components/table-auto-exports';
import { Button } from '@/components/ui/button';
import { CdeDisclosureIcon } from '@/components/cde/cde-button';
import { ListExpandAllToggle } from '@/components/ui/list-expand-all';
import { Switch } from '@/components/ui/switch';
import { useDisclosureGroup } from './disclosure-group';

type RecordTableState = { expanded: Set<string>; summaryColumn: number; register: (id: string) => () => void; toggle: (id: string) => void };
const RecordTableContext = React.createContext<RecordTableState | null>(null);
function recordCells(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap(child => React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment ? recordCells(child.props.children) : [child]);
}

/** CDE column order: header row computes the permutation; body rows with the same cell count reuse it. */
type TableOrderCtx = { saved?: number[]; perm: { current: number[] | null }; names?: Record<string, string>; slots?: number[] };
const TableOrderContext = React.createContext<TableOrderCtx | null>(null);
const HeaderContext = React.createContext(false);

function permuteChildren(children: React.ReactNode, ctx: TableOrderCtx | null, inHeader: boolean) {
  if (!ctx?.saved) return children;
  const items = React.Children.toArray(children);
  if (inHeader) {
    const present = items.map((c, i) => { const v = React.isValidElement(c) ? (c.props as Record<string, unknown>)["data-cde-col"] : undefined; return typeof v === "number" ? v : i; });
    ctx.slots = present;
    ctx.perm.current = columnPermutation(present, ctx.saved);
  }
  const perm = ctx.perm.current;
  if (!perm || perm.length !== items.length) return children;
  return perm.map((i) => items[i]);
}

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement> & { cdeTableId?: string; collapsibleRecords?: boolean; summaryColumn?: number; containerClassName?: string }>(
  ({ className, cdeTableId, collapsibleRecords = false, summaryColumn = 0, containerClassName, ...props }, ref) => {
    const [recordIds, setRecordIds] = React.useState<Set<string>>(new Set());
    const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
    const groupOpen = useDisclosureGroup();
    React.useEffect(() => { if (groupOpen !== null) setExpanded(groupOpen ? new Set(recordIds) : new Set()); }, [groupOpen, recordIds]);
    const register = React.useCallback((id: string) => {
      setRecordIds(prev => new Set(prev).add(id));
      return () => setRecordIds(prev => { const next = new Set(prev); next.delete(id); return next; });
    }, []);
    const toggle = React.useCallback((id: string) => setExpanded(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }), []);
    const recordContext = React.useMemo(() => collapsibleRecords ? { expanded, summaryColumn, register, toggle } : null, [collapsibleRecords, expanded, summaryColumn, register, toggle]);
    const { data: orders } = useTableColumnOrders();
    const { data: names } = useTableColumnNames();
    const perm = React.useRef<number[] | null>(null);
    const saved = cdeTableId ? orders?.[cdeTableId] : undefined;
    const tableNames = cdeTableId ? names?.[cdeTableId] : undefined;
    const orderCtx = React.useMemo<TableOrderCtx | null>(
      () => (saved || tableNames ? { saved, perm, names: tableNames } : null),
      [saved, tableNames],
    );
    const innerRef = React.useRef<HTMLTableElement | null>(null);

    // Aplica o nome editado no CDE ao cabeçalho; o rótulo do modo empilhado usa o texto já trocado.
    React.useEffect(() => {
      const el = innerRef.current;
      const ctx = orderCtx;
      if (!el || !ctx?.names) return;
      const headRow = el.tHead?.rows[0];
      if (!headRow) return;
      const slots = ctx.slots ?? Array.from(headRow.children).map((_, i) => i);
      Array.from(headRow.children).forEach((th, pos) => {
        const slot = slots[pos];
        if (slot === undefined) return;
        applyColumnName(th, ctx.names?.[String(slot)]);
      });
    });

    // Rotula cada célula com o texto do cabeçalho, para o modo empilhado no celular.
    React.useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      const apply = () => {
        const headRow = el.tHead?.rows[0];
        if (!headRow) return;
        const labels = Array.from(headRow.children).map((th) => (th.textContent || "").trim());
        Array.from(el.tBodies).forEach((body) => {
          Array.from(body.rows).forEach((tr) => {
            Array.from(tr.cells).forEach((td, i) => {
              const label = labels[i] ?? "";
              if (td.getAttribute("data-label") !== label) td.setAttribute("data-label", label);
            });
          });
        });
      };
      apply();
      const obs = new MutationObserver(apply);
      obs.observe(el, { childList: true, subtree: true });
      return () => obs.disconnect();
    });

    return (
      <TableOrderContext.Provider value={orderCtx}>
      <RecordTableContext.Provider value={recordContext}>
      <TableAutoExports tableRef={innerRef} />
      {collapsibleRecords && groupOpen === null && <ListExpandAllToggle ids={[...recordIds]} expanded={expanded} setExpanded={setExpanded} ariaLabel={{ open: "Recolher todos os cadastros", close: "Exibir todos os cadastros" }} />}
      <div className={cn(collapsibleRecords ? "relative w-full" : "relative w-full overflow-hidden md:rounded-md md:border md:border-border md:max-h-[calc(100vh-14rem)] md:overflow-auto", containerClassName)}>
        <table
          ref={(node) => {
            innerRef.current = node;
            if (typeof ref === "function") ref(node);
            else if (ref) (ref as React.MutableRefObject<HTMLTableElement | null>).current = node;
          }}
          data-responsive="true"
          data-record-disclosure={collapsibleRecords || undefined}
          className={cn("w-full caption-bottom text-sm", className)}
          {...props}
        />
      </div>
      </RecordTableContext.Provider>
      </TableOrderContext.Provider>
    );
  },
);
Table.displayName = "Table";


const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <HeaderContext.Provider value={true}>
  <thead
    ref={ref}
    className={cn(
      "[&_tr]:border-b md:sticky md:top-0 md:z-20 md:bg-background dark:[&_tr]:!bg-accent dark:[&_tr:hover]:!bg-accent dark:[&_th]:!text-accent-foreground",
      className,
    )}
    {...props}
  />
  </HeaderContext.Provider>
));
TableHeader.displayName = "TableHeader";

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn("[&_tr:last-child]:border-0", className)} {...props} />
));
TableBody.displayName = "TableBody";

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)}
    {...props}
  />
));
TableFooter.displayName = "TableFooter";

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, children, ...props }, ref) => {
    const ctx = React.useContext(TableOrderContext);
    const inHeader = React.useContext(HeaderContext);
    const records = React.useContext(RecordTableContext);
    const recordId = React.useId();
    const cells = recordCells(children);
    const isRecord = Boolean(records && !inHeader && cells.length > 1 && cells.every(cell => React.isValidElement(cell) && !((cell.props as Record<string, unknown>)['colSpan'])));
    const hasDetails = cells.some((cell, index) => index !== records?.summaryColumn && index !== cells.length - 1 && React.isValidElement<{ children?: React.ReactNode }>(cell) && !(React.isValidElement(cell.props.children) && cell.props.children.type === Switch));
    const registerRecord = records?.register;
    React.useEffect(() => { if (isRecord && hasDetails && registerRecord) return registerRecord(recordId); }, [isRecord, hasDetails, registerRecord, recordId]);
    const open = Boolean(records?.expanded.has(recordId));
    let renderedChildren = children;
    if (isRecord && records) {
      const summary = cells[records.summaryColumn];
      const actionCell = cells[cells.length - 1];
      const actionChildren = React.isValidElement(actionCell) ? (actionCell.props as { children?: React.ReactNode }).children : null;
      const activeCells = cells.flatMap((cell, index) => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(cell) || index === records.summaryColumn || index === cells.length - 1) return [];
        const control = cell.props.children;
        return React.isValidElement<{ checked?: boolean }>(control) && control.type === Switch ? [{ index, control }] : [];
      });
      renderedChildren = cells.map((cell, index) => {
        if (!React.isValidElement<{ children?: React.ReactNode; className?: string }>(cell)) return cell;
        if (cell === summary) return React.cloneElement(cell, { className: cn(cell.props.className, 'record-summary-cell'), children: <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0 flex-1">{cell.props.children}</div><div className="flex shrink-0 items-center gap-2">{activeCells.map(({ index, control }) => <React.Fragment key={index}>{control}</React.Fragment>)}<div className="record-header-actions flex min-w-12 items-center justify-end gap-2 [&>div]:flex [&>div]:items-center [&>div]:justify-end [&>div]:gap-2">{actionChildren}</div>{hasDetails && <Button variant="ghost" size="compactIcon" title={open ? "Recolher cadastro" : "Exibir cadastro"} aria-label={open ? "Recolher detalhes do cadastro" : "Exibir detalhes do cadastro"} aria-expanded={open} onClick={() => records.toggle(recordId)}><CdeDisclosureIcon open={open} screen="components/ui/table.tsx" /></Button>}</div></div> });
        if (index === cells.length - 1) return React.cloneElement(cell, { className: cn(cell.props.className, 'record-actions-cell'), children: null });
        const active = activeCells.find(item => item.index === index);
        if (active) return React.cloneElement(cell, { className: cn(cell.props.className, 'record-actions-cell'), children: null });
        return React.cloneElement(cell, { className: cn(cell.props.className, 'record-detail-cell') });
      });
    }
    return (
    <tr
      ref={ref}
      className={cn(
        "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
        className,
      )}
      {...props}
      {...(isRecord ? { 'data-record-row': true, 'data-record-open': open } : {})}
    >{permuteChildren(renderedChildren, ctx, inHeader)}</tr>
    );
  },
);
TableRow.displayName = "TableRow";

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      "cde-th h-10 px-2 font-normal text-[length:var(--th-fs)] [&>span]:max-w-full [&>span]:flex-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
      className,
    )}
    {...props}
  />
));
TableHead.displayName = "TableHead";

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn(
      "cde-td p-2 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
      className,
    )}
    {...props}
  />
));
TableCell.displayName = "TableCell";

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />
));
TableCaption.displayName = "TableCaption";

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
