import { createFileRoute, redirect } from "@tanstack/react-router";

/** Endereço antigo: mantém links salvos funcionando e leva à tela atual de OKRs e KPIs. */
export const Route = createFileRoute("/_authenticated/indicadores")({
  beforeLoad: () => {
    throw redirect({ to: "/okrs-e-kpis", replace: true });
  },
  component: () => null,
});
