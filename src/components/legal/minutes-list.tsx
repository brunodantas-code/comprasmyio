import { AlertMarker, NumericMarker } from "@/components/cde/numeric-markers";
import { CdeLockIcon, CdeNumber, CdeDisclosureIcon } from "@/components/cde/cde-button";
import { ChevronDown, ChevronRight, FileText, Pencil, Trash2, FileSignature, ChevronUp } from 'lucide-react';
import { canSignParticipant, signatureDate } from '@/lib/signatures';
import { Button } from '@/components/ui/button';
import { legalDate, legalSigners, legalUserParticipated, legalPendingCount, legalSubjectResponsibles, parseLegalContent } from '@/lib/legal';
import type { Database } from '@/integrations/supabase/types';
import { useSuspenseQuery } from '@tanstack/react-query';
import { legalActionDelayDays, legalActionDueSoonDays, legalTrackingOptions, pendingLegalActions, filterLegalActionsByResponsible } from '@/lib/legal-actions';
import { useMinutesAlerts } from '@/components/cde/cde-deadline-alerts';
import { SubjectActions } from './subject-actions';
import { MinutesAttachments } from './minutes-attachments';
import { Paperclip } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { X } from 'lucide-react';
import { OP_LABELS, matchesColumnFilter, isFilterActive, type FilterOp } from '@/lib/column-filters';
import { toast } from 'sonner';
import { legalPdf } from '@/lib/legal-pdf';
import { legalSignaturePendingItems, legalSubjectPendingBreakdown } from '@/lib/legal-pending';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import type { LegalContent } from '@/lib/legal';
import { groupLegalMinutes } from '@/lib/legal';
import { CardTitle } from '@/components/ui/card';
import { DisclosureGroup } from '@/components/ui/disclosure-group';
import './minutes-list.css';

async function exportMinutesPdf(title: string, date: string | null, content: LegalContent) {
  try {
    const blob = await legalPdf(title, date, content, true);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${title.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) || 'ata'}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch { toast.error('Não foi possível exportar o PDF'); }
}

type RecordRow = Database['public']['Tables']['legal_records']['Row'];
function PendingDot({ label }: { label: string }) {
  return <NumericMarker kind="alert_marker" scale={0.43} role="img" aria-label={label} title={label} />;
}

export function MinutesList({ rows, expanded, toggle, edit, remove, openPdf, user, sign, disclosure }: {
  disclosure?: { open: boolean; revision: number } | null;
  rows: RecordRow[]; expanded: Set<string>; toggle: (id: string) => void;
  edit: (row: RecordRow) => void; remove: (row: RecordRow) => void; openPdf: (path: string) => void;
  user: { id: string; full_name: string } | null | undefined; sign: (row: RecordRow, participantId: string, name: string) => void;
}) {
  const [openedSubjects,setOpenedSubjects]=useState<Set<string>>(new Set());
  const [closedGroups,setClosedGroups]=useState<Set<string>>(new Set());
  useEffect(() => {
    if (!disclosure) return;
    setClosedGroups(disclosure.open ? new Set() : new Set(groupLegalMinutes(rows).map(group => group.type)));
    setOpenedSubjects(disclosure.open ? new Set(rows.flatMap(row => parseLegalContent(row.content).subjects.map(subject => subject.id))) : new Set());
  }, [disclosure, rows]);
  const toggleGroup=(key:string)=>setClosedGroups(prev=>{const n=new Set(prev);if(n.has(key))n.delete(key);else n.add(key);return n;});
  const { data: tracking } = useSuspenseQuery(legalTrackingOptions);
  const queryClient = useQueryClient();
  const minutesAlerts = useMinutesAlerts();
  const [pendingUserId, setPendingUserId] = useState('all');
  const [onlyConfidential, setOnlyConfidential] = useState(false);
  const [searchOp, setSearchOp] = useState<FilterOp>('contains');
  const [searchText, setSearchText] = useState('');
  const searchFilter = { op: searchOp, value: searchText };
  const searchActive = isFilterActive(searchFilter);
  const negativeSearch = searchOp === 'not_contains' || searchOp === 'not_equals';
  const textsMatch = (texts: string[]) => { const list = texts.length ? texts : ['']; return negativeSearch ? list.every(t => matchesColumnFilter('text', t, t, searchFilter)) : list.some(t => matchesColumnFilter('text', t, t, searchFilter)); };
  const subjectTexts = (recordId: string, subject: { id: string; title: string; description?: string | null; decisions?: string | null }) => [subject.title, subject.description ?? '', subject.decisions ?? '', ...filterLegalActionsByResponsible(tracking.actions.filter(a => a.record_id === recordId && a.subject_id === subject.id && !a.archived), pendingUserId === 'all' ? undefined : pendingUserId).map(a => a.title)].filter(t => t.trim());
  const subjectMatches = (recordId: string, subject: Parameters<typeof subjectTexts>[1]) => !searchActive || textsMatch(subjectTexts(recordId, subject));
  const pendingUser = tracking.users.find(u => u.id === pendingUserId);
  const filteredView = pendingUserId !== 'all' || onlyConfidential || searchActive;
  const badgeUser = pendingUser ?? user;
  const shownRows = (pendingUser ? rows.filter(r => legalSignaturePendingItems([r], pendingUser, tracking.actions, tracking.completions).length > 0) : rows).filter(r => !onlyConfidential || r.is_confidential || parseLegalContent(r.content).subjects.some(s => s.confidential)).filter(r => { if (!searchActive) return true; const c = parseLegalContent(r.content); const texts = [r.title, ...c.subjects.flatMap(sj => subjectTexts(r.id, sj))].filter(t => t.trim()); return textsMatch(texts); });
  const hasConfidential = rows.some(r => r.is_confidential || parseLegalContent(r.content).subjects.some(s => s.confidential));
  const toggleDeliberation = async (recordId: string, subjectId: string, done: boolean) => {
    const { error } = done ? await supabase.from('legal_subject_completions').insert({ record_id: recordId, subject_id: subjectId }) : await supabase.from('legal_subject_completions').delete().eq('record_id', recordId).eq('subject_id', subjectId);
    if (error) { toast.error(error.message); return; }
    await queryClient.invalidateQueries({ queryKey: ['legal-tracking'] }); void queryClient.invalidateQueries({ queryKey: ['pending-actions'] });
  };
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-end gap-2 text-[length:var(--filter-fs)] erp-list-toolbar">{hasConfidential ? <label title="Somente assuntos de acesso restrito" className="mr-4 flex cursor-pointer items-center gap-2"><Checkbox aria-label="Somente assuntos de acesso restrito" checked={onlyConfidential} onCheckedChange={v=>setOnlyConfidential(Boolean(v))} /><CdeLockIcon screen="components/legal/minutes-list.tsx" /></label> : null}<div className="mr-4 flex items-center gap-2"><Select value={searchOp} onValueChange={v => setSearchOp(v as FilterOp)}><SelectTrigger aria-label="Condição da busca" className="h-8 w-36 text-[length:var(--filter-fs)]"><SelectValue /></SelectTrigger><SelectContent>{OP_LABELS.text.map(o => <SelectItem key={o.op} value={o.op}>{o.label}</SelectItem>)}</SelectContent></Select>{searchOp !== 'empty' && searchOp !== 'not_empty' ? <div className="relative w-56"><Input aria-label="Buscar ações e assuntos, inclusive concluídos" placeholder="Buscar ação ou assunto" value={searchText} onChange={e => setSearchText(e.target.value)} className="h-8 pr-8 text-[length:var(--filter-fs)] md:text-[length:var(--filter-fs)]" />{searchText ? <Button type="button" variant="ghost" size="compactIcon" className="absolute right-0 top-1/2 -translate-y-1/2" aria-label="Limpar busca" title="Limpar busca" onClick={() => setSearchText('')}><X /></Button> : null}</div> : null}</div><Label htmlFor="legal-pending-user" className="text-[length:var(--filter-fs)] text-muted-foreground">Pendências de</Label><Select value={pendingUserId} onValueChange={setPendingUserId}><SelectTrigger id="legal-pending-user" className="h-8 w-56 text-[length:var(--filter-fs)]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os usuários</SelectItem>{tracking.users.map(u => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)}</SelectContent></Select></div>
    {searchActive && shownRows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma ata encontrada para a busca.</p> : null}
    {pendingUser && shownRows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma pendência de {pendingUser.full_name}.</p> : null}
    {groupLegalMinutes(shownRows).map(group => <section key={group.type} aria-label={`Atas ${group.title}`} className="overflow-hidden rounded-md border border-border bg-card">
    <header className="flex items-center gap-3 border-b border-border bg-muted/50 px-4 py-3"><CardTitle role="heading" aria-level={2} className="min-w-0 flex-1">{group.title}</CardTitle><Button variant="ghost" size="compactIcon" className="!w-6 !min-w-0 !px-0 shrink-0" aria-expanded={!closedGroups.has(group.type)} aria-label={`${closedGroups.has(group.type) ? 'Exibir' : 'Recolher'} atas ${group.title}`} title={`${closedGroups.has(group.type) ? 'Exibir' : 'Recolher'} atas ${group.title}`} onClick={() => toggleGroup(group.type)}><CdeDisclosureIcon open={!closedGroups.has(group.type)} screen="components/legal/minutes-list.tsx" /></Button></header>
    {!closedGroups.has(group.type) ? <>
    <div role="row" className="legal-minute-row cde-th border-b border-border px-2 py-2 text-xs sm:px-4"><span role="columnheader">Data</span><span role="columnheader">Assunto</span><span role="columnheader" className="legal-minute-column-actions text-right">Ações</span></div>
    {group.rows.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">{group.type === 'internal' ? 'Nenhuma ata interna nesta seleção.' : 'Nenhuma ata de cliente nesta seleção.'}</p> : null}
    <div className="divide-y divide-border">
    {group.rows.map(row => {
      const content = parseLegalContent(row.content);
      const pending = legalPendingCount(content);
      pending.actions += pendingLegalActions(tracking.actions.filter(a=>a.record_id===row.id && content.subjects.some(s=>s.id===a.subject_id)));
      pending.total = pending.signatures + pending.actions;
      const mine = badgeUser ? legalSignaturePendingItems([row], badgeUser, tracking.actions, tracking.completions)[0] : undefined;
      const open = expanded.has(row.id);
      return <article key={row.id}>
        <div role="row" className="legal-minute-row cde-td px-2 py-3 sm:px-4">
          <time role="cell" dateTime={row.meeting_date ?? undefined} className="whitespace-nowrap text-sm">{legalDate(row.meeting_date)}</time>
          <div role="cell" className="min-w-0"><Button cdeIgnore variant="ghost" className="h-auto !min-w-0 !w-full !whitespace-normal !justify-start !px-0 !py-0 text-left" aria-label="Abrir ata" aria-describedby={`minute-title-${row.id}`} aria-expanded={open} onClick={() => toggle(row.id)}>
            <span className="min-w-0"><span id={`minute-title-${row.id}`} className="block break-words text-sm font-normal">{row.title}{(content.attachments?.length || content.subjects.some(subject=>subject.attachments?.length) || row.file_path) ? <Paperclip className="ml-2 inline-block size-4" aria-label="Ata com anexos" /> : null}</span>{legalUserParticipated(content, user) ? <span className="block text-xs font-normal text-muted-foreground">Você participou</span> : null}</span>
          </Button></div>
          <div role="cell" className="legal-minute-actions">
          {mine ? <AlertMarker role="status" title={`${mine.signature ? (mine.revision ? 'Nova assinatura pendente (edição da ata anterior)' : 'Assinatura pendente') : ''}${mine.signature && mine.actions ? ' e ' : ''}${mine.actions ? `${mine.actions} ação(ões) pendente(s)` : ''}${mine.missingDeadlines ? ` · Informar data de conclusão em ${mine.missingDeadlines} ação(ões)` : ''}`} aria-label={`${mine.count} pendência(s) nesta ata${pendingUser ? ` de ${pendingUser.full_name}` : ''}`}  count={mine.count} scale={0.72} /> : null}
          <Button variant="outline" size="compactIcon" title="Editar" aria-label="Editar ata" aria-describedby={`minute-title-${row.id}`} onClick={() => edit(row)}><Pencil /></Button>
          <Button variant="outline" size="compactIcon" title="Excluir" aria-label="Excluir ata" aria-describedby={`minute-title-${row.id}`} onClick={() => remove(row)}><Trash2 /></Button>
          <Button variant="outline" size="compactIcon" title={row.pdf_path ? 'PDF assinado' : 'Exportar PDF'} aria-label={row.pdf_path ? 'Abrir PDF assinado' : 'Exportar PDF'} aria-describedby={`minute-title-${row.id}`} onClick={() => { if (row.pdf_path) openPdf(row.pdf_path); else void exportMinutesPdf(row.title, row.meeting_date, content); }}><FileText /></Button>
          <Button variant="ghost" size="compactIcon" className="!w-6 !min-w-0 !px-0 shrink-0" aria-expanded={open} aria-label={open ? 'Recolher ata' : 'Exibir ata'} aria-describedby={`minute-title-${row.id}`} title={open ? 'Recolher ata' : 'Exibir ata'} onClick={() => toggle(row.id)}><CdeDisclosureIcon open={open} screen="components/legal/minutes-list.tsx" /></Button>
          </div>
        </div>
        {open ? <div className="border-t border-border bg-background">
          {!filteredView && <div className="space-y-2 px-4 py-4 text-sm sm:px-6"><p><span className="text-muted-foreground">Local: </span>{content.location}</p><p className="break-words"><span className="text-muted-foreground">Participantes: </span>{content.participants.map(p => p.name).join(', ')}</p></div>}
          {content.subjects.map((subject,index)=>(onlyConfidential && !row.is_confidential && !subject.confidential) || !subjectMatches(row.id, subject) ? null : <section key={subject.id} className="border-t border-border text-sm" aria-label={`Assunto ${index + 1}: ${subject.title}`}>
            <div className="space-y-2 bg-primary/10 px-4 py-2 sm:px-6">
              <div className="flex items-center gap-3">
                <CdeNumber screen="components/legal/minutes-list.tsx">{index + 1}</CdeNumber>
                {(row.is_confidential || subject.confidential) ? <span className="inline-flex shrink-0 items-center" title="Acesso restrito: visível somente para Admin" aria-label="Acesso restrito"><CdeLockIcon screen="components/legal/minutes-list.tsx" /></span> : null}
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3"><h2 className="min-w-0 break-words text-sm font-semibold">{subject.title}</h2>{(()=>{const all=filterLegalActionsByResponsible(tracking.actions.filter(a=>a.record_id===row.id&&a.subject_id===subject.id&&!a.archived),pendingUser?.id);const open=all.filter(a=>!a.completed_at);const missing=all.filter(a=>!a.due_date?.trim()).length;const late=open.filter(a=>legalActionDelayDays(a)>0).length;const soon=open.filter(a=>legalActionDueSoonDays(a,minutesAlerts.warningDays)!==null).length;const hints=[late?`${late} ${late===1?'atrasada':'atrasadas'}`:null,soon?`${soon} em prazo crítico`:null,missing?`Informar data de conclusão em ${missing} ${missing===1?'ação':'ações'}`:null].filter(Boolean);return <>{open.length?<span className="text-xs font-normal text-muted-foreground">{open.length} {open.length===1?'ação em aberto':'ações em aberto'} · {badgeUser?open.filter(a=>a.responsible_id===badgeUser.id).length:0} {badgeUser&&open.filter(a=>a.responsible_id===badgeUser.id).length===1?'sua':'suas'}</span>:null}{hints.length?<span className="text-xs font-medium text-destructive">{hints.join(' · ')}</span>:null}</>;})()}</div>
                {(() => { const pending = legalSubjectPendingBreakdown(row.id, subject, badgeUser, tracking.actions, tracking.completions, row.created_by); return pending.count ? <AlertMarker role="status" aria-label={`${pending.count} pendência(s) no assunto de ${badgeUser?.full_name}${pending.missingDeadlines ? `, sendo ${pending.missingDeadlines} para informar data de conclusão` : ''}`} title={`${pending.count} pendência(s) de ${badgeUser?.full_name}${pending.missingDeadlines ? ` · Informar data de conclusão em ${pending.missingDeadlines} ${pending.missingDeadlines===1?'ação':'ações'}` : ''}`}  count={pending.count} scale={0.72} /> : null; })()}
                <Button variant="ghost" size="compactIcon" aria-expanded={openedSubjects.has(subject.id)} aria-label={`${openedSubjects.has(subject.id)?'Recolher':'Exibir'} assunto ${index+1}`} onClick={()=>setOpenedSubjects(prev=>{const n=new Set(prev);if(n.has(subject.id))n.delete(subject.id);else n.add(subject.id);return n;})}>{openedSubjects.has(subject.id)?<ChevronUp/>:<ChevronDown/>}</Button>
              </div>
              {openedSubjects.has(subject.id) && <div className="pl-10"><p className="whitespace-pre-wrap break-words">{subject.description || '—'}</p><p className="mt-1 text-xs text-muted-foreground">Descrição</p></div>}
            </div>
            {openedSubjects.has(subject.id) && <div className="space-y-3 border-t border-border px-4 py-4 sm:px-6">
              {subject.decisions?.trim() ? <><h4 className="text-sm font-semibold">Deliberações</h4><ol className="space-y-2">{subject.decisions.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map((decision, decisionIndex) => <li key={decisionIndex} className="flex items-start gap-2"><CdeNumber screen="components/legal/minutes-list.tsx">{decisionIndex + 1}</CdeNumber><span className="min-w-0 whitespace-pre-wrap break-words">{decision.replace(/^\d+[.)]\s+/, '')}</span></li>)}</ol></> : null}
              {legalSubjectResponsibles(subject).length > 0 || subject.completionDate ? <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                {legalSubjectResponsibles(subject).length > 0 ? <p className="flex items-start gap-2 break-words">{!tracking.actions.some(a=>a.record_id===row.id&&a.subject_id===subject.id&&!a.archived) ? <Checkbox className="mt-0.5" checked={tracking.completions.some(c=>c.record_id===row.id&&c.subject_id===subject.id)} aria-label="Concluir deliberação" title="Concluir deliberação (sem ações cadastradas)" onCheckedChange={v=>toggleDeliberation(row.id,subject.id,Boolean(v))} /> : null}<span><span className="text-muted-foreground">Responsáveis: </span>{legalSubjectResponsibles(subject).join(', ')}</span></p> : null}
                {subject.completionDate ? <p><span className="text-muted-foreground">Data de conclusão: </span>{legalDate(subject.completionDate)}</p> : null}
              </div> : null}
              <MinutesAttachments id={`anexos-assunto-${index+1}`} attachments={subject.attachments??[]} />
              {disclosure ? <DisclosureGroup open={disclosure.open}><SubjectActions hideWhenEmpty recordId={row.id} subjectId={subject.id} userId={user?.id} pendingUserId={badgeUser?.id} onlyResponsibleId={pendingUser?.id} /></DisclosureGroup> : <SubjectActions hideWhenEmpty recordId={row.id} subjectId={subject.id} userId={user?.id} pendingUserId={badgeUser?.id} onlyResponsibleId={pendingUser?.id} />}
            </div>}
          </section>)}
          <div className="px-4 sm:px-6"><MinutesAttachments id="anexos-ata" attachments={[...(content.attachments??[]),...(row.file_path?[{id:"legacy",path:row.file_path,name:row.file_name??"Documento",contentType:"",bucket:"legal-documents"}]:[])]} /></div>
          {!filteredView && <div className="space-y-2 border-t border-border px-4 py-4 text-sm sm:px-6"><h2 className="text-base font-semibold">Assinaturas dos participantes</h2>{content.revision && legalSigners(content).some(p => !p.signature || !p.signedAt) ? <p className="text-xs text-destructive">Assinatura pendente referente à edição {content.revision} da ata anteriormente assinada. Confira as alterações no Histórico.</p> : null}{legalSigners(content).map(p => <div key={p.id} className="flex items-center gap-2"><span className="min-w-0 break-words">{p.name} — {p.signature && p.signedAt ? `Assinado em ${signatureDate(p.signedAt)}` : <span className="text-destructive">Aguardando assinatura</span>}</span>{!p.signature || !p.signedAt ? <><Button variant="outline" size="compactIcon" title={canSignParticipant(p,user) ? 'Assinar' : 'Somente este participante pode assinar'} disabled={!canSignParticipant(p,user)} aria-label={`Assinar como ${p.name}`} onClick={() => sign(row,p.id,p.name)}><FileSignature /></Button></> : null}</div>)}</div>}
        </div> : null}
      </article>;
    })}
    </div>
    </> : null}
    </section>)}
  </div>;
}
