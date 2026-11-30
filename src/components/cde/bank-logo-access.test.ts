import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("bank logo storage access", () => {
  const sql = readFileSync(new URL("../../../drizzle/migrations/0339_restrict_cde_bank_logo_reads.sql", import.meta.url), "utf8");

  it("limits shared logo reads to authenticated administrators or Finance bank readers", () => {
    expect(sql).toMatch(/ALTER POLICY cde_bank_logos_read ON storage\.objects/);
    expect(sql).toMatch(/TO authenticated/);
    expect(sql).toMatch(/bucket_id = 'cde-bank-logos'\s+AND auth\.uid\(\) IS NOT NULL\s+AND \(/);
    expect(sql).toMatch(/public\.is_erp_admin\(auth\.uid\(\)\)\s+OR public\.can_manage_cash_flow\(auth\.uid\(\)\)\s+OR public\.can_release_cash_flow\(auth\.uid\(\)\)/);
    expect(sql).not.toMatch(/(?:CREATE|ALTER|DROP) POLICY (?!cde_bank_logos_read)/);
  });
});