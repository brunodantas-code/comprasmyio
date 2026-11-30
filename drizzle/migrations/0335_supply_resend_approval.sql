-- Reenvio de um approval rejeitado: o solicitante corrige o pedido e reabre a
-- mesma cadeia, com o mesmo número, sem criar uma nova solicitação.
CREATE OR REPLACE FUNCTION public.supply_resend_approval(_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  o public.purchase_orders%ROWTYPE;
  actor uuid := auth.uid();
  v_motivo text;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Sessão não encontrada'; END IF;

  SELECT * INTO o FROM public.purchase_orders WHERE id = _order_id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;
  IF NOT (o.requester_id = actor OR public.can_manage_limits(actor)) THEN
    RAISE EXCEPTION 'Somente o solicitante ou um Admin pode reenviar';
  END IF;
  IF o.approval_status <> 'rejeitado' THEN
    RAISE EXCEPTION 'Somente solicitações rejeitadas podem ser reenviadas';
  END IF;
  IF o.status = 'cancelado' THEN RAISE EXCEPTION 'Solicitação cancelada não pode ser reenviada'; END IF;

  SELECT string_agg(DISTINCT NULLIF(trim(comment), ''), ' | ')
    INTO v_motivo
    FROM public.approval_steps
   WHERE order_id = _order_id AND status = 'rejeitado';

  DELETE FROM public.approval_steps WHERE order_id = _order_id;
  -- O disparo em estimated_value reconstrói a cadeia e recalcula a situação.
  UPDATE public.purchase_orders SET estimated_value = estimated_value WHERE id = _order_id;

  INSERT INTO public.order_logs(order_id, actor_id, action, details)
  VALUES (_order_id, actor, 'reenviado_para_aprovacao',
          jsonb_build_object('motivo_da_rejeicao', v_motivo));
END;
$function$;

GRANT EXECUTE ON FUNCTION public.supply_resend_approval(uuid) TO authenticated;