import { MENU_PERMISSION_GROUPS, type MenuPermissionGroup } from "@/lib/menu-permissions";

/**
 * Catálogo de menus e submenus de cada aplicativo.
 *
 * O Supply já tinha o dele em `menu-permissions.ts`; os demais apps passam a ter
 * a própria lista, declarada aqui, para que a tela Acessos mostre os mesmos
 * checkboxes de menu e submenu em todos eles. As chaves acompanham os `value`
 * usados na navegação de cada app, para que a mesma chave sirva para esconder o
 * item e para bloquear a tela.
 */
export const APP_MENU_CATALOGS: Record<string, MenuPermissionGroup[]> = {
  supply: MENU_PERMISSION_GROUPS,
  spend: [
    { key: "receipts", label: "Meus comprovantes", children: [] },
    { key: "reconcile", label: "Conciliação", children: [] },
    { key: "advances", label: "Adiantamentos", children: [] },
    { key: "cards", label: "Cartões", children: [] },
    { key: "allocations", label: "Alocação Automática (De-Para)", children: [] },
    { key: "categories", label: "Categorias de despesas", children: [] },
    { key: "logs", label: "Histórico", children: [] },
  ],
  cash_flow: [
    { key: "payables", label: "Contas a pagar", children: [] },
    { key: "schedule", label: "Agendamento", children: [] },
    { key: "release", label: "Liberação para liquidação", children: [] },
    { key: "reconciliation", label: "Conciliação bancária", children: [] },
    { key: "accounts", label: "Plano de Contas", children: [] },
    { key: "classification", label: "Alocação De-Para", children: [] },
    { key: "cash", label: "Caixa", children: [] },
  ],
  crm: [
    { key: "painel", label: "Painel", children: [] },
    { key: "leads", label: "Leads", children: [] },
    { key: "empresas", label: "Empresas", children: [] },
    { key: "funil", label: "Funil", children: [] },
    { key: "oportunidades", label: "Oportunidades", children: [] },
    { key: "propostas", label: "Propostas", children: [] },
    { key: "precos", label: "Preços", children: [] },
    { key: "config", label: "Configurações", children: [] },
  ],
  legal: [
    { key: "contracts", label: "Contratos", children: [] },
    { key: "minutes", label: "Atas de Reunião", children: [] },
    { key: "templates", label: "Documentos Padrão", children: [] },
  ],
  chamados: [
    { key: "painel", label: "Painel Global", children: [] },
    { key: "clientes", label: "Clientes", children: [] },
    { key: "responsaveis", label: "Responsáveis", children: [] },
    { key: "chamados", label: "Chamados", children: [] },
  ],
  development: [
    {
      key: "tickets",
      label: "Tickets",
      children: [
        { key: "tickets_novo", label: "Novo ticket" },
        { key: "tickets_acompanhamento", label: "Acompanhamento" },
      ],
    },
  ],
  mytosis: [
    { key: "flow", label: "Fluxogramas", children: [] },
    { key: "processes", label: "Processos", children: [] },
  ],
  projects: [
    { key: "cronograma", label: "Cronograma", children: [] },
    { key: "kanban", label: "Quadro", children: [] },
    { key: "lista", label: "Lista", children: [] },
    { key: "calendario", label: "Calendário", children: [] },
    { key: "carga", label: "Carga da equipe", children: [] },
    { key: "escopo", label: "Escopo / EAP", children: [] },
    { key: "equipe", label: "Equipe e recursos", children: [] },
    { key: "custos", label: "Custos", children: [] },
    { key: "baseline", label: "Linha de base", children: [] },
    { key: "historico", label: "Histórico", children: [] },
  ],
  indicadores: [
    { key: "okrs", label: "OKRs", children: [] },
    { key: "kpis", label: "KPIs", children: [] },
    { key: "checkins", label: "Check-ins", children: [] },
    { key: "cycles", label: "Ciclos", children: [] },
    { key: "areas", label: "Áreas, equipe e reuniões", children: [] },
  ],
};

/** Apps que a área Acessos administra com checkboxes de menu e submenu. */
export const APP_MENU_CATALOG_KEYS = Object.keys(APP_MENU_CATALOGS);

export function appMenuCatalog(appKey: string): MenuPermissionGroup[] {
  return APP_MENU_CATALOGS[appKey] ?? [];
}

/** Todas as chaves (grupo + submenus) de um app, na ordem do catálogo. */
export function appMenuKeys(appKey: string): string[] {
  return appMenuCatalog(appKey).flatMap((group) => [group.key, ...group.children.map((child) => child.key)]);
}
