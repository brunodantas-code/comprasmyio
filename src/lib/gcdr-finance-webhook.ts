import { z } from "zod";

const bankAccountSchema = z.object({
  agency: z.string().trim().min(1).max(20),
  accountNumber: z.string().trim().min(1).max(40),
});

const transactionSchema = z.object({
  id: z.string().trim().min(1).max(200),
  postedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "postedAt deve usar AAAA-MM-DD"),
  description: z.string().trim().min(1).max(1000),
  amount: z.number().finite().refine((value) => value !== 0 && Math.abs(value) <= 1_000_000_000_000),
});

export const gcdrFinanceEventSchema = z.object({
  eventId: z.string().trim().min(1).max(200),
  kind: z.enum(["movimentacao", "ping"]),
  occurredAt: z.string().datetime({ offset: true }),
  bank: z.object({
    code: z.literal("BS2"),
    ...bankAccountSchema.shape,
  }),
  transaction: transactionSchema.optional(),
}).strict().superRefine((event, context) => {
  if (event.kind === "movimentacao" && !event.transaction) {
    context.addIssue({ code: "custom", path: ["transaction"], message: "Movimentação obrigatória." });
  }
  if (event.kind === "ping" && event.transaction) {
    context.addIssue({ code: "custom", path: ["transaction"], message: "Ping não pode conter movimentação." });
  }
});

export type GcdrFinanceEvent = z.infer<typeof gcdrFinanceEventSchema>;

const encoder = new TextEncoder();

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function signatureBytes(signature: string) {
  const hex = signature.startsWith("sha256=") ? signature.slice(7) : "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], (byte) => Number.parseInt(byte, 16));
}

export async function signGcdrFinancePayload(secret: string, timestamp: string, body: string) {
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`));
  return `sha256=${Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function verifyGcdrFinanceSignature(input: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  body: string;
  now?: number;
  toleranceSeconds?: number;
}) {
  const { secret, timestamp, signature, body, now = Date.now(), toleranceSeconds = 300 } = input;
  if (!timestamp || !/^\d{10}$/.test(timestamp) || !signature) return false;
  const timestampMs = Number(timestamp) * 1000;
  if (Math.abs(now - timestampMs) > toleranceSeconds * 1000) return false;
  const bytes = signatureBytes(signature);
  if (!bytes) return false;
  const key = await hmacKey(secret);
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(`${timestamp}.${body}`));
}
