import { applyMenuNames } from "@/components/cde/menu-names";
import { useMenuNames } from "@/components/cde/use-menu-names";
import { useAppMenuLayout } from "@/components/cde/cde-menu-type";
import { AppNavigation } from "@/components/ui/app-navigation";
import { useAppMenuAccess } from "@/hooks/use-app-menu-access";
import { useMenuOrders, sortByMenuOrder } from "@/components/cde/menu-order";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { CalendarClock, GitCompareArrows, ListTree, ReceiptText, WalletCards, WandSparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { SettlementTab } from "@/components/cash-flow/settlement-tab";
import { ReconciliationTab } from "@/components/cash-flow/reconciliation-tab";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { MyioCashFlowLogo } from "@/components/myio-cash-flow-logo";
import { PayablesTab } from "@/components/cash-flow/payables-tab";
import { ChartOfAccountsTab } from "@/components/cash-flow/chart-of-accounts-tab";
import { CashRegisterTab } from "@/components/cash-flow/cash-register-tab";
import { ClassificationTab } from "@/components/cash-flow/classification-tab";
import { AppHeader } from "@/components/app-header";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/cash-flow")({
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.from("user_app_access").select("app_key").eq("user_id", context.user.id).eq("app_key", "cash_flow").maybeSingle();
    if (!data) throw redirect({ to: "/portal" });
  },
  component: CashFlowPage,
  head: () => ({
    meta: [
      { title: "Gestão financeira | myio Finance" },
      { name: "description", content: "Plano de Contas, pagamentos e movimentações bancárias no myio Finance." },
      { property: "og:title", content: "Gestão financeira | myio Finance" },
      { property: "og:description", content: "Plano de Contas, pagamentos e movimentações bancárias da plataforma myio ERP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function CashFlowPage() {
  const ml = useAppMenuLayout("Finance");
  const user = Route.useRouteContext().user;
  const { data: menuOrders } = useMenuOrders();
  const menuNames = useMenuNames().data;
  const menu = useAppMenuAccess("cash_flow");
  const [section, setSection] = useState("payables");
  const tabs = [
    { value: "payables", label: "Contas a pagar", icon: ReceiptText },
    { value: "settlement", label: "Liquidação", icon: CalendarClock },
    { value: "reconciliation", label: "Conciliação", icon: GitCompareArrows },
    { value: "accounts", label: "Plano de Contas", icon: ListTree },
    { value: "classification", label: "Alocação De-Para", icon: WandSparkles },
    { value: "cash", label: "Caixa", icon: WalletCards },
  ];
  const [settlementMode, setSettlementMode] = useState<"schedule" | "release">("schedule");
  const { data: roles } = useQuery({ queryKey: ["cash-flow-roles", user.id], queryFn: async () => {
    const [m, r] = await Promise.all([supabase.rpc("can_manage_cash_flow", { _user_id: user.id }), supabase.rpc("can_release_cash_flow", { _user_id: user.id })]);
    return { manage: !!m.data, release: !!r.data };
  } });
  const canTab = (value: string) => value === "settlement" ? menu.canAccess("schedule") || menu.canAccess("release") : menu.canAccess(value);
  const modes = (["schedule", "release"] as const).filter((k) => menu.canAccess(k));
  const mode = modes.includes(settlementMode) ? settlementMode : modes[0] ?? "schedule";
  const orderedTabs = applyMenuNames(sortByMenuOrder(tabs, menuOrders?.["Cash Flow|Barra inferior"]), menuNames, "Finance", "Barra inferior");
  const visibleTabs = menu.isPending ? orderedTabs : orderedTabs.filter((item) => canTab(item.value));
  if (!menu.isPending && !canTab(section)) {
    const first = visibleTabs[0];
    return (
      <div className="min-h-screen bg-background">
        <AppHeader manualApp="Finance" logo={<MyioCashFlowLogo className="text-xl sm:text-2xl" />} />
        <main className={`mx-auto max-w-[1500px] px-4 pb-28 pt-6 sm:px-6 ${ml.main}`}>
          <section className="erp-screen-block">
            <p className="text-sm text-muted-foreground">Você não tem acesso a esta tela. Peça a liberação ao Admin do ERP.</p>
            {first ? <Button onClick={() => setSection(first.value)}>Ir para {first.label}</Button> : null}
          </section>
        </main>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-background">
      <AppHeader manualApp="Finance" logo={<MyioCashFlowLogo className="text-xl sm:text-2xl" />} />
      <main className={`mx-auto max-w-[1500px] px-4 pb-28 pt-6 sm:px-6 ${ml.main}`}>
        <section className="erp-screen-block">
        <p className="mb-6 text-muted-foreground">Planejamento, pagamentos e posição bancária em um só lugar.</p>
        <Tabs value={section} onValueChange={setSection} className="space-y-5">
          <TabsContent value="payables"><PayablesTab userId={user.id} /></TabsContent>
          <TabsContent value="settlement">
            {modes.length > 1 ? <div className="mb-4 inline-flex rounded-lg border p-1">{modes.map((k) => <Button key={k} size="sm" variant="ghost" className={mode === k ? "!bg-primary/15 !text-primary" : ""} onClick={() => setSettlementMode(k)}>{k === "schedule" ? "Agendamento" : "Liberação"}</Button>)}</div> : null}
            <SettlementTab userId={user.id} mode={mode} canSchedule={!!roles?.manage} canRelease={!!roles?.release} />
          </TabsContent>
          <TabsContent value="reconciliation"><ReconciliationTab userId={user.id} /></TabsContent>
          <TabsContent value="accounts"><ChartOfAccountsTab userId={user.id} /></TabsContent>
          <TabsContent value="classification"><ClassificationTab userId={user.id} /></TabsContent>
          <TabsContent value="cash"><CashRegisterTab userId={user.id} /></TabsContent>
        </Tabs>
        </section>
      </main>
      <AppNavigation className={ml.nav} aria-label="Navegação do Finance">
        <div className={`mx-auto grid max-w-2xl grid-flow-col auto-cols-fr items-stretch rounded-[1.75rem] border border-border bg-card/95 p-1.5 shadow-xl backdrop-blur supports-[backdrop-filter]:bg-card/90 ${ml.grid}`}>
          {visibleTabs.map(({ value, label, icon: Icon }) => {
            const active = section === value;
            return <Button key={value} type="button" variant="ghost" className={`h-auto min-w-0 rounded-[1.35rem] p-0 shadow-none ${active ? "!bg-primary/15 !text-primary hover:!bg-primary/20 hover:!text-primary" : "!bg-transparent !text-muted-foreground hover:!bg-muted hover:!text-foreground"}`} onClick={() => setSection(value)} aria-current={active ? "page" : undefined}><span className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1"><span className="menu-icon"><Icon className="h-5 w-5 shrink-0" /></span><span className="max-w-full whitespace-normal text-[10px] font-semibold leading-tight">{label}</span></span></Button>;
          })}
        </div>
      </AppNavigation>
    </div>
  );
}