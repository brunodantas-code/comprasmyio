import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import bs2Logo from "@/assets/banco-bs2-logo.png.asset.json";

export const BANK_LOGO_GROUP = "bank_logos";
export const BANK_LOGO_BUCKET = "cde-bank-logos";
export type BankLogoConfig = Record<string, { path: string; fileName: string }>;
export function parseBankLogos(raw?: string | null): BankLogoConfig {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, { path: string; fileName: string }] => {
      const value: unknown = entry[1];
      return !!value && typeof value === "object" && "path" in value && typeof value.path === "string" && "fileName" in value && typeof value.fileName === "string";
    }));
  } catch { return {}; }
}
export function defaultBankLogo(name: string, bankName: string) {
  return /\bbs2\b/i.test(`${name} ${bankName}`) || bankName === "218" ? bs2Logo.url : null;
}
export function useBankLogoConfig() {
  return useQuery({ queryKey: ["cde-bank-logos"], queryFn: async () => {
    const { data, error } = await supabase.from("cde_selected").select("variant_key").eq("group_key", BANK_LOGO_GROUP).eq("is_primary", true).maybeSingle();
    if (error) throw error;
    return { config: parseBankLogos(data?.variant_key), exists: Boolean(data) };
  } });
}
export function BankLogo({ bank, fallback = null }: { bank: { id: string; name: string; bank_name: string }; fallback?: ReactNode }) {
  const { data } = useBankLogoConfig();
  const path = data?.config[bank.id]?.path;
  const { data: url } = useQuery({ queryKey: ["cde-bank-logo-url", path], enabled: Boolean(path), staleTime: 45 * 60 * 1000, queryFn: async () => {
    if (!path) return null;
    const result = await supabase.storage.from(BANK_LOGO_BUCKET).createSignedUrl(path, 3600);
    if (result.error) throw result.error;
    return result.data.signedUrl;
  } });
  const src = url ?? defaultBankLogo(bank.name, bank.bank_name);
  return src ? <img src={src} alt={`Logomarca ${bank.name}`} className="size-12 shrink-0 object-contain" /> : null;
}