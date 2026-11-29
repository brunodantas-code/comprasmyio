import { describe, expect, it } from 'vitest';
import { groupLegalMinutes, parseLegalContent } from './legal';

describe('Blocos de atas internas e clientes', () => {
  it('separa cada ata pelo tipo registrado, mantendo a ordem de cada lista', () => {
    const rows = [
      { id: 'cliente-2', meeting_type: 'client', content: {} },
      { id: 'interna', meeting_type: 'internal', content: {} },
      { id: 'cliente-1', meeting_type: 'client', content: {} },
    ];
    const [internal, client] = groupLegalMinutes(rows);
    expect(internal?.rows.map(row => row.id)).toEqual(['interna']);
    expect(client?.rows.map(row => row.id)).toEqual(['cliente-2', 'cliente-1']);
  });
  it('mantém atas antigas visíveis sem alterar seu conteúdo ou assinaturas', () => {
    const content = { participants: [{ signature: 'original', signedAt: '2026-11-26' }] };
    const rows = [{ id: 'antiga', meeting_type: null, content }];
    const [internal, client] = groupLegalMinutes(rows);
    expect(internal?.rows).toEqual(rows);
    expect(client?.rows).toEqual([]);
    expect(content).toEqual({ participants: [{ signature: 'original', signedAt: '2026-11-26' }] });
    expect(parseLegalContent(content).participants[0]?.signature).toBe('original');
  });
  it('preserva o tipo Cliente ao reler o conteúdo salvo', () => {
    const rows = JSON.parse(JSON.stringify([{ meeting_type: 'client', id: 'cliente' }]));
    expect(groupLegalMinutes(rows)[1]?.rows).toEqual([{ meeting_type: 'client', id: 'cliente' }]);
  });
});