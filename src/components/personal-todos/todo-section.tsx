import { AlertMarker } from "@/components/cde/numeric-markers";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ListTodo, MessageCircleQuestion, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { CdeSortableList } from "@/components/cde/cde-order";
import { sortTodos, mergeVisibleTodoOrder, TODO_SORT_MODES, isTodoSortMode, type TodoSortMode } from "@/lib/todo-order";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { CdeButton, CdeDisclosureIcon } from "@/components/cde/cde-button";
import { useTableFilters } from "@/components/use-table-filters";
import { personalTodosOptions, todoPreferencesOptions } from "./data";
import { TodoDialog } from "./todo-dialog";
import { todoPendingItems, TODO_STATUSES } from "@/lib/personal-todos";
import { todoLabelsOptions, TodoLabelsManager, TodoLabelMark } from "./labels";

export function TodoSection({ initialTask }: { initialTask?: string } = {}) {
  const { data: me } = useCurrentUser();
  const qc = useQueryClient();
  const preferences = useQuery({ ...todoPreferencesOptions(me?.id ?? ""), enabled: Boolean(me) });
  const mode = preferences.data?.sort_mode ?? "manual";
  const sortMode = isTodoSortMode(mode) ? mode : "manual";
  const [ordering, setOrdering] = useState(false);
  async function saveOrder(sort_mode: TodoSortMode, ordered_ids = preferences.data?.ordered_ids ?? []) {
    if (!me || ordering) return;
    setOrdering(true);
    try {
      const result = await supabase.from("personal_todo_preferences").upsert({ user_id: me.id, sort_mode, ordered_ids }).select("*").single();
      if (result.error) throw result.error;
      qc.setQueryData(["todo-preferences", me.id], result.data);
    } catch { toast.error("Não foi possível salvar a ordenação."); } finally { setOrdering(false); }
  }
  const { data, isLoading, error } = useQuery({ ...personalTodosOptions(me?.id ?? ""), enabled: Boolean(me) });
  const { data: labelData } = useQuery({ ...todoLabelsOptions(me?.id ?? ""), enabled: Boolean(me) });
  const labelsFor = (id: string) => labelData?.labels.filter(l => labelData.links.some(link => link.todo_id === id && link.label_id === l.id)) ?? [];
  const labelNamesFor = (id: string) => labelsFor(id).map(l => l.name);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialTask ?? null);
  const pending = todoPendingItems(data?.tasks ?? [], data?.messages ?? [], me?.id ?? "");
  const filters = useTableFilters(data?.tasks ?? [], [
    { key: "title", label: "Título", value: t => t.title },
    { key: "status", label: "Situação", value: t => TODO_STATUSES[t.status] },
    { key: "due", label: "Conclusão prevista", value: t => t.due_date ?? "" },
    { key: "labels", label: "Etiquetas", value: t => labelsFor(t.id).map(l => l.name).join(", ") || "Sem etiqueta" },
  ]);
  const shown = sortTodos(filters.filtered.filter(t => filters.filters.status ? true : !["concluido", "excluido"].includes(t.status)), sortMode, preferences.data?.ordered_ids, labelNamesFor);
  const [showDone, setShowDone] = useState(false);
  const completed = filters.filters.status ? [] : sortTodos(filters.filtered.filter(t => t.status === "concluido"), sortMode, preferences.data?.ordered_ids, labelNamesFor);
  const task = data?.tasks.find(t => t.id === selected) ?? null;
  const tools = <>{filters.menu}<DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="compactIcon" className="!text-foreground !bg-transparent !border-0" aria-label="Ordenar tarefas" title="Ordenar tarefas" disabled={ordering}><ArrowUpDown /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuRadioGroup value={sortMode} onValueChange={value => { if (isTodoSortMode(value)) void saveOrder(value); }}>{Object.entries(TODO_SORT_MODES).map(([value, label]) => <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu>{me && <TodoLabelsManager userId={me.id} />}<CdeButton group="plus" screen="components/personal-todos/todo-section.tsx" aria-label="Novo To Do" title="Novo To Do" onClick={() => setSelected("new")} /></>;
  return <section className="overflow-hidden rounded-md border border-border bg-card" aria-label="To Dos">
    <header className="flex flex-wrap items-center gap-2 border-b border-border p-4 erp-list-tools-header">
      <h2 className="flex min-w-0 items-center gap-2 text-xl font-bold"><ListTodo className="size-5 shrink-0" /><span className="min-w-0 whitespace-nowrap">To Dos</span></h2>
      <div className="flex shrink-0 items-center gap-2 erp-list-toolbar" aria-label="Ações dos To Dos">{tools}</div>
    </header>
    {filters.summary}
    <div>
      <div className="transition-colors hover:bg-primary/10 focus-within:bg-primary/10">
        <Button type="button" variant="ghost" aria-label={open ? "Recolher lista de To Dos" : "Exibir lista de To Dos"} aria-expanded={open} title={open ? "Recolher To Dos" : "Exibir To Dos"} onClick={() => setOpen(!open)} className="!flex !h-auto !min-w-0 !w-full !max-w-none !justify-start items-center gap-3 !bg-transparent px-4 py-3 text-left">
          <span className="min-w-0 flex-1 break-words text-sm font-semibold">Tarefas pendentes</span>
          <span className="ml-auto flex shrink-0 items-center gap-3"><AlertMarker count={pending.length} /><CdeDisclosureIcon open={open} screen="components/personal-todos/todo-section.tsx" /></span>
        </Button>
      </div>
    {open && <div className="border-t border-border">{isLoading ? <p className="p-4 text-sm text-muted-foreground">Carregando tarefas...</p> : error ? <p className="p-4 text-sm text-destructive">Não foi possível carregar as tarefas.</p> : shown.length ? <CdeSortableList ids={shown.map(t=>t.id)} labelOf={id=>shown.find(t=>t.id===id)?.title ?? "tarefa"} onMove={ids => { const all = sortTodos(data?.tasks ?? [], sortMode, preferences.data?.ordered_ids, labelNamesFor).map(t=>t.id); void saveOrder("manual", mergeVisibleTodoOrder(all, ids)); }} className="divide-y divide-border">{(id, _index, handle) => { const t = shown.find(t=>t.id===id); if (!t) return null; return <div className="flex items-center pl-4 transition-colors hover:bg-primary/10 [&_button]:hover:!bg-transparent"><span className="shrink-0 [&_button]:!text-foreground">{handle}</span><Button variant="ghost" onClick={() => setSelected(t.id)} className="!h-auto !max-w-none !w-full !min-w-0 !justify-start !bg-transparent hover:!bg-transparent whitespace-normal px-3 py-3 text-left"><span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left">{labelsFor(t.id).map(l => <TodoLabelMark key={l.id} label={l} />)}<span className="min-w-0 w-full max-w-full basis-full whitespace-normal break-words [overflow-wrap:anywhere] text-sm">{t.title}</span><span className="min-w-0 basis-full break-words text-left text-xs text-muted-foreground">{TODO_STATUSES[t.status]} · {t.due_date ? t.due_date.split("-").reverse().join("/") : "Sem conclusão prevista"}</span></span>{pending.find(p => p.task.id === t.id)?.questions ? <MessageCircleQuestion className="size-5 text-destructive" /> : null}</Button></div>; }}</CdeSortableList> : <p className="p-4 text-sm text-muted-foreground">Nenhuma tarefa nesta seleção.</p>}{completed.length > 0 && <div className="border-t border-border"><Button variant="ghost" aria-expanded={showDone} onClick={() => setShowDone(!showDone)} className="!h-auto !w-full !justify-start gap-3 !bg-transparent px-4 py-3"><span className="min-w-0 text-sm font-semibold">Concluídas</span><span className="text-xs text-muted-foreground">{completed.length}</span><span className="ml-auto flex shrink-0"><CdeDisclosureIcon open={showDone} screen="components/personal-todos/todo-section.tsx" /></span></Button>{showDone && <div className="divide-y divide-border border-t border-border">{completed.map(t => <div key={t.id} className="flex items-center pl-4 transition-colors hover:bg-primary/10"><Button variant="ghost" onClick={() => setSelected(t.id)} className="!h-auto !max-w-none !w-full !min-w-0 !justify-start !bg-transparent hover:!bg-transparent whitespace-normal px-3 py-3 text-left"><span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left">{labelsFor(t.id).map(l => <TodoLabelMark key={l.id} label={l} />)}<span className="min-w-0 w-full max-w-full basis-full whitespace-normal break-words [overflow-wrap:anywhere] text-sm text-muted-foreground">{t.title}</span><span className="min-w-0 basis-full break-words text-left text-xs text-muted-foreground">Concluída{t.completed_at ? ` em ${new Date(t.completed_at).toLocaleString("pt-BR")}` : ""}</span></span></Button></div>)}</div>}</div>}</div>}
    </div>
    {selected && me && <TodoDialog key={selected} task={task} userId={me.id} users={data?.users ?? []} messages={data?.messages ?? []} onClose={() => setSelected(null)} />}
  </section>;
}