import { describe, expect, it } from 'vitest';
import { matchesSurveyPointSearch } from './site-survey-questions';
import { legalParticipantOptions } from './legal-participant-options';
import { emptyReimbursementAccount, reimbursementAccountOptions, filterReimbursementAccounts } from './reimbursement-account';

describe('Busca tolerante com restrições específicas preservadas', () => {
  it('tolera nome do ponto sem misturar os estados de conclusão', () => {
    expect(matchesSurveyPointSearch({ label: '12 · Alexandre', completionStatus: 'pendente' }, 'alexndre não concluída')).toBe(true);
    expect(matchesSurveyPointSearch({ label: '12 · Alexandre', completionStatus: 'concluida' }, 'alexndre não concluída')).toBe(false);
  });
  it('encontra o participante cadastrado antes de permitir um externo', () => {
    expect(legalParticipantOptions([{ value: 'Alexandre', label: 'Alexandre' }], 'alexndre').map(option => option.value)).toEqual(['Alexandre', 'alexndre']);
  });
  it('busca tolerante usa apenas as contas autorizadas recebidas', () => {
    const options = reimbursementAccountOptions([{ id: 'authorized', name: 'Principal', details: { ...emptyReimbursementAccount, name: 'Principal', holder: 'Alexandre', pix_key: '123456' } }]);
    expect(filterReimbursementAccounts(options, 'alexndre').map(option => option.value)).toEqual(['authorized']);
    expect(filterReimbursementAccounts(options, 'outro titular')).toEqual([]);
  });
});