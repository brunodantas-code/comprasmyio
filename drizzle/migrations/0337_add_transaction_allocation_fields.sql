ALTER TABLE public.cash_flow_transactions
  ADD COLUMN cost_center_id uuid NULL REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  ADD COLUMN project_id uuid NULL REFERENCES public.projects(id) ON DELETE SET NULL,
  ADD COLUMN client_id uuid NULL REFERENCES public.clients(id) ON DELETE SET NULL;

CREATE INDEX cash_flow_transactions_cost_center_id_idx ON public.cash_flow_transactions(cost_center_id);
CREATE INDEX cash_flow_transactions_project_id_idx ON public.cash_flow_transactions(project_id);
CREATE INDEX cash_flow_transactions_client_id_idx ON public.cash_flow_transactions(client_id);