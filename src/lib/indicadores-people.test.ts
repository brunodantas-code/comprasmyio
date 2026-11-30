import { describe, expect, it } from 'vitest';
import { joinPeople } from './indicadores-people';
describe('joinPeople', () => {
  it('JP é João Paulo Couto', () => { expect(joinPeople('Alexandre e JP')).toBe('Alexandre Ribeiro e João Paulo Couto'); expect(joinPeople('JP, Alexandre')).toBe('João Paulo Couto e Alexandre Ribeiro'); });
  it('consolida João Couto', () => { expect(joinPeople('JOAO COUTO')).toBe('João Paulo Couto'); expect(joinPeople(['João Couto','João Paulo Couto'])).toBe('João Paulo Couto'); });
  it('Bruno Dantas Costa é Bruno Dantas', () => expect(joinPeople('BRUNO DANTAS  COSTA')).toBe('Bruno Dantas'));
  it('lista de várias pessoas', () => expect(joinPeople(['Leonardo Roedel','Alexandre Ribeiro'])).toBe('Leonardo Roedel e Alexandre Ribeiro'));
});
