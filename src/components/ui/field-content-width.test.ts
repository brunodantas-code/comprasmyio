import { describe, expect, it } from 'vitest';
import { contentFieldWidth, monthFieldTexts } from './field-content-width';

describe('largura pelo conteúdo', () => {
  it('usa a opção mais longa e reserva os controles, não a largura da página', () => {
    expect(contentFieldWidth(['Ana', 'Alexandre Ribeiro'], text => text.length * 8, 48)).toBe(184);
  });
  it('usa a maior linha do texto e não soma todas as linhas', () => {
    expect(contentFieldWidth(['Nome\nNome mais longo'], text => text.length * 7, 24)).toBe(129);
  });
});

describe('campo de mês', () => {
  const measure = (text: string) => text.length * 8;
  const iso = '2026-11';

  it('reserva a largura do nome do mês em inglês, não só do valor ISO', () => {
    const samples = monthFieldTexts('en-US');
    expect(samples).toContain('November 2026');
    expect(samples.every(text => text.includes('2026'))).toBe(true);
    expect(contentFieldWidth([iso, ...samples], measure, 0)).toBeGreaterThan(contentFieldWidth([iso], measure, 0));
  });

  it('reserva a largura do nome do mês em português', () => {
    const samples = monthFieldTexts('pt-BR');
    expect(samples).toContain('novembro de 2026');
    expect(contentFieldWidth([iso, ...samples], measure, 0)).toBeGreaterThan(contentFieldWidth([iso], measure, 0));
  });
});