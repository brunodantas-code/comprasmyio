import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { gcdrFinanceEventSchema, verifyGcdrFinanceSignature } from "@/lib/gcdr-finance-webhook";

const MAX_BODY_BYTES = 256_000;
const ingestionResultSchema = z.object({
  duplicate: z.boolean(),
  status: z.enum(["processed", "duplicate_transaction", "unmatched", "received"]),
  eventId: z.string(),
  transactionId: z.string().uuid().optional(),
});

export const Route = createFileRoute("/api/public/hooks/gcdr-finance")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["GCDR_FINANCE_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ ok: false, error: "Integração ainda não configurada." }, { status: 503 });

        const contentLength = Number(request.headers.get("content-length") ?? 0);
        if (contentLength > MAX_BODY_BYTES) return Response.json({ ok: false, error: "Conteúdo excede o limite." }, { status: 413 });
        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
          return Response.json({ ok: false, error: "Conteúdo excede o limite." }, { status: 413 });
        }

        const timestamp = request.headers.get("x-gcdr-timestamp");
        const signature = request.headers.get("x-gcdr-signature");
        const authorized = await verifyGcdrFinanceSignature({ secret, timestamp, signature, body: rawBody });
        if (!authorized) return Response.json({ ok: false, error: "Assinatura inválida ou expirada." }, { status: 401 });

        let payload: unknown;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return Response.json({ ok: false, error: "JSON inválido." }, { status: 400 });
        }
        const parsed = gcdrFinanceEventSchema.safeParse(payload);
        if (!parsed.success) return Response.json({ ok: false, error: "Evento fora do contrato permitido." }, { status: 400 });

        const event = parsed.data;
        const transaction = event.kind === "movimentacao" ? event.transaction : undefined;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.rpc("cash_flow_ingest_gcdr_event", {
          _event_id: event.eventId,
          _kind: event.kind,
          _occurred_at: event.occurredAt,
          _bank_code: event.bank.code,
          _agency: event.bank.agency,
          _account_number: event.bank.accountNumber,
          _external_id: transaction?.id ?? "",
          _posted_at: transaction?.postedAt ?? "1970-01-01",
          _description: transaction?.description ?? "",
          _amount: transaction?.amount ?? 0,
          _payload: payload as Json,
        });
        if (error) {
          console.error("Falha ao processar evento financeiro do GCDR:", error.message);
          return Response.json({ ok: false, error: "Não foi possível processar o evento." }, { status: 500 });
        }

        const result = ingestionResultSchema.safeParse(data);
        if (!result.success) {
          console.error("Resposta inesperada ao processar evento financeiro do GCDR.");
          return Response.json({ ok: false, error: "Resposta de processamento inválida." }, { status: 500 });
        }
        return Response.json({
          ok: result.data.status !== "unmatched",
          duplicate: result.data.duplicate,
          status: result.data.status,
          eventId: result.data.eventId,
        }, { status: result.data.status === "unmatched" ? 202 : 200 });
      },
    },
  },
});
