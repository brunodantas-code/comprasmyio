ALTER TABLE public.legal_records ADD COLUMN meeting_type text;
ALTER TABLE public.legal_records ADD CONSTRAINT legal_records_meeting_type_check CHECK (meeting_type IN ('internal','client'));
UPDATE public.legal_records SET meeting_type = CASE WHEN id IN ('16091c1a-69bd-4d42-98ab-69b26bad36ac','e077c6b3-471c-41d6-9f8b-34a0849c87ac','1deb44ba-35aa-4c87-bc9f-503868a1c9dc') THEN 'client' ELSE 'internal' END WHERE category='minutes';
COMMENT ON COLUMN public.legal_records.meeting_type IS 'List grouping metadata outside signed meeting content; internal or client.';