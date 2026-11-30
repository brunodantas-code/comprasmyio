import { describe, expect, it } from 'vitest';
import { compareIndicadoresOwnerGroups, joinPeople } from './indicadores-people';
describe('joinPeople', () => {
  it('JP é João Paulo Couto', () => { expect(joinPeople('Alexandre e JP')).toBe('Alexandre Ribeiro e João Paulo Couto'); expect(joinPeople('JP, Alexandre')).toBe('João Paulo Couto e Alexandre Ribeiro'); });
  it('consolida João Couto', () => { expect(joinPeople('JOAO COUTO')).toBe('João Paulo Couto'); expect(joinPeople(['João Couto','João Paulo Couto'])).toBe('João Paulo Couto'); });
  it('Bruno Dantas Costa é Bruno Dantas', () => expect(joinPeople('BRUNO DANTAS  COSTA')).toBe('Bruno Dantas'));
  it('lista de várias pessoas', () => expect(joinPeople(['Leonardo Roedel','Alexandre Ribeiro'])).toBe('Leonardo Roedel e Alexandre Ribeiro'));
});

describe('nomes inexistentes corrigidos (lote 2)', () => {
  it.each([
    ['Rodrigo Dantas', 'Rodrigo Lago'], ['Rodrigo Gadioli', 'Leandro Gadioli'], ['Alexandre Couto', 'Alexandre Ribeiro'],
    ['André Lago', 'Rodrigo Lago'], ['Bruno Lago', 'Rodrigo Lago'], ['Rodrigo Couto', 'João Paulo Couto'],
    ['João Gadioli', 'João Paulo Couto'], ['Alexandre Roedel', 'Leonardo Roedel'], ['Leonardo Couto', 'João Paulo Couto'],
  ])('%s → %s', (a, b) => expect(joinPeople(a)).toBe(b));
});

describe('ordenação dos grupos de OKRs', () => {
  it('ordena alfabeticamente pelo primeiro responsável, com os individuais antes dos compartilhados', () => {
    const groups = ['Rodrigo Lago', 'João Paulo Couto e Alexandre Ribeiro', 'Bruno Dantas e Rodrigo Lago', 'Alexandre Ribeiro e João Paulo Couto', 'João Paulo Couto', 'Alexandre Ribeiro', 'Bruno Dantas'];
    expect(groups.sort(compareIndicadoresOwnerGroups)).toEqual([
      'Alexandre Ribeiro', 'Alexandre Ribeiro e João Paulo Couto',
      'Bruno Dantas', 'Bruno Dantas e Rodrigo Lago',
      'João Paulo Couto', 'João Paulo Couto e Alexandre Ribeiro', 'Rodrigo Lago',
    ]);
  });
  it('ordena os demais responsáveis sem inverter a primeira pessoa', () => {
    const groups = ['João Paulo Couto e Rodrigo Lago', 'João Paulo Couto e Alexandre Ribeiro', 'Alexandre Ribeiro e João Paulo Couto'];
    expect(groups.sort(compareIndicadoresOwnerGroups)).toEqual([
      'Alexandre Ribeiro e João Paulo Couto', 'João Paulo Couto e Alexandre Ribeiro', 'João Paulo Couto e Rodrigo Lago',
    ]);
  });
});
