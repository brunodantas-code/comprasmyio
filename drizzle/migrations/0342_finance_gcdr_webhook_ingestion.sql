CREATE TABLE public.cash_flow_bank_sync_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'BS2',
  event_id text NOT NULL,
  kind text NOT NULL,
  occurred_at timestamptz NOT NULL,
  bank_account_id uuid REFERENCES public.cash_flow_bank_accounts(id),
  transaction_id uuid REFERENCES public.cash_flow_transactions(id),
  payload jsonb NOT NULL,
  processing_status text NOT NULL DEFAULT 'received',
  processing_error text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider, event_id)
);

GRANT SELECT ON public.cash_flow_bank_sync_events TO authenticated;
GRANT ALL ON public.cash_flow_bank_sync_events TO service_role;

ALTER TABLE public.cash_flow_bank_sync_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY cash_flow_bank_sync_events_select ON public.cash_flow_bank_sync_events
FOR SELECT TO authenticated
USING (public.can_manage_cash_flow(auth.uid()) OR public.can_release_cash_flow(auth.uid()));

CREATE OR REPLACE FUNCTION public.cash_flow_ingest_gcdr_event(
  _event_id text,
  _kind text,
  _occurred_at timestamptz,
  _bank_code text,
  _agency text,
  _account_number text,
  _external_id text,
  _posted_at date,
  _description text,
  _amount numeric,
  _payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event public.cash_flow_bank_sync_events%ROWTYPE;
  v_existing_event public.cash_flow_bank_sync_events%ROWTYPE;
  v_bank_account_id uuid;
  v_matches integer;
  v_transaction_id uuid;
  v_period date;
  v_dedupe_key text;
  v_status text;
  v_error text;
BEGIN
  INSERT INTO public.cash_flow_bank_sync_events (event_id, kind, occurred_at, payload)
  VALUES (_event_id, _kind, _occurred_at, _payload)
  ON CONFLICT (provider, event_id) DO NOTHING
  RETURNING * INTO v_event;

  IF v_event.id IS NULL THEN
    SELECT * INTO v_existing_event
    FROM public.cash_flow_bank_sync_events
    WHERE provider = 'BS2' AND event_id = _event_id;
    RETURN jsonb_build_object('duplicate', true, 'status', v_existing_event.processing_status, 'eventId', v_existing_event.event_id);
  END IF;

  IF _kind = 'ping' THEN
    UPDATE public.cash_flow_bank_sync_events
    SET processing_status = 'processed', processed_at = now()
    WHERE id = v_event.id;
    RETURN jsonb_build_object('duplicate', false, 'status', 'processed', 'eventId', _event_id);
  END IF;

  IF _kind <> 'movimentacao' THEN
    RAISE EXCEPTION 'Tipo de evento não suportado: %', _kind;
  END IF;

  SELECT count(*), min(id) INTO v_matches, v_bank_account_id
  FROM public.cash_flow_bank_accounts
  WHERE active
    AND regexp_replace(coalesce(agency, ''), '[^0-9]', '', 'g') = regexp_replace(coalesce(_agency, ''), '[^0-9]', '', 'g')
    AND regexp_replace(coalesce(account_number, ''), '[^0-9A-Za-z]', '', 'g') = regexp_replace(coalesce(_account_number, ''), '[^0-9A-Za-z]', '', 'g');

  IF v_matches <> 1 THEN
    v_status := 'unmatched';
    v_error := CASE WHEN v_matches = 0
      THEN 'Nenhuma conta bancária ativa corresponde à agência e conta informadas.'
      ELSE 'Mais de uma conta bancária corresponde à agência e conta informadas.'
    END;
    UPDATE public.cash_flow_bank_sync_events
    SET processing_status = v_status, processing_error = v_error, processed_at = now()
    WHERE id = v_event.id;
    RETURN jsonb_build_object('duplicate', false, 'status', v_status, 'eventId', _event_id);
  END IF;

  IF _external_id IS NULL OR btrim(_external_id) = ''
    OR _posted_at IS NULL
    OR _description IS NULL OR btrim(_description) = ''
    OR _amount IS NULL OR _amount = 0 THEN
    RAISE EXCEPTION 'Movimentação incompleta.';
  END IF;

  v_period := date_trunc('month', _posted_at)::date;
  v_dedupe_key := encode(digest(
    v_bank_account_id::text || '|' || _external_id || '|' || _posted_at::text || '|' || _amount::text || '|' || btrim(_description),
    'sha256'
  ), 'hex');

  INSERT INTO public.cash_flow_transactions (
    bank_account_id, external_id, posted_at, amount, description, dedupe_key,
    fiscal_period, competence_period, cash_period, created_by
  ) VALUES (
    v_bank_account_id, _external_id, _posted_at, _amount, btrim(_description), v_dedupe_key,
    v_period, v_period, v_period, NULL
  )
  ON CONFLICT (bank_account_id, dedupe_key) DO NOTHING
  RETURNING id INTO v_transaction_id;

  IF v_transaction_id IS NULL THEN
    SELECT id INTO v_transaction_id
    FROM public.cash_flow_transactions
    WHERE bank_account_id = v_bank_account_id AND dedupe_key = v_dedupe_key;
    v_status := 'duplicate_transaction';
  ELSE
    v_status := 'processed';
  END IF;

  UPDATE public.cash_flow_bank_sync_events
  SET bank_account_id = v_bank_account_id, transaction_id = v_transaction_id,
      processing_status = v_status, processed_at = now()
  WHERE id = v_event.id;

  RETURN jsonb_build_object('duplicate', false, 'status', v_status, 'eventId', _event_id, 'transactionId', v_transaction_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cash_flow_ingest_gcdr_event(text,text,timestamptz,text,text,text,text,date,text,numeric,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cash_flow_ingest_gcdr_event(text,text,timestamptz,text,text,text,text,date,text,numeric,jsonb) TO service_role;