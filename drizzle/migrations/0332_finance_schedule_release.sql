ALTER TABLE public.cash_flow_payables
  ADD COLUMN IF NOT EXISTS payment_stage text NOT NULL DEFAULT 'aberto',
  ADD COLUMN IF NOT EXISTS scheduled_date date,
  ADD COLUMN IF NOT EXISTS scheduled_bank_account_id uuid REFERENCES public.cash_flow_bank_accounts(id),
  ADD COLUMN IF NOT EXISTS scheduled_by uuid,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS schedule_note text,
  ADD COLUMN IF NOT EXISTS released_by uuid,
  ADD COLUMN IF NOT EXISTS released_at timestamptz,
  ADD COLUMN IF NOT EXISTS release_comment text;
ALTER TABLE public.cash_flow_payables ADD CONSTRAINT cash_flow_payables_stage_chk CHECK (payment_stage IN ('aberto','aguardando_liberacao','liberado','rejeitado','pago'));

CREATE OR REPLACE FUNCTION public.can_release_cash_flow(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','private' AS $$
  SELECT private.has_app_access(_user_id,'cash_flow') AND (public.has_role(_user_id,'cfo') OR public.has_role(_user_id,'ceo') OR private.is_erp_admin(_user_id));
$$;

CREATE OR REPLACE FUNCTION public.cash_flow_schedule_payables(_ids uuid[], _date date, _bank uuid, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record;
BEGIN
  IF NOT public.can_manage_cash_flow(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão para agendar pagamentos.'; END IF;
  IF _date IS NULL OR _bank IS NULL THEN RAISE EXCEPTION 'Informe a data e a conta bancária.'; END IF;
  FOR r IN SELECT id, status, payment_stage FROM public.cash_flow_payables WHERE id = ANY(_ids) FOR UPDATE LOOP
    IF r.status NOT IN ('a_pagar','parcialmente_conciliado') OR r.payment_stage NOT IN ('aberto','rejeitado','aguardando_liberacao') THEN
      RAISE EXCEPTION 'Só é possível agendar pagamentos classificados e ainda não liberados.'; END IF;
    UPDATE public.cash_flow_payables SET payment_stage='aguardando_liberacao', scheduled_date=_date, scheduled_bank_account_id=_bank,
      scheduled_by=auth.uid(), scheduled_at=now(), schedule_note=nullif(trim(_note),''), released_by=NULL, released_at=NULL, release_comment=NULL WHERE id=r.id;
    INSERT INTO public.cash_flow_payable_logs(payable_id, actor_id, action, details) VALUES (r.id, auth.uid(), 'Pagamento agendado', jsonb_build_object('data', _date, 'conta', _bank, 'observacao', _note));
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.cash_flow_decide_release(_ids uuid[], _approve boolean, _comment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record;
BEGIN
  IF NOT public.can_release_cash_flow(auth.uid()) THEN RAISE EXCEPTION 'Somente CFO, CEO ou Admin do ERP liberam pagamentos.'; END IF;
  IF NOT _approve AND coalesce(trim(_comment),'') = '' THEN RAISE EXCEPTION 'Informe o motivo da recusa.'; END IF;
  FOR r IN SELECT id, payment_stage, scheduled_by FROM public.cash_flow_payables WHERE id = ANY(_ids) FOR UPDATE LOOP
    IF r.payment_stage <> 'aguardando_liberacao' THEN RAISE EXCEPTION 'Pagamento não está aguardando liberação.'; END IF;
    IF r.scheduled_by = auth.uid() THEN RAISE EXCEPTION 'Quem agendou não pode liberar o próprio agendamento.'; END IF;
    UPDATE public.cash_flow_payables SET payment_stage = CASE WHEN _approve THEN 'liberado' ELSE 'rejeitado' END,
      released_by=auth.uid(), released_at=now(), release_comment=nullif(trim(_comment),'') WHERE id=r.id;
    INSERT INTO public.cash_flow_payable_logs(payable_id, actor_id, action, details) VALUES (r.id, auth.uid(), CASE WHEN _approve THEN 'Liquidação liberada' ELSE 'Liquidação recusada' END, jsonb_build_object('comentario', _comment));
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.cash_flow_mark_paid(_ids uuid[], _paid_on date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record;
BEGIN
  IF NOT public.can_manage_cash_flow(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  FOR r IN SELECT id, payment_stage FROM public.cash_flow_payables WHERE id = ANY(_ids) FOR UPDATE LOOP
    IF r.payment_stage <> 'liberado' THEN RAISE EXCEPTION 'Só pagamentos liberados podem ser marcados como pagos.'; END IF;
    UPDATE public.cash_flow_payables SET payment_stage='pago', paid_at=coalesce(_paid_on,current_date),
      status = CASE WHEN status='a_pagar' THEN 'pago' ELSE status END WHERE id=r.id;
    INSERT INTO public.cash_flow_payable_logs(payable_id, actor_id, action, details) VALUES (r.id, auth.uid(), 'Pagamento efetuado', jsonb_build_object('data', coalesce(_paid_on,current_date)));
  END LOOP;
END $$;

REVOKE EXECUTE ON FUNCTION public.cash_flow_schedule_payables(uuid[],date,uuid,text), public.cash_flow_decide_release(uuid[],boolean,text), public.cash_flow_mark_paid(uuid[],date), public.can_release_cash_flow(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.cash_flow_schedule_payables(uuid[],date,uuid,text), public.cash_flow_decide_release(uuid[],boolean,text), public.cash_flow_mark_paid(uuid[],date), public.can_release_cash_flow(uuid) TO authenticated;

-- payables are visible to releasers too
CREATE POLICY cash_flow_payables_select_release ON public.cash_flow_payables FOR SELECT TO authenticated USING (public.can_release_cash_flow(auth.uid()));
CREATE POLICY cash_flow_bank_accounts_select_release ON public.cash_flow_bank_accounts FOR SELECT TO authenticated USING (public.can_release_cash_flow(auth.uid()));