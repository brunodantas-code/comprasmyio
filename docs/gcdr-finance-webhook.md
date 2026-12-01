# Webhook Financeiro GCDR → ERP myio

## Endereço de produção

`POST https://erpmyio.lovable.app/api/public/hooks/gcdr-finance`

O ERP reutiliza `GCDR_FINANCE_KEY` para as chamadas ERP → GCDR. Para a direção GCDR → ERP, é usado um segredo compartilhado separado, `GCDR_FINANCE_WEBHOOK_SECRET`, que nunca deve aparecer no navegador, no corpo do evento ou nos logs.

## Autenticação

Cabeçalhos obrigatórios:

- `Content-Type: application/json`
- `X-GCDR-Timestamp`: data/hora Unix em segundos, com tolerância de cinco minutos.
- `X-GCDR-Signature`: `sha256=` seguido do HMAC-SHA256 hexadecimal de `<timestamp>.<corpo JSON exato>` usando `GCDR_FINANCE_WEBHOOK_SECRET`.

O GCDR deve assinar os bytes exatos enviados, sem serializar o JSON novamente depois da assinatura.

## Evento de teste

```json
{
  "eventId": "01KEXAMPLEPING0000000000000",
  "kind": "ping",
  "occurredAt": "2026-12-01T01:00:00Z",
  "bank": {
    "code": "BS2",
    "agency": "0001",
    "accountNumber": "285811-8"
  }
}
```

## Evento de movimentação

```json
{
  "eventId": "01KEXAMPLEMOV00000000000000",
  "kind": "movimentacao",
  "occurredAt": "2026-12-01T01:00:00Z",
  "bank": {
    "code": "BS2",
    "agency": "0001",
    "accountNumber": "285811-8"
  },
  "transaction": {
    "id": "protocolo-unico-do-bs2",
    "postedAt": "2026-12-01",
    "description": "PIX recebido - exemplo",
    "amount": 150.25
  }
}
```

Créditos usam valor positivo e débitos, negativo. `eventId` identifica a notificação; `transaction.id` identifica a movimentação no BS2. Ambos precisam permanecer estáveis nas tentativas de reenvio.

## Respostas

- `200`: evento processado ou já recebido anteriormente.
- `202`: evento íntegro, mas agência/conta não corresponde a uma única conta ativa no ERP; o evento fica registrado para correção.
- `400`: JSON ou contrato inválido.
- `401`: assinatura ausente, inválida ou expirada.
- `413`: corpo acima de 256 KB.
- `503`: segredo ainda não configurado no ERP.

O GCDR deve reenviar respostas `5xx` e falhas de rede com o mesmo `eventId`. Reenvios não duplicam movimentações.

## Proteções do ERP

- A função de gravação é exclusiva do servidor e não está disponível para usuários autenticados chamarem diretamente.
- Classificações, alocações e conciliações existentes não são sobrescritas.
- Contas bancárias não são criadas automaticamente.
- Eventos e conteúdo recebido são visíveis somente a usuários autorizados do Finance.
- Caixa e Conciliação consultam novamente os dados a cada 15 segundos enquanto abertos e ao recuperar o foco.
- Nenhum pagamento, agendamento ou liberação é executado por este webhook.
