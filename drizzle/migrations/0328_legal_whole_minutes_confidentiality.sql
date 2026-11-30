ALTER TABLE public.legal_records ADD COLUMN is_confidential boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.legal_records.is_confidential IS 'Admin-only visibility for an entire internal meeting, independent of signed content and per-subject confidentiality.';
CREATE FUNCTION public.guard_legal_record_confidentiality() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.is_confidential AND (NEW.category <> 'minutes' OR coalesce(NEW.meeting_type,'internal') <> 'internal') THEN RAISE EXCEPTION 'Somente atas internas podem ser confidenciais'; END IF;
 IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN
  IF TG_OP='INSERT' AND NEW.is_confidential THEN RAISE EXCEPTION 'Somente Admin pode tornar uma ata confidencial'; END IF;
  IF TG_OP='UPDATE' AND (OLD.is_confidential OR NEW.is_confidential IS DISTINCT FROM OLD.is_confidential) THEN RAISE EXCEPTION 'Somente Admin pode alterar a confidencialidade da ata'; END IF;
 END IF;
 IF NEW.is_confidential AND jsonb_typeof(NEW.content->'subjects')='array' THEN
  NEW.content:=jsonb_set(NEW.content,'{subjects}',coalesce((SELECT jsonb_agg(s || jsonb_build_object('confidential',true)) FROM jsonb_array_elements(NEW.content->'subjects') s),'[]'::jsonb));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER legal_record_confidentiality BEFORE INSERT OR UPDATE ON public.legal_records FOR EACH ROW EXECUTE FUNCTION public.guard_legal_record_confidentiality();
CREATE POLICY legal_records_confidential_scope ON public.legal_records AS RESTRICTIVE FOR ALL TO authenticated USING (NOT is_confidential OR public.has_role(auth.uid(),'admin')) WITH CHECK (NOT is_confidential OR public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.legal_subject_visible(_record_id uuid, _subject_id text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.legal_records r WHERE r.id=_record_id AND (public.has_role(auth.uid(),'admin') OR (NOT r.is_confidential AND NOT EXISTS(SELECT 1 FROM public.legal_confidential_subjects c WHERE c.record_id=_record_id AND c.subject_id=_subject_id))));
$$;