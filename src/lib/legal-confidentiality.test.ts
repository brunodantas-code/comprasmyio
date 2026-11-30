import { describe, expect, it } from 'vitest';
import { legalMinutesConfidentiality, legalNewSubject } from './legal';

describe('Confidencialidade da ata inteira', () => {
  it('permite confidencialidade somente em atas internas', () => {
    expect(legalMinutesConfidentiality('internal', true)).toBe(true);
    expect(legalMinutesConfidentiality('client', true)).toBe(false);
    expect(legalMinutesConfidentiality('internal', false)).toBe(false);
  });
  it('novos assuntos herdam a confidencialidade durante a criação e edição', () => {
    expect(legalNewSubject('novo-na-criacao', true).confidential).toBe(true);
    expect(legalNewSubject('novo-na-edicao', true).confidential).toBe(true);
    expect(legalNewSubject('assunto-publico', false).confidential).toBeUndefined();
  });
});