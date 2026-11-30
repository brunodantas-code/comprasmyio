import { describe, expect, it } from 'vitest';
import { reimbursementOrderNotes } from './reimbursement-notes';

describe('observações por approval de João', () => {
  const withReceipts = [
    { merchant: 'POSTO DE GASOLINA JOCKEY RIO LTDA', observation: 'Reunião Luiza Alex' },
    { merchant: 'Localiza', observation: 'Reunião com Luiza e Alexa' },
    { merchant: 'POSTO SOL DA DUTRA LTDA', observation: 'Luiza e Alex' },
    { merchant: 'RESTAURANTE PIEMONTE DE PORTO REAL LTDA', observation: 'Reunião Luiza Alex' },
    { merchant: 'CENTRO DE SERVICOS FRANGO ASSADO - NORTE LTDA', observation: 'Reunião Luiza e Alexandre' },
    { merchant: 'ASSB COMERCIO VAREJISTA DE DOCES LTDA', observation: 'Reunião Luiza e Alexandre' },
  ];
  const withoutReceipts = [
    { merchant: 'Auto Posto Flor da Luz', observation: 'Reunião Amit ITURAN' },
    { merchant: 'Localiza', observation: 'Reunião Amit ITURAN' },
    { merchant: 'UBER', observation: 'Reunião Amit ITURAN' },
  ];
  it('202611250002 recebe somente as seis observações com comprovante', () => {
    expect(reimbursementOrderNotes(withReceipts)).toBe('POSTO DE GASOLINA JOCKEY RIO LTDA: Reunião Luiza Alex\nLocaliza: Reunião com Luiza e Alexa\nPOSTO SOL DA DUTRA LTDA: Luiza e Alex\nRESTAURANTE PIEMONTE DE PORTO REAL LTDA: Reunião Luiza Alex\nCENTRO DE SERVICOS FRANGO ASSADO - NORTE LTDA: Reunião Luiza e Alexandre\nASSB COMERCIO VAREJISTA DE DOCES LTDA: Reunião Luiza e Alexandre');
  });
  it('202611250003 recebe somente as três observações sem comprovante', () => {
    expect(reimbursementOrderNotes(withoutReceipts)).toBe('Auto Posto Flor da Luz: Reunião Amit ITURAN\nLocaliza: Reunião Amit ITURAN\nUBER: Reunião Amit ITURAN');
  });
  it('preserva observação geral adicional sem importar despesas do outro grupo', () => {
    expect(reimbursementOrderNotes(withoutReceipts, '  Observação adicional  ')).toBe('Auto Posto Flor da Luz: Reunião Amit ITURAN\nLocaliza: Reunião Amit ITURAN\nUBER: Reunião Amit ITURAN\n\nObservação adicional');
  });
});