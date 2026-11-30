CREATE TABLE public.cash_flow_classification_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_text text NOT NULL CHECK (length(trim(match_text)) >= 2),
  account_id uuid NOT NULL REFERENCES public.cash_flow_accounts(id),
  amount_min numeric,
  amount_max numeric,
  note text,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cash_flow_classification_rules TO authenticated;
GRANT ALL ON public.cash_flow_classification_rules TO service_role;
ALTER TABLE public.cash_flow_classification_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY cfr_all ON public.cash_flow_classification_rules FOR ALL TO authenticated USING (public.can_manage_cash_flow(auth.uid())) WITH CHECK (public.can_manage_cash_flow(auth.uid()));
CREATE TRIGGER cfr_updated_at BEFORE UPDATE ON public.cash_flow_classification_rules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.cash_flow_rule_account(_description text, _amount numeric) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE best_spec int; cnt int; acc uuid;
BEGIN
  WITH m AS (
    SELECT account_id, (CASE WHEN amount_min IS NOT NULL OR amount_max IS NOT NULL THEN 1 ELSE 0 END) spec
    FROM public.cash_flow_classification_rules
    WHERE active AND position(lower(trim(match_text)) IN lower(coalesce(_description,''))) > 0
      AND (amount_min IS NULL OR abs(_amount) >= amount_min) AND (amount_max IS NULL OR abs(_amount) <= amount_max))
  SELECT max(spec) INTO best_spec FROM m;
  IF best_spec IS NULL THEN RETURN NULL; END IF;
  SELECT count(DISTINCT r.account_id), min(r.account_id::text)::uuid INTO cnt, acc
  FROM public.cash_flow_classification_rules r
  WHERE r.active AND position(lower(trim(r.match_text)) IN lower(coalesce(_description,''))) > 0
    AND (r.amount_min IS NULL OR abs(_amount) >= r.amount_min) AND (r.amount_max IS NULL OR abs(_amount) <= r.amount_max)
    AND (CASE WHEN r.amount_min IS NOT NULL OR r.amount_max IS NOT NULL THEN 1 ELSE 0 END) = best_spec;
  RETURN CASE WHEN cnt = 1 THEN acc ELSE NULL END;
END $$;

CREATE OR REPLACE FUNCTION public.cash_flow_apply_rule_on_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.account_id IS NULL THEN NEW.account_id := public.cash_flow_rule_account(NEW.description, NEW.amount); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cash_flow_transactions_apply_rule BEFORE INSERT ON public.cash_flow_transactions FOR EACH ROW EXECUTE FUNCTION public.cash_flow_apply_rule_on_insert();

CREATE OR REPLACE FUNCTION public.cash_flow_apply_rules() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  IF NOT public.can_manage_cash_flow(auth.uid()) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  UPDATE public.cash_flow_transactions t SET account_id = x.acc
  FROM (SELECT id, public.cash_flow_rule_account(description, amount) acc FROM public.cash_flow_transactions WHERE account_id IS NULL) x
  WHERE t.id = x.id AND x.acc IS NOT NULL;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.cash_flow_apply_rules(), public.cash_flow_rule_account(text,numeric) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.cash_flow_apply_rules(), public.cash_flow_rule_account(text,numeric) TO authenticated;