import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { APP_ICONS } from "@/lib/app-icons";
import { ERP_ICON_OPTIONS, erpIconKey } from "@/lib/erp-icon";

/**
 * Símbolo de um app no padrão da lista "Apps atendidos pelo Code": preto, e o
 * ERP geral com a arte oficial do seu atalho de iPhone.
 */
export function CodeAppSymbol({ appKey, className = "h-4 w-4" }: { appKey: string; className?: string }) {
  const erpIcon = useQuery({
    queryKey: ["code-erp-icon"],
    queryFn: async () => {
      const result = await supabase.rpc("public_erp_icon");
      if (result.error) throw result.error;
      const base = ERP_ICON_OPTIONS.find((option) => option.key === erpIconKey(result.data))?.base ?? "";
      return `${base}/apple-touch-icon.png`;
    },
    enabled: appKey === "erp",
  });
  if (appKey === "erp") return <img src={erpIcon.data ?? "/apple-touch-icon.png"} alt="" className={`${className} object-contain`} />;
  const Icon = APP_ICONS[appKey]?.[0];
  return Icon ? <Icon className={className} /> : null;
}
