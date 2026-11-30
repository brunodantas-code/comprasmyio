CREATE OR REPLACE FUNCTION public.guard_legal_record_confidentiality() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE prior_ids jsonb:='[]'::jsonb;
BEGIN
 IF NEW.is_confidential AND (NEW.category <> 'minutes' OR coalesce(NEW.meeting_type,'internal') <> 'internal') THEN RAISE EXCEPTION 'Somente atas internas podem ser confidenciais'; END IF;
 IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN
  IF TG_OP='INSERT' AND NEW.is_confidential THEN RAISE EXCEPTION 'Somente Admin pode tornar uma ata confidencial'; END IF;
  IF TG_OP='UPDATE' AND (OLD.is_confidential OR NEW.is_confidential IS DISTINCT FROM OLD.is_confidential) THEN RAISE EXCEPTION 'Somente Admin pode alterar a confidencialidade da ata'; END IF;
 END IF;
 IF TG_OP='UPDATE' THEN prior_ids:=coalesce((SELECT jsonb_agg(s->>'id') FROM jsonb_array_elements(coalesce(OLD.content->'subjects','[]'::jsonb)) s),'[]'::jsonb); END IF;
 IF NEW.is_confidential AND jsonb_typeof(NEW.content->'subjects')='array' THEN
  NEW.content:=jsonb_set(NEW.content,'{subjects}',coalesce((SELECT jsonb_agg(CASE WHEN prior_ids ? (s->>'id') THEN s ELSE s || jsonb_build_object('confidential',true) END) FROM jsonb_array_elements(NEW.content->'subjects') s),'[]'::jsonb));
 END IF;
 RETURN NEW;
END $$;