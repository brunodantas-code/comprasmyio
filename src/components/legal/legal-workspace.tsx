import { AlertMarker, NumericMarker } from "@/components/cde/numeric-markers";
import { useAppMenuLayout } from "@/components/cde/cde-menu-type";
import { AppNavigation } from "@/components/ui/app-navigation";
import { useAppMenuAccess } from "@/hooks/use-app-menu-access";
import { useOrderedMenu } from "@/components/cde/menu-order";
import { CdeButton, CdeNumber, CdeNumberButton, CdeLockIcon } from "@/components/cde/cde-button";
import { useTableFilters } from "@/components/use-table-filters";
import { ListExpandAllToggle } from "@/components/ui/list-expand-all";
import { useState } from 'react';
import { queryOptions, useQuery, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Pencil, Trash2, FileText, Save, Search, ArrowDownUp, FileSignature, Files, Users, LockOpen } from 'lucide-react';
import { toast } from 'sonner';
import { confirmAction } from '@/components/confirm-dialog';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { legalMeetingType, legalMinutesConfidentiality, legalNewSubject } from '@/lib/legal';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SignDocumentDialog } from './sign-document-dialog';
import { useCurrentUser } from '@/hooks/use-current-user';
import { canSignParticipant, signatureDate } from '@/lib/signatures';
import { ParticipantSelect } from './participant-select';
import { MinutesList } from './minutes-list';
import { MinutesAttachments } from './minutes-attachments';
import type { LegalAttachment } from '@/lib/legal';
import { SubjectResponsibles } from './subject-responsibles';
import { SubjectActions } from './subject-actions';
import { CdeSortableList } from '@/components/cde/cde-order';
import { allParticipantsSigned, legalSigners, legalUserParticipated, clearLegalSignatures, emptyLegalContent, legalDate, legalSearchText, legalSubjectResponsibles, normalizeLegalText, normalizeLegalContentTitles, normalizeLegalTitle, parseLegalContent, mergeConfidentialSubjects, splitConfidentialSubjects, type LegalCategory, type LegalContent } from '@/lib/legal';
import { actionsForSavedSubjects, type DraftLegalAction } from '@/lib/legal-actions';
import { legalPdf } from '@/lib/legal-pdf';
import type { Database } from '@/integrations/supabase/types';
type RecordRow = Database['public']['Tables']['legal_records']['Row'];
export const legalRecordsOptions = queryOptions({ queryKey: ['legal-records'], queryFn: async () => { const [{ data, error }, conf] = await Promise.all([supabase.from('legal_records').select('*').order('meeting_date', { ascending: false, nullsFirst: false }), supabase.from('legal_confidential_subjects').select('record_id,subject_id,position,subject')]); if(error) throw error; if(conf.error) throw conf.error; return data.map(r => ({ ...r, content: mergeConfidentialSubjects(r.content, r.id, conf.data ?? []) as RecordRow['content'] })); } });
const tabs = [{ value: 'contracts' as const, label: 'Contratos', icon: FileSignature }, { value: 'minutes' as const, label: 'Atas de Reunião', icon: Users }, { value: 'templates' as const, label: 'Documentos Padrão', icon: Files }];
type Draft = { id: string; title: string; date: string; content: LegalContent; meetingType: 'internal' | 'client'; confidential: boolean; original: RecordRow | null };
export function LegalWorkspace({ initialRecordId }: { initialRecordId?: string }) {
  const ml = useAppMenuLayout("Legal");
  const orderedTabs = useOrderedMenu('Legal', 'Barra inferior', tabs);
  const menu = useAppMenuAccess("legal");
  const { data: records } = useSuspenseQuery(legalRecordsOptions); const qc=useQueryClient();
  const [category,setCategory]=useState<LegalCategory>('minutes'); const [ascending,setAscending]=useState(false);
  const [expanded,setExpanded]=useState<Set<string>>(new Set(initialRecordId ? [initialRecordId] : [])); const [draft,setDraft]=useState<Draft|null>(null); const [deleting,setDeleting]=useState<RecordRow|null>(null);
  const [busy,setBusy]=useState(false); const [file,setFile]=useState<File|null>(null); const [signing,setSigning]=useState<string|null>(null);
  const [signatureDialog,setSignatureDialog]=useState(false);
  const [attachmentFiles,setAttachmentFiles]=useState<Record<string,File[]>>({});
  const [draftActions,setDraftActions]=useState<DraftLegalAction[]>([]);
  const [listDisclosure,setListDisclosure]=useState<{ open: boolean; revision: number } | null>(null);
  const [collapsedSubjects,setCollapsedSubjects]=useState<Set<string>>(new Set());
  const { data: currentUser } = useCurrentUser();
  const [signatureTarget, setSignatureTarget] = useState<{ row: RecordRow; participantId: string | null; name: string } | null>(null);
  const signatureEvents = useQuery({ queryKey: ['legal-signature-events'], queryFn: async () => { const { data, error } = await supabase.from('legal_signature_events').select('id,record_id,signer_name,signed_at,record_updated_at').order('signed_at', { ascending: false }); if (error) throw error; return data; } });
  const participantUsers = useQuery({ queryKey: ['legal-participant-users'], enabled: Boolean(draft) && category === 'minutes', queryFn: async () => {
    const { data, error } = await supabase.rpc('legal_participant_users');
    if (error) throw error;
    return data;
  } });
  const minutes=category==='minutes'; const heading=tabs.find(t=>t.value===category)?.label || '';
  const legalFilters = useTableFilters(records.filter(r => r.category === category), [
    { key: "title", label: "Título", value: r => r.title },
    { key: "content", label: minutes ? "Assuntos" : "Documentos", value: r => legalSearchText(r.title, parseLegalContent(r.content)) },
    { key: "date", label: "Data", kind: "date", value: r => (r.meeting_date || r.created_at).slice(0,10), display: r => legalDate((r.meeting_date || r.created_at).slice(0,10)) },
    ...(minutes ? [{ key: 'participation', label: 'Participação', value: (r: RecordRow) => legalUserParticipated(parseLegalContent(r.content), currentUser) ? 'Você participou' : 'Você não participou' }] : []),
  ]);
  const query = legalFilters.active ? "ativo" : "";
  const filtered = [...legalFilters.filtered].sort((a,b)=>{ const av=a.meeting_date || a.created_at; const bv=b.meeting_date || b.created_at; return ascending?av.localeCompare(bv):bv.localeCompare(av); });


  const updateContent=(patch:Partial<LegalContent>)=>setDraft(d=>d?{...d,content:clearLegalSignatures({...d.content,...patch})}:d);
  const edit=(row:RecordRow|null)=>{ setAttachmentFiles({});setCollapsedSubjects(new Set(row ? parseLegalContent(row.content).subjects.map(subject=>subject.id) : []));setDraftActions([]);setFile(null);setSigning(null);setSignatureDialog(false);setDraft(row?{id:row.id,title:row.title,date:row.meeting_date||'',content:parseLegalContent(row.content),meetingType:legalMeetingType(row),confidential:row.is_confidential,original:row}:{id:crypto.randomUUID(),title:'',date:new Date().toLocaleDateString('en-CA'),content:{...emptyLegalContent(),subjects:category==='contracts'?[]:[{id:crypto.randomUUID(),title:'',description:'',decisions:''}]},meetingType:'internal',confidential:false,original:null}); };
  async function openDocument(path:string) {
    const tab=window.open('','_blank');
    try { const {data,error}=await supabase.storage.from('legal-documents').createSignedUrl(path,60); if(error) throw error; if(tab) tab.location.href=data.signedUrl; else window.location.assign(data.signedUrl); } catch(e){tab?.close();toast.error(e instanceof Error?e.message:'Não foi possível abrir o documento');}
  }
  async function save(pdf:boolean) {
    if(!draft) return;
    if(!draft.title.trim()) {toast.error('Informe o título');return;}
    if(minutes && (!draft.date || !draft.content.location.trim() || draft.content.participants.length===0 || draft.content.participants.some(p=>!p.name.trim()))) {toast.error('Informe data, local e participantes');return;}
    if(category!=='contracts' && (!draft.content.subjects.length || draft.content.subjects.some(s=>!s.title.trim()))) {toast.error(minutes?'Informe o título de cada assunto':'Informe o título de cada seção');return;}
    if(pdf && minutes && !allParticipantsSigned(draft.content)) {setSignatureDialog(true);return;}
    const title=normalizeLegalTitle(draft.title);
    let content=normalizeLegalContentTitles(draft.content);
    if(minutes && currentUser?.isAdmin) {
      const originalIds=new Set(draft.original ? parseLegalContent(draft.original.content).subjects.map(s=>s.id) : []);
      const subjects=[];
      for(const s of content.subjects) {
        if(!originalIds.has(s.id) && s.confidential===undefined && !draft.confidential) subjects.push({...s,confidential:await confirmAction(`O assunto "${s.title.trim()}" deve ser confidencial? Assuntos confidenciais só aparecem para usuários Admin.`,{title:'Assunto confidencial',confirmLabel:'Sim, confidencial',cancelLabel:'Não'})});
        else subjects.push(draft.confidential && !originalIds.has(s.id) ? {...s,confidential:true} : s);
      }
      content={...content,subjects};
      setDraft(current=>current?{...current,content}:current);
    }
    let split=splitConfidentialSubjects(content);
    setBusy(true);const uploaded:string[]=[];const newAttachmentPaths:string[]=[];let recordSaved=false;
    try {
      const {data:userData,error:authError}=await supabase.auth.getUser(); if(authError||!userData.user) throw new Error('Entre novamente para salvar');
      for (const [scope, files] of Object.entries(attachmentFiles)) {
        if (scope !== 'ata' && !content.subjects.some(subject => subject.id === scope)) continue;
        const attachments: LegalAttachment[] = [];
        for (const incoming of files) {
          const id=crypto.randomUUID();
          const path=`${userData.user.id}/${draft.id}/${id}-${incoming.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-180)}`;
          const result=await supabase.storage.from('legal-attachments').upload(path,incoming);
          if(result.error) throw result.error;
          newAttachmentPaths.push(path);
          attachments.push({id,path,name:incoming.name,contentType:incoming.type});
        }
        content=scope==='ata'?{...content,attachments:[...(content.attachments??[]),...attachments]}:{...content,subjects:content.subjects.map(subject=>subject.id===scope?{...subject,attachments:[...(subject.attachments??[]),...attachments]}:subject)};
      }
      split=splitConfidentialSubjects(content);
      let pdfPath=draft.original?.pdf_path || null; let filePath=draft.original?.file_path||null; let fileName=draft.original?.file_name||null;
      const prefix=`${userData.user.id}/${draft.id}/${crypto.randomUUID()}`;
      if(file) {filePath=`${prefix}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`; const {error}=await supabase.storage.from('legal-documents').upload(filePath,file);if(error)throw error;uploaded.push(filePath);fileName=file.name;}
      if(pdf) {const blob=await legalPdf(title,draft.date||null,split.content,minutes);pdfPath=`${prefix}.pdf`;const {error}=await supabase.storage.from('legal-documents').upload(pdfPath,blob,{contentType:'application/pdf'});if(error)throw error;uploaded.push(pdfPath);}
      else if(draft.original && (title!==draft.original.title || draft.date!==(draft.original.meeting_date||'') || JSON.stringify(content)!==JSON.stringify(parseLegalContent(draft.original.content)))) pdfPath=null;
      const payload={id:draft.id,category,title,meeting_date:minutes?draft.date:null,...(minutes?{meeting_type:draft.meetingType,is_confidential:legalMinutesConfidentiality(draft.meetingType,draft.confidential)}:{}),content:JSON.parse(JSON.stringify(split.content)),pdf_path:pdfPath,file_path:filePath,file_name:fileName};
      const response=draft.original?await supabase.from('legal_records').update(payload).eq('id',draft.id).select('*').single():await supabase.from('legal_records').insert({...payload,created_by:userData.user.id}).select('*').single();
      if(response.error)throw response.error;
      recordSaved=true;
      setAttachmentFiles({});
      setDraft(current=>current?{...current,original:response.data,content}:current);
      if(minutes && currentUser?.isAdmin) {
        const before=new Map(parseLegalContent(draft.original?.content).subjects.map((s,i)=>[s.id,{s,i}]));
        const changed=split.confidential.filter(({subject,position})=>{const b=before.get(subject.id);return !b||!b.s.confidential||b.i!==position||JSON.stringify(b.s)!==JSON.stringify(subject);});
        if(changed.length){const r=await supabase.from('legal_confidential_subjects').upsert(changed.map(({subject,position})=>{const {confidential:_c,...rest}=subject;return {record_id:draft.id,subject_id:subject.id,position,subject:JSON.parse(JSON.stringify(rest))};}),{onConflict:'record_id,subject_id'});if(r.error)throw r.error;}
        const keep=new Set(split.confidential.map(c=>c.subject.id));
        const removed=[...before.values()].filter(b=>b.s.confidential&&!keep.has(b.s.id)).map(b=>b.s.id);
        if(removed.length){const r=await supabase.from('legal_confidential_subjects').delete().eq('record_id',draft.id).in('subject_id',removed);if(r.error)throw r.error;}
      }
      const pendingActions=actionsForSavedSubjects(draftActions,content.subjects.map(subject=>subject.id));
      if(pendingActions.length) {
        const result=await supabase.from('legal_actions').upsert(pendingActions.map(action=>({...action,record_id:draft.id})),{onConflict:'id',ignoreDuplicates:true});
        if(result.error)throw result.error;
      }
      setDraftActions([]);
      await qc.invalidateQueries({queryKey:['legal-tracking']});
      await qc.invalidateQueries({queryKey:['pending-actions']});
      const oldPaths=[draft.original?.pdf_path,draft.original?.file_path].filter((p):p is string=>Boolean(p)&&p!==pdfPath&&p!==filePath);
      if(oldPaths.length)await supabase.storage.from('legal-documents').remove(oldPaths);
      await qc.invalidateQueries({queryKey:['legal-records']});setDraft(null);setSignatureDialog(false);toast.success(pdf?'Documento e PDF salvos':'Salvo');
    }catch(e){if(!recordSaved && newAttachmentPaths.length)await supabase.storage.from('legal-attachments').remove(newAttachmentPaths);if(uploaded.length)await supabase.storage.from('legal-documents').remove(uploaded);toast.error(e instanceof Error?e.message:'Não foi possível salvar');}finally{setBusy(false);}
  }
  async function remove() {if(!deleting)return;setBusy(true);try{const content=parseLegalContent(deleting.content);const attachmentPaths=[...(content.attachments??[]),...content.subjects.flatMap(s=>s.attachments??[])].map(a=>a.path);if(attachmentPaths.length){const removed=await supabase.storage.from('legal-attachments').remove(attachmentPaths);if(removed.error)throw removed.error;}const {error}=await supabase.from('legal_records').delete().eq('id',deleting.id).select('id').single();if(error)throw error;const paths=[deleting.pdf_path,deleting.file_path].filter((p):p is string=>Boolean(p));if(paths.length)await supabase.storage.from('legal-documents').remove(paths);await qc.invalidateQueries({queryKey:['pending-actions']});await qc.invalidateQueries({queryKey:['legal-records']});setDeleting(null);toast.success('Excluído');}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível excluir');}finally{setBusy(false);}}
  const visibleTabs = menu.isPending ? orderedTabs : orderedTabs.filter((item) => menu.canAccess(item.value));
  if (!menu.isPending && !menu.canAccess(category)) {
    const first = visibleTabs[0];
    return <>
      <main className={`mx-auto max-w-5xl px-4 pb-28 pt-6 sm:px-6 ${ml.main}`}>
        <section className="erp-screen-block">
          <p className="text-sm text-muted-foreground">Você não tem acesso a esta tela. Peça a liberação ao Admin do ERP.</p>
          {first ? <Button className="mt-3" onClick={() => setCategory(first.value as LegalCategory)}>Ir para {first.label}</Button> : null}
        </section>
      </main>
    </>;
  }
  return <>
    <main className={`mx-auto max-w-5xl px-4 pb-28 pt-6 sm:px-6 ${ml.main}`}>
      <section className="erp-screen-block">
      <div className="mb-5 flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><h1 className="text-xl font-semibold">{heading}</h1></div><CdeButton group="plus" screen="components/legal/legal-workspace.tsx" title={minutes?'Nova ata':category==='contracts'?'Novo contrato':'Novo documento padrão'} aria-label={minutes?'Nova ata':category==='contracts'?'Novo contrato':'Novo documento padrão'} onClick={()=>edit(null)}></CdeButton></div>
      <div className="mb-4 flex flex-wrap items-center gap-2 erp-list-toolbar">{legalFilters.menu}<Button variant="outline" size="compactIcon" title={ascending?'Data: mais antigas primeiro':'Data: mais recentes primeiro'} aria-label="Ordenar por data" onClick={()=>setAscending(!ascending)}><ArrowDownUp/></Button><ListExpandAllToggle ids={filtered.map(r=>r.id)} expanded={expanded} setExpanded={setExpanded} ariaLabel={{ open: "Recolher todos os registros", close: "Exibir todos os registros" }} onToggle={open => setListDisclosure(previous => ({ open, revision: (previous?.revision ?? 0) + 1 }))} className="ml-auto" /></div>
      {legalFilters.summary}
      {filtered.length===0?<p className="py-10 text-center text-sm text-muted-foreground">{query?'Nenhum resultado encontrado.':minutes?'Nenhuma ata cadastrada.':category==='contracts'?'Nenhum contrato cadastrado.':'Nenhum documento padrão cadastrado.'}</p>:null}
      {minutes ? <MinutesList disclosure={listDisclosure} rows={filtered} expanded={expanded} toggle={id => setExpanded(prev => { const next = new Set(prev); if(next.has(id)) next.delete(id); else next.add(id); return next; })} edit={edit} remove={setDeleting} openPdf={openDocument} user={currentUser} sign={(row,participantId,name) => setSignatureTarget({row,participantId,name})} /> : <>
      <div className="divide-y divide-border">{filtered.map(row=>{const c=parseLegalContent(row.content);const open=expanded.has(row.id);return <article key={row.id} className="py-3"><div className="flex items-center gap-2"><Button variant="outline" size="compactIcon" className="order-last shrink-0" aria-label={`${open?'Recolher':'Exibir'} ${row.title}`} onClick={()=>setExpanded(prev=>{const n=new Set(prev);if(n.has(row.id))n.delete(row.id);else n.add(row.id);return n;})}>{open?<ChevronUp/>:<ChevronDown/>}</Button><div className="min-w-0 flex-1"><div className="break-words text-sm">{row.title}</div><div className="text-xs text-muted-foreground">{minutes?legalDate(row.meeting_date):c.counterpart||legalDate(row.created_at.slice(0,10))}</div></div><Button variant="outline" size="compactIcon" title="Assinar documento" aria-label={`Assinar ${row.title}`} onClick={()=>setSignatureTarget({row,participantId:null,name:currentUser?.full_name || ''})}><FileSignature/></Button><Button variant="outline" size="compactIcon" aria-label={`Editar ${row.title}`} title="Editar" onClick={()=>edit(row)}><Pencil/></Button><Button variant="outline" size="compactIcon" aria-label={`Excluir ${row.title}`} title="Excluir" onClick={()=>setDeleting(row)}><Trash2/></Button>{row.pdf_path?<Button variant="outline" size="compactIcon" aria-label={`Abrir PDF de ${row.title}`} title="PDF" onClick={()=>openDocument(row.pdf_path||'')}><FileText/></Button>:null}{row.file_path?<Button variant="outline" size="compactIcon" aria-label={`Abrir anexo de ${row.title}`} title={row.file_name||'Documento'} onClick={()=>openDocument(row.file_path||'')}><Files/></Button>:null}</div>{open?<div className="space-y-3 pb-2 pl-8 pt-4 text-sm">{signatureEvents.data?.filter(event=>event.record_id===row.id && event.record_updated_at===row.updated_at).map(event=><p key={event.id}>{event.signer_name} — Assinado em {signatureDate(event.signed_at)}</p>)}{minutes?<><p><span className="text-muted-foreground">Local: </span>{c.location}</p><p><span className="text-muted-foreground">Participantes: </span>{c.participants.map(p=>p.name).join(', ')}</p></>:null}{c.subjects.map((s,i)=><section key={s.id} className="space-y-1"><h2 className="flex items-center gap-2"><CdeNumber screen="components/legal/legal-workspace.tsx">{i+1}</CdeNumber>{s.title}</h2><p className="whitespace-pre-wrap break-words text-muted-foreground">{s.description}</p>{minutes?<p className="whitespace-pre-wrap break-words"><span className="text-muted-foreground">Deliberações: </span>{s.decisions||'—'}</p>:null}</section>)}{minutes?<div className="space-y-1 text-xs text-muted-foreground">{legalSigners(c).map(p=><p key={p.id}>{p.name} — {p.signature?'Assinatura registrada':<span className="text-destructive">Aguardando assinatura</span>}</p>)}</div>:null}</div>:null}</article>;})}</div></>}

      </section>
    </main>
    <AppNavigation className={ml.nav} aria-label="Navegação do Legal"><div className={`mx-auto grid max-w-lg grid-cols-3 rounded-[1.75rem] border border-border bg-card/95 p-1.5 shadow-xl backdrop-blur ${ml.grid}`}>{visibleTabs.map(({value,label,icon:Icon})=><Button key={value} variant="ghost" className={`h-auto min-w-0 rounded-[1.35rem] p-0 ${category===value?'!bg-primary/15 !text-primary':'!text-muted-foreground'}`} aria-current={category===value?'page':undefined} onClick={()=>{setCategory(value);legalFilters.clear();}}><span className="flex min-h-14 flex-col items-center justify-center gap-1 px-1"><span className="menu-icon"><Icon className="h-5 w-5"/></span><span className="text-[10px] font-semibold">{label}</span></span></Button>)}</div></AppNavigation>
    <Dialog open={Boolean(draft)} onOpenChange={open=>{if(!open&&!busy)setDraft(null);}}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>{draft?.original?'Editar':minutes?'Nova ata':category==='contracts'?'Novo contrato':'Novo documento padrão'}</DialogTitle></DialogHeader>{draft?<div className="space-y-5">
      <div className="space-y-2"><Label htmlFor="legal-title">Título</Label><Input id="legal-title" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value,content:clearLegalSignatures(draft.content)})}/></div>
      {minutes ? <div className="flex flex-wrap items-end gap-3"><div className="space-y-2"><Label htmlFor="legal-meeting-type">Tipo de reunião</Label><Select value={draft.meetingType} onValueChange={value => { if(value === 'internal' || value === 'client') setDraft({...draft,meetingType:value,confidential:legalMinutesConfidentiality(value,draft.confidential)}); }}><SelectTrigger id="legal-meeting-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="internal">Interna</SelectItem><SelectItem value="client">Cliente</SelectItem></SelectContent></Select></div>{currentUser?.isAdmin && draft.meetingType==='internal' ? <div className="space-y-2"><Label htmlFor="legal-confidentiality">Visibilidade</Label><Select value={draft.confidential?'confidential':'public'} onValueChange={value=>setDraft({...draft,confidential:value==='confidential'})}><SelectTrigger id="legal-confidentiality"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="public">Pública</SelectItem><SelectItem value="confidential">Confidencial</SelectItem></SelectContent></Select></div>:null}</div> : null}
      {minutes?<><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="legal-date">Data da Reunião</Label><Input id="legal-date" type="date" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value,content:clearLegalSignatures(draft.content)})}/></div><div className="space-y-2"><Label htmlFor="legal-location">Local da Reunião</Label><Input id="legal-location" value={draft.content.location} onChange={e=>updateContent({location:e.target.value})}/></div></div><div className="space-y-2"><div className="flex items-center justify-between"><Label>Participantes</Label><CdeButton group="plus" screen="components/legal/legal-workspace.tsx" title="Adicionar participante" aria-label="Adicionar participante" onClick={()=>updateContent({participants:[...draft.content.participants,{id:crypto.randomUUID(),name:'',signature:'',signedAt:''}]})}></CdeButton></div>{participantUsers.error?<p role="alert" className="text-xs text-destructive">Não foi possível carregar os usuários. Participantes externos continuam disponíveis.</p>:null}{draft.content.participants.map((p,i)=><div key={p.id} className="flex gap-2"><ParticipantSelect index={i} name={p.name} users={participantUsers.data ?? []} onChange={name=>updateContent({participants:draft.content.participants.map(x=>x.id===p.id?{...x,name,userId:participantUsers.data?.find(user=>user.full_name===name)?.id,signature:'',signedAt:''}:x)})}/><Button variant="outline" size="compactIcon" aria-label={`Remover participante ${i+1}`} onClick={async()=>{if(await confirmAction(`Remover o participante "${p.name.trim()||`Participante ${i+1}`}"?`,{title:'Remover participante',confirmLabel:'Remover participante'}))updateContent({participants:draft.content.participants.filter(x=>x.id!==p.id)});}}><Trash2/></Button></div>)}</div></>:null}
      {category==='contracts'?<div className="space-y-2"><Label htmlFor="legal-counterpart">Fornecedor ou cliente</Label><Input id="legal-counterpart" value={draft.content.counterpart} onChange={e=>updateContent({counterpart:e.target.value})}/></div>:null}
      {category!=='contracts'?<div className="space-y-4"><div className="flex items-center justify-between"><h2 className="text-sm text-muted-foreground">{minutes?'Assuntos':'Seções'}</h2><CdeButton group="plus" screen="components/legal/legal-workspace.tsx" title={minutes?'Adicionar assunto':'Adicionar seção'} aria-label={minutes?'Adicionar assunto':'Adicionar seção'} onClick={()=>updateContent({subjects:[...draft.content.subjects,legalNewSubject(crypto.randomUUID(),draft.confidential)]})}></CdeButton></div>{<CdeSortableList ids={draft.content.subjects.map(s=>s.id)} labelOf={id=>draft.content.subjects.find(s=>s.id===id)?.title || 'Assunto'} onMove={ids=>updateContent({subjects:ids.flatMap(id=>draft.content.subjects.filter(s=>s.id===id))})}>{(id,i,handle)=>{const s=draft.content.subjects.find(s=>s.id===id);if(!s)return null;return <section key={s.id} className="space-y-3 border-t border-border pt-3"><div className="flex items-start gap-2"><span className="flex h-9 shrink-0 items-end">{handle}</span><span className="flex h-9 shrink-0 items-end"><CdeNumber screen="components/legal/legal-workspace.tsx">{i+1}</CdeNumber></span>{minutes && currentUser?.isAdmin ? <Button variant="ghost" size="compactIcon" disabled={draft.confidential} title={(draft.confidential || s.confidential)?'Assunto confidencial — clique para tornar público':'Tornar assunto confidencial'} aria-label={(draft.confidential || s.confidential)?`Tornar assunto ${i+1} público`:`Tornar assunto ${i+1} confidencial`} aria-pressed={Boolean(draft.confidential || s.confidential)} onClick={()=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,confidential:!x.confidential}:x)})}>{(draft.confidential || s.confidential)?<CdeLockIcon screen="components/legal/legal-workspace.tsx" />:<LockOpen className="h-3.5 w-3.5"/>}</Button> : null}<div className="min-w-0 flex-1 space-y-1"><Input id={`subject-title-${s.id}`} className="h-9" aria-label={`${minutes?'Assunto':'Seção'} ${i+1}`} placeholder="Título" value={s.title} onChange={e=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,title:e.target.value}:x)})}/><Label className="block text-xs font-normal text-muted-foreground" htmlFor={`subject-title-${s.id}`}>{minutes?'Título do assunto':'Título da seção'}</Label></div><Button variant="ghost" size="compactIcon" className="order-last shrink-0" aria-label={`${collapsedSubjects.has(s.id)?'Exibir':'Recolher'} assunto ${i+1}`} onClick={()=>setCollapsedSubjects(prev=>{const n=new Set(prev);if(n.has(s.id))n.delete(s.id);else n.add(s.id);return n;})}>{collapsedSubjects.has(s.id)?<ChevronDown/>:<ChevronUp/>}</Button><Button variant="outline" size="compactIcon" aria-label={`Remover assunto ${i+1}`} onClick={async()=>{if(await confirmAction(`Excluir o assunto "${s.title.trim()||`Assunto ${i+1}`}"?`,{title:'Excluir assunto',confirmLabel:'Excluir assunto'}))updateContent({subjects:draft.content.subjects.filter(x=>x.id!==s.id)});}}><Trash2/></Button></div>{!collapsedSubjects.has(s.id) && <>{minutes && currentUser?.isAdmin ? <label className="flex items-center gap-2 text-sm"><Checkbox disabled={draft.confidential} checked={Boolean(draft.confidential || s.confidential)} onCheckedChange={v=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,confidential:Boolean(v)}:x)})} />Assunto confidencial (visível somente para Admin)</label> : null}<div className="space-y-2"><Label htmlFor={`description-${s.id}`}>Descrição</Label><Textarea id={`description-${s.id}`} value={s.description} onChange={e=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,description:e.target.value}:x)})}/></div>{minutes?<div className="space-y-2"><Label htmlFor={`decisions-${s.id}`}>Deliberações</Label><Textarea id={`decisions-${s.id}`} value={s.decisions} onChange={e=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,decisions:e.target.value}:x)})}/></div>:null}{minutes ? <div className="grid gap-4 sm:grid-cols-2"><SubjectResponsibles subjectIndex={i} names={s.responsibles ?? legalSubjectResponsibles(s)} users={draft.content.participants.filter(p=>p.name.trim()).map(p=>({id:p.id,full_name:p.name}))} onChange={responsibles=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,responsibles,responsible:''}:x)})}/><div className="space-y-2"><Label htmlFor={`completion-${s.id}`}>Data de conclusão (opcional)</Label><Input id={`completion-${s.id}`} type="date" value={s.completionDate ?? ''} onChange={e=>updateContent({subjects:draft.content.subjects.map(x=>x.id===s.id?{...x,completionDate:e.target.value}:x)})}/></div></div> : null}{minutes && <MinutesAttachments id={`assunto-${i+1}`} attachments={s.attachments??[]} files={attachmentFiles[s.id]??[]} disabled={busy} onFilesChange={files=>setAttachmentFiles(previous=>({...previous,[s.id]:files}))} onRemove={id=>updateContent({subjects:draft.content.subjects.map(subject=>subject.id===s.id?{...subject,attachments:(subject.attachments??[]).filter(a=>a.id!==id)}:subject)})} />}{minutes && <SubjectActions drafts={draftActions} onDraftsChange={setDraftActions} recordId={draft.id} subjectId={s.id} userId={currentUser?.id} saved={Boolean(draft.original?.content && parseLegalContent(draft.original.content).subjects.some(subject=>subject.id===s.id))} />}</>}</section>;}}</CdeSortableList>}</div>:null}
      {minutes?<div className="space-y-3 border-t border-border pt-4"><h2 className="text-sm font-medium">Assinaturas dos participantes</h2>{legalSigners(draft.content).map(p=><div key={p.id} className="space-y-2"><div className="flex items-center gap-2"><span className="min-w-0 break-words text-sm">{p.name||'Participante'} — {p.signature && p.signedAt ? `Assinado em ${signatureDate(p.signedAt)}` : <span className="text-destructive">Aguardando assinatura</span>}</span><Button size="compactIcon" className="shrink-0" variant="outline" title="Assinar ata" disabled={!draft.original || !canSignParticipant(p,currentUser) || Boolean(p.signature) || JSON.stringify(draft.content)!==JSON.stringify(parseLegalContent(draft.original.content)) || draft.title!==draft.original.title || draft.date!==(draft.original.meeting_date||'')} aria-label={`Assinar como ${p.name}`} onClick={()=>{if(draft.original)setSignatureTarget({row:draft.original,participantId:p.id,name:p.name});}}><FileSignature/></Button></div>{p.signature?<img src={p.signature} alt={`Assinatura de ${p.name}`} className="h-16 max-w-full rounded-md border border-border bg-background"/>:null}</div>)}</div>:<div className="space-y-2"><Label htmlFor="legal-file">Documento</Label><Input id="legal-file" type="file" onChange={e=>setFile(e.target.files?.[0]||null)}/>{draft.original?.file_name?<p className="text-xs text-muted-foreground">{draft.original.file_name}</p>:null}</div>}
      {minutes && <MinutesAttachments id="ata" attachments={draft.content.attachments??[]} files={attachmentFiles["ata"]??[]} disabled={busy} onFilesChange={files=>setAttachmentFiles(previous=>({...previous,ata:files}))} onRemove={id=>updateContent({attachments:(draft.content.attachments??[]).filter(a=>a.id!==id)})} />}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4"><Button variant="outline" disabled={busy} onClick={()=>setDraft(null)}>Cancelar</Button><Button variant="outline" disabled={busy} onClick={()=>save(false)}><Save/>Salvar</Button>{category!=='contracts'?<Button variant="outline" disabled={busy} onClick={()=>save(true)}><FileText/>Salvar PDF</Button>:null}</div>
    </div>:null}</DialogContent></Dialog>
    {currentUser && <SignDocumentDialog key={signatureTarget?.row.id || 'closed'} target={signatureTarget} userId={currentUser.id} close={()=>setSignatureTarget(null)} signed={()=>setDraft(null)} />}
    <Dialog open={signatureDialog} onOpenChange={setSignatureDialog}><DialogContent><DialogHeader><DialogTitle>Assinaturas pendentes</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Todos os participantes devem confirmar suas assinaturas antes de salvar o PDF.</p><Button variant="outline" onClick={()=>setSignatureDialog(false)}>Voltar à ata</Button></DialogContent></Dialog>
    <Dialog open={Boolean(deleting)} onOpenChange={o=>{if(!o&&!busy)setDeleting(null);}}><DialogContent><DialogHeader><DialogTitle>Excluir {deleting?.title}?</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">O registro e seus documentos serão excluídos.</p><div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setDeleting(null)}>Cancelar</Button><Button variant="outline" disabled={busy} onClick={remove}><Trash2/>Excluir</Button></div></DialogContent></Dialog>
  </>;
}