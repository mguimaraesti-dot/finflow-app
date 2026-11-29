import { describe, expect, it } from 'vitest';
import { detectCommand, parseEntryMessage, type ParseContext } from './whatsapp.js';

const ctx: ParseContext = {
  today: '2026-11-28',
  categories: [
    { id: 'c-alim', name: 'Alimentação', kind: 'expense' },
    { id: 'c-super', name: 'Supermercado', kind: 'expense' },
    { id: 'c-casa', name: 'Casa', kind: 'expense' },
    { id: 'c-transp', name: 'Transporte', kind: 'expense' },
    { id: 'c-saude', name: 'Saúde', kind: 'expense' },
    { id: 'c-pets', name: 'Pets', kind: 'expense' },
    { id: 'c-assin', name: 'Assinaturas', kind: 'expense' },
    { id: 'c-outros', name: 'Outros', kind: 'expense' },
    { id: 'r-sal', name: 'Salário', kind: 'income' },
    { id: 'r-extra', name: 'Renda extra', kind: 'income' },
    { id: 'r-outros', name: 'Outros', kind: 'income' },
  ],
  accounts: [
    { id: 'a-nu', name: 'Nubank Conta' },
    { id: 'a-itau', name: 'Itaú' },
    { id: 'a-nu2', name: 'Nubank' },
  ],
};

const parse = (t: string) => {
  const r = parseEntryMessage(t, ctx);
  if (!r.ok) throw new Error(r.reason);
  return r.data;
};

describe('parseEntryMessage', () => {
  it('Combustível 100 vira despesa de Transporte, paga hoje', () => {
    expect(parse('Combustível 100')).toEqual({
      kind: 'expense',
      amount: 10000,
      description: 'Combustível',
      date: '2026-11-28',
      paid: true,
      categoryId: 'c-transp',
      categoryName: 'Transporte',
      accountId: null,
    });
  });

  it('aceita centavos com vírgula ou ponto, milhar e R$', () => {
    expect(parse('Mercado 85,90').amount).toBe(8590);
    expect(parse('Mercado 85.90').amount).toBe(8590);
    expect(parse('Aluguel R$ 1.850,00').amount).toBe(185000);
    expect(parse('R$50 padaria').amount).toBe(5000);
    expect(parse('Aluguel 1.850').amount).toBe(185000);
  });

  it('categoria por palavra-chave e por nome da categoria do espaço', () => {
    expect(parse('Mercado 85,90').categoryId).toBe('c-super');
    expect(parse('ifood 42').categoryId).toBe('c-alim');
    expect(parse('Conta de luz 159').categoryId).toBe('c-casa');
    expect(parse('Netflix 55,90').categoryId).toBe('c-assin');
    expect(parse('Ração pets 120').categoryId).toBe('c-pets');
    expect(parse('Presente qualquer coisa 30').categoryId).toBe('c-outros');
    expect(parse('Coisa estranha 30').categoryId).toBe('c-outros');
  });

  it('receita por palavra-chave, marcador ou sinal', () => {
    expect(parse('Salário 5000')).toMatchObject({ kind: 'income', categoryId: 'r-sal', description: 'Salário' });
    expect(parse('Recebi 300 do freela')).toMatchObject({ kind: 'income', categoryId: 'r-extra', amount: 30000 });
    expect(parse('Reembolso 80 receita')).toMatchObject({ kind: 'income', categoryId: 'r-outros', description: 'Reembolso' });
    expect(parse('Reembolso +80')).toMatchObject({ kind: 'income' });
    expect(parse('Combustível -100')).toMatchObject({ kind: 'expense', amount: 10000 });
  });

  it('datas relativas e explícitas; futura nasce pendente', () => {
    expect(parse('Mercado 50 ontem')).toMatchObject({ date: '2026-11-27', paid: true, description: 'Mercado' });
    expect(parse('Farmácia 30 anteontem').date).toBe('2026-11-26');
    expect(parse('Dentista 200 05/12')).toMatchObject({ date: '2026-12-05', paid: false, amount: 20000 });
    expect(parse('Dentista 200 03/11/2026').date).toBe('2026-11-03');
    expect(parseEntryMessage('Dentista 200 31/02', ctx)).toEqual({ ok: false, reason: 'date_invalid' });
  });

  it('situação explícita', () => {
    expect(parse('Internet 120 pendente')).toMatchObject({ paid: false, description: 'Internet' });
    expect(parse('Internet 120 a pagar').paid).toBe(false);
  });

  it('conta pelo nome, preferindo o nome mais longo', () => {
    expect(parse('Mercado 85 nubank')).toMatchObject({ accountId: 'a-nu2', description: 'Mercado' });
    expect(parse('Mercado 85 no nubank conta')).toMatchObject({ accountId: 'a-nu', description: 'Mercado' });
    expect(parse('Uber 23 itau').accountId).toBe('a-itau');
  });

  it('limpa a descrição', () => {
    expect(parse('gastei 50 reais na farmácia').description).toBe('Farmácia');
    expect(parse('paguei 120 de internet').description).toBe('Internet');
    expect(parse('Despesa 40 lanche').description).toBe('Lanche');
    expect(parse('100').description).toBe('Outros');
  });

  it('sem valor ou valor zero', () => {
    expect(parseEntryMessage('Combustível', ctx)).toEqual({ ok: false, reason: 'amount_missing' });
    expect(parseEntryMessage('Combustível 0', ctx)).toEqual({ ok: false, reason: 'amount_invalid' });
  });
});

describe('detectCommand', () => {
  it('reconhece comandos', () => {
    expect(detectCommand('vincular 123456')).toEqual({ type: 'link', code: '123456' });
    expect(detectCommand('Vincular: 123456')).toEqual({ type: 'link', code: '123456' });
    expect(detectCommand('Desfazer')).toEqual({ type: 'undo' });
    expect(detectCommand('ajuda')).toEqual({ type: 'help' });
    expect(detectCommand('Saldo')).toEqual({ type: 'balance', space: null });
    expect(detectCommand('saldo do casal')).toEqual({ type: 'balance', space: 'casal' });
    expect(detectCommand('Usar casal')).toEqual({ type: 'useSpace', space: 'casal' });
    expect(detectCommand('usar o espaço Pessoal')).toEqual({ type: 'useSpace', space: 'pessoal' });
    expect(detectCommand('Combustível 100')).toEqual({ type: 'entry' });
  });
});

describe('spokenNumbersToDigits', () => {
  it('converte valores por extenso', async () => {
    const { spokenNumbersToDigits: s } = await import('./whatsapp.js');
    expect(s('gastei cinquenta reais no mercado')).toBe('gastei 50 reais no mercado');
    expect(s('mercado cento e vinte e cinco reais')).toBe('mercado 125 reais');
    expect(s('aluguel mil e oitocentos')).toBe('aluguel 1800');
    expect(s('salário cinco mil reais')).toBe('salário 5000 reais');
    expect(s('padaria doze reais e cinquenta centavos')).toBe('padaria 12,50 reais');
    expect(s('um lanche de 30 reais')).toBe('um lanche de 30 reais');
    expect(s('uma pizza de quarenta e cinco')).toBe('uma pizza de 45');
    expect(s('um real de bala')).toBe('1 real de bala');
    expect(s('Combustível 100.')).toBe('Combustível 100.');
    expect(s('uber vinte.')).toBe('uber 20.');
  });

  it('fluxo completo: transcrição → lançamento', async () => {
    const { spokenNumbersToDigits: s } = await import('./whatsapp.js');
    expect(parse(s('Gastei cinquenta reais no mercado ontem.'))).toMatchObject({ amount: 5000, categoryId: 'c-super', date: '2026-11-27', description: 'Mercado' });
    expect(parse(s('Paguei a conta de luz, cento e cinquenta e nove reais e noventa centavos.'))).toMatchObject({ amount: 15990, categoryId: 'c-casa' });
  });
});

describe('detectSpace', () => {
  it('acha o espaço pelo nome ou apelido e tira da mensagem', async () => {
    const { detectSpace: d } = await import('./whatsapp.js');
    const spaces = [
      { id: 'p', name: 'Pessoal', type: 'personal' as const },
      { id: 'c', name: 'Marcelo e Paula', type: 'shared' as const },
    ];
    expect(d('Mercado 85 casal', spaces)).toEqual({ space: spaces[1], text: 'Mercado 85' });
    expect(d('Mercado 85 no casal', spaces)).toEqual({ space: spaces[1], text: 'Mercado 85' });
    expect(d('Pessoal: uber 23', spaces)).toEqual({ space: spaces[0], text: ': uber 23' });
    expect(d('Farmácia 30 marcelo e paula', spaces)).toEqual({ space: spaces[1], text: 'Farmácia 30' });
    expect(d('Mercado 85', spaces)).toEqual({ space: null, text: 'Mercado 85' });
    expect(d('Mercado 85 casal', [spaces[0]!])).toEqual({ space: null, text: 'Mercado 85 casal' });
  });
});
