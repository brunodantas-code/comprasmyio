# Preparar o Finance para saldo e extrato em tempo real

## Entrega no ERP

- Criar o endereço público `/api/public/hooks/gcdr-finance` para receber somente eventos normalizados pelo GCDR, com assinatura HMAC, data/hora limitada e validação do conteúdo.
- Registrar cada evento para auditoria e reprocessamento, com acesso de leitura restrito aos usuários autorizados do Finance.
- Gravar movimentações de forma transacional e idempotente, usando o identificador externo; reenvios não podem duplicar lançamentos.
- Preservar Plano de Contas, Centro de Custo, Projeto, Cliente, referências e conciliação já existentes. O De-Para continua preenchendo somente contas vazias.
- Relacionar a movimentação à conta bancária pela agência e conta informadas; eventos sem correspondência ficam registrados para correção, sem criar contas automaticamente.
- Atualizar Caixa e Conciliação por aviso privado em tempo real, com nova consulta após reconexões e sem expor dados bancários no aviso.
- Adicionar testes para assinatura, validação, duplicidade, preservação das classificações e associação da conta.

## Contrato proposto ao GCDR

O ERP aceitará eventos com identificador único, tipo, conta BS2, data da ocorrência e, quando houver, movimentação com protocolo, data, descrição e valor. O webhook não executará pagamentos.

## Configuração e limite externo

- Reutilizar `GCDR_FINANCE_KEY` com os novos escopos; nenhuma segunda chave será criada.
- Depois de publicar o endereço, solicitar um segredo compartilhado para o GCDR assinar as chamadas.
- A sincronização real começa quando o GCDR disponibilizar os endpoints de saldo/extrato e encaminhar os eventos. Até lá, o ERP poderá validar autenticação e recebimento com eventos de teste, sem afirmar que o banco já está sincronizado.
