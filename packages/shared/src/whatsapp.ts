/**
 * Interpretação das mensagens do WhatsApp ("Combustível 100", "Salário 5000 receita",
 * "Mercado 85,90 ontem nubank"). Função pura: recebe "hoje" já no fuso do espaço e as
 * categorias e contas do espaço; não faz I/O.
 */
import { addDays, isValidIsoDate, type IsoDate } from './dates.js';
import { parseBRL } from './money.js';

export type MessageKind = 'expense' | 'income';

export interface ParseContext {
  today: IsoDate;
  categories: { id: string; name: string; kind: MessageKind }[];
  accounts: { id: string; name: string }[];
}

export interface ParsedMessage {
  kind: MessageKind;
  amount: number; // centavos, positivo
  description: string;
  date: IsoDate;
  paid: boolean;
  categoryId: string | null;
  categoryName: string | null;
  accountId: string | null;
}

export type ParseMessageResult = { ok: true; data: ParsedMessage } | { ok: false; reason: 'amount_missing' | 'amount_invalid' | 'date_invalid' };

export type WhatsappCommand =
  | { type: 'link'; code: string }
  | { type: 'undo' }
  | { type: 'help' }
  | { type: 'balance'; space: string | null }
  | { type: 'useSpace'; space: string }
  | { type: 'entry' };

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim();
}

export function detectCommand(text: string): WhatsappCommand {
  const t = normalizeText(text).replace(/[!.?]+$/, '');
  const link = /^(?:vincular|conectar|codigo)\s*:?\s*(\d{6})$/.exec(t);
  if (link) return { type: 'link', code: link[1]! };
  if (/^(desfazer|cancelar|apagar)$/.test(t)) return { type: 'undo' };
  if (/^(ajuda|help|oi|ola|menu|\?)$/.test(t)) return { type: 'help' };
  const balance = /^saldos?(?:\s+(?:do|da|no|na)?\s*(.+))?$/.exec(t);
  if (balance) return { type: 'balance', space: balance[1]?.trim() || null };
  const use = /^(?:usar|padrao|lancar no|lancar na|mudar para)\s+(?:(?:o|a|espaco)\s+)*(.+)$/.exec(t);
  if (use) return { type: 'useSpace', space: use[1]!.trim() };
  return { type: 'entry' };
}

// Palavra-chave → nome da categoria padrão do FinFlow. Vale quando o espaço não tem
// categoria com o mesmo nome do que foi escrito; renomeadas caem em "Outros".
const KEYWORDS: { kind: MessageKind; category: string; words: string[] }[] = [
  { kind: 'expense', category: 'Supermercado', words: ['mercado', 'supermercado', 'feira', 'hortifruti', 'acougue', 'atacadao', 'assai', 'carrefour'] },
  { kind: 'expense', category: 'Alimentação', words: ['ifood', 'padaria', 'restaurante', 'lanche', 'comida', 'almoco', 'jantar', 'cafe', 'pizza', 'hamburguer', 'delivery', 'sorvete'] },
  { kind: 'expense', category: 'Transporte', words: ['uber', 'gasolina', 'combustivel', 'etanol', 'diesel', 'posto', 'onibus', 'metro', 'estacionamento', 'pedagio', 'taxi', '99', 'oficina', 'ipva', 'transporte'] },
  { kind: 'expense', category: 'Casa', words: ['aluguel', 'luz', 'energia', 'agua', 'condominio', 'internet', 'gas', 'iptu', 'faxina', 'diarista', 'casa'] },
  { kind: 'expense', category: 'Saúde', words: ['farmacia', 'drogaria', 'remedio', 'medico', 'dentista', 'consulta', 'exame', 'hospital', 'academia', 'plano de saude', 'saude'] },
  { kind: 'expense', category: 'Educação', words: ['escola', 'faculdade', 'curso', 'livro', 'mensalidade', 'material escolar', 'educacao'] },
  { kind: 'expense', category: 'Lazer', words: ['cinema', 'bar', 'viagem', 'show', 'passeio', 'balada', 'ingresso', 'hotel', 'lazer'] },
  { kind: 'expense', category: 'Assinaturas', words: ['netflix', 'spotify', 'assinatura', 'disney', 'hbo', 'prime', 'youtube', 'globoplay', 'icloud', 'chatgpt'] },
  { kind: 'expense', category: 'Compras', words: ['roupa', 'loja', 'shopping', 'presente', 'mercadolivre', 'mercado livre', 'amazon', 'shopee', 'compras'] },
  { kind: 'income', category: 'Salário', words: ['salario', 'pagamento do mes', 'holerite', 'adiantamento', 'decimo terceiro', '13o', 'ferias'] },
  { kind: 'income', category: 'Renda extra', words: ['freela', 'freelance', 'bico', 'venda', 'vendi', 'renda extra', 'extra'] },
  { kind: 'income', category: 'Rendimentos', words: ['rendimento', 'rendimentos', 'juros', 'dividendos', 'cdb', 'poupanca'] },
];

const INCOME_MARKERS = ['receita', 'recebi', 'recebido', 'ganhei', 'entrada', 'entrou'];
const EXPENSE_MARKERS = ['despesa', 'gastei', 'paguei', 'comprei', 'gasto'];
const PENDING_MARKERS = ['pendente', 'a pagar', 'a receber', 'nao pago', 'agendado'];
const PAID_MARKERS = ['pago', 'paga', 'recebido'];
const CURRENCY_WORDS = ['reais', 'real', 'conto', 'pila', 'brl'];
const BORDER_STOPWORDS = new Set(['no', 'na', 'nos', 'nas', 'de', 'do', 'da', 'em', 'com', 'pra', 'para', 'o', 'a', 'um', 'uma', 'e', 'pelo', 'pela', 'por']);

// Valor: "1.234,56", "85,90", "85.90", "100" com "R$" opcional e sinal opcional.
const AMOUNT_RE = /(^|[\s(])([+\-−]?)\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+[.,]\d{1,2}(?!\d)|\d+)(?![\d/])/i;
const EXPLICIT_DATE_RE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/;
const RELATIVE_DATE_RE = /\b(anteontem|ontem|hoje|amanha)\b/;

/** Procura uma frase (uma ou mais palavras) por palavra inteira, já normalizada. */
function findPhrase(norm: string, phrase: string): RegExpExecArray | null {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?![\\p{L}\\p{N}])`, 'u').exec(norm);
}

/** Remove o trecho [start, end) do texto original, mantendo índices alinhados com o normalizado. */
function cut(original: string, norm: string, m: RegExpExecArray | null): [string, string] {
  if (!m) return [original, norm];
  const start = m.index + m[1]!.length;
  const end = start + m[2]!.length;
  const blank = ' '.repeat(end - start);
  return [original.slice(0, start) + blank + original.slice(end), norm.slice(0, start) + blank + norm.slice(end)];
}

/**
 * Normaliza mantendo o mesmo comprimento do original (necessário para recortar trechos).
 * Remove acentos caractere a caractere.
 */
function alignedNormalize(value: string): string {
  return [...value].map((ch) => {
    const n = ch.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return n.length === ch.length ? n : ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch;
  }).join('');
}

function resolveDate(norm: string, today: IsoDate): { date: IsoDate | null; m: RegExpExecArray | null; invalid?: boolean } {
  const rel = RELATIVE_DATE_RE.exec(norm);
  if (rel) {
    const offset = { anteontem: -2, ontem: -1, hoje: 0, amanha: 1 }[rel[1] as 'hoje'];
    const m = Object.assign([rel[0], norm.slice(0, rel.index), rel[0]], { index: 0, input: norm, groups: undefined }) as unknown as RegExpExecArray;
    return { date: addDays(today, offset), m };
  }
  const ex = EXPLICIT_DATE_RE.exec(norm);
  if (ex) {
    const year = ex[3] ? (ex[3].length === 2 ? `20${ex[3]}` : ex[3]) : today.slice(0, 4);
    const date = `${year}-${ex[2]!.padStart(2, '0')}-${ex[1]!.padStart(2, '0')}`;
    const m = Object.assign([ex[0], norm.slice(0, ex.index), ex[0]], { index: 0, input: norm, groups: undefined }) as unknown as RegExpExecArray;
    if (!isValidIsoDate(date)) return { date: null, m, invalid: true };
    return { date, m };
  }
  return { date: null, m: null };
}

function cleanDescription(text: string): string {
  const tokens = text
    .replace(/r\$/gi, ' ')
    .split(/\s+/)
    .filter((tok) => {
      const core = normalizeText(tok).replace(/[^\p{L}\p{N}]/gu, '');
      return core.length > 0 && !CURRENCY_WORDS.includes(core);
    });
  const core = (t: string) => normalizeText(t).replace(/[^\p{L}\p{N}]/gu, '');
  while (tokens.length && BORDER_STOPWORDS.has(core(tokens[0]!))) tokens.shift();
  while (tokens.length && BORDER_STOPWORDS.has(core(tokens.at(-1)!))) tokens.pop();
  return tokens
    .join(' ')
    .replace(/^[\s.,;:!?/+\-–]+|[\s.,;:!?/+\-–]+$/gu, '')
    .trim();
}

export function parseEntryMessage(text: string, ctx: ParseContext): ParseMessageResult {
  let original = text.replace(/\s+/g, ' ').trim();
  let norm = alignedNormalize(original);

  // Data primeiro, para os dígitos de "05/08" não virarem valor.
  const d = resolveDate(norm, ctx.today);
  if (d.invalid) return { ok: false, reason: 'date_invalid' };
  [original, norm] = cut(original, norm, d.m);
  const date = d.date ?? ctx.today;

  const am = AMOUNT_RE.exec(norm);
  if (!am) return { ok: false, reason: 'amount_missing' };
  const amount = parseBRL(am[3]!);
  if (amount === null || amount <= 0) return { ok: false, reason: 'amount_invalid' };
  const sign = am[2] === '+' ? 'income' : am[2] ? 'expense' : null;
  {
    const start = am.index + am[1]!.length;
    const end = am.index + am[0].length;
    const blank = ' '.repeat(end - start);
    original = original.slice(0, start) + blank + original.slice(end);
    norm = norm.slice(0, start) + blank + norm.slice(end);
  }

  // Tipo: sinal, marcador explícito ou palavra-chave de receita.
  let kind: MessageKind | null = sign;
  for (const w of INCOME_MARKERS) {
    const m = findPhrase(norm, w);
    if (m) {
      kind ??= 'income';
      [original, norm] = cut(original, norm, m);
    }
  }
  for (const w of EXPENSE_MARKERS) {
    const m = findPhrase(norm, w);
    if (m) {
      kind ??= 'expense';
      [original, norm] = cut(original, norm, m);
    }
  }

  // Situação.
  let paidFlag: boolean | null = null;
  for (const w of PENDING_MARKERS) {
    const m = findPhrase(norm, w);
    if (m) {
      paidFlag = false;
      [original, norm] = cut(original, norm, m);
    }
  }
  if (paidFlag === null) {
    for (const w of PAID_MARKERS) {
      const m = findPhrase(norm, w);
      if (m) {
        paidFlag = true;
        [original, norm] = cut(original, norm, m);
      }
    }
  }

  // Conta pelo nome ("nubank", "itau"), da mais longa para a mais curta.
  let accountId: string | null = null;
  for (const a of [...ctx.accounts].sort((x, y) => y.name.length - x.name.length)) {
    const m = findPhrase(norm, normalizeText(a.name));
    if (m) {
      accountId = a.id;
      [original, norm] = cut(original, norm, m);
      break;
    }
  }

  // Categoria: nome de categoria do espaço escrito na mensagem; senão, palavra-chave.
  const byName = (name: string, k: MessageKind | null) =>
    ctx.categories.find((c) => normalizeText(c.name) === normalizeText(name) && (k === null || c.kind === k)) ?? null;
  let category: ParseContext['categories'][number] | null = null;
  for (const c of [...ctx.categories].sort((x, y) => y.name.length - x.name.length)) {
    if ((kind === null || c.kind === kind) && normalizeText(c.name) !== 'outros' && findPhrase(norm, normalizeText(c.name))) {
      category = c;
      break;
    }
  }
  if (!category) {
    outer: for (const group of KEYWORDS) {
      if (kind !== null && group.kind !== kind) continue;
      for (const w of group.words) {
        if (findPhrase(norm, w)) {
          category = byName(group.category, group.kind);
          kind ??= group.kind;
          if (category) break outer;
        }
      }
    }
  }
  kind ??= category?.kind ?? 'expense';
  category ??= byName('Outros', kind);

  const cleaned = cleanDescription(original);
  const description = cleaned ? (cleaned.charAt(0).toUpperCase() + cleaned.slice(1)).slice(0, 120) : category?.name ?? (kind === 'income' ? 'Receita' : 'Despesa');
  const paid = paidFlag ?? date <= ctx.today;

  return {
    ok: true,
    data: { kind, amount, description, date, paid, categoryId: category?.id ?? null, categoryName: category?.name ?? null, accountId },
  };
}

// ---------- Áudio transcrito: números falados por extenso ----------

const UNITS: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
  dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300,
  quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};
const MONEY_WORDS = new Set(['reais', 'real', 'conto', 'contos', 'pila', 'mil']);

/**
 * A transcrição às vezes escreve valores por extenso ("cinquenta reais e vinte centavos").
 * Converte para dígitos ("50,20 reais") antes de interpretar. "um"/"uma" sozinhos são artigo,
 * a menos que venham antes de "mil" ou de "reais".
 */
export function spokenNumbersToDigits(text: string): string {
  const tokens = text.split(/(\s+)/);
  const core = (t: string) => normalizeText(t).replace(/[^\p{L}]/gu, '');
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const word = core(tokens[i]!);
    if (!(word in UNITS) && word !== 'mil') {
      out.push(tokens[i]!);
      i++;
      continue;
    }
    let total = 0;
    let current = 0;
    let j = i;
    let last = i;
    let used = 0;
    let onlyArticle = true;
    while (j < tokens.length) {
      const w = core(tokens[j]!);
      if (/^\s+$/.test(tokens[j]!)) {
        j++;
        continue;
      }
      if (w in UNITS) {
        current += UNITS[w]!;
        if (w !== 'um' && w !== 'uma') onlyArticle = false;
      } else if (w === 'mil') {
        total += (current || 1) * 1000;
        current = 0;
        onlyArticle = false;
      } else if (w === 'e' && used > 0) {
        // "e" só continua o número se a próxima palavra também for número.
        let k = j + 1;
        while (k < tokens.length && /^\s+$/.test(tokens[k]!)) k++;
        const nx = k < tokens.length ? core(tokens[k]!) : '';
        if (!(nx in UNITS)) break;
      } else break;
      used++;
      last = j;
      j++;
    }
    let after = last + 1;
    while (after < tokens.length && /^\s+$/.test(tokens[after]!)) after++;
    const next = after < tokens.length ? core(tokens[after]!) : '';
    if (onlyArticle && !MONEY_WORDS.has(next)) {
      out.push(tokens[i]!);
      i++;
      continue;
    }
    // Mantém a pontuação colada ao fim da última palavra ("vinte." → "20.").
    const trailing = tokens[last]!.match(/[^\p{L}\p{N}]+$/u)?.[0] ?? '';
    out.push(String(total + current) + trailing);
    i = last + 1;
  }
  return out
    .join('')
    .replace(/(\d+)\s*(?:reais|real)\s+e\s+(\d{1,2})\s*centavos?/gi, (_, r: string, c: string) => `${r},${c.padStart(2, '0')} reais`)
    .replace(/(^|\s)(\d{1,2})\s*centavos?/gi, (_, sp: string, c: string) => `${sp}0,${c.padStart(2, '0')}`);
}

// ---------- Espaço (Pessoal / Casal) ----------

export interface SpaceRef {
  id: string;
  name: string;
  type: 'personal' | 'shared';
}

/** Acha o espaço pelo nome exato ou pelos apelidos "pessoal" / "casal" (quando só há um desse tipo). */
export function findSpace(word: string, spaces: SpaceRef[]): SpaceRef | null {
  const w = normalizeText(word);
  const byName = spaces.find((s) => normalizeText(s.name) === w);
  if (byName) return byName;
  const alias = (type: SpaceRef['type']) => {
    const list = spaces.filter((s) => s.type === type);
    return list.length === 1 ? list[0]! : null;
  };
  if (['pessoal', 'meu', 'minha', 'individual'].includes(w)) return alias('personal');
  if (['casal', 'compartilhado', 'nosso', 'nossa', 'familia'].includes(w)) return alias('shared');
  return null;
}

/**
 * Espaço citado na mensagem ("Mercado 85 casal", "no espaço Casal") e o texto sem essa palavra.
 * Nomes de espaço vêm antes dos apelidos; o mais longo primeiro.
 */
export function detectSpace(text: string, spaces: SpaceRef[]): { space: SpaceRef | null; text: string } {
  if (spaces.length < 2) return { space: null, text };
  let original = text;
  let norm = alignedNormalize(original);
  const candidates = [
    ...[...spaces].sort((a, b) => b.name.length - a.name.length).map((s) => normalizeText(s.name)),
    'pessoal', 'individual', 'casal', 'compartilhado', 'familia',
  ];
  for (const word of candidates) {
    const m = findPhrase(norm, word);
    if (!m) continue;
    const space = findSpace(word, spaces);
    if (!space) continue;
    // Leva junto "no espaço"/"do"/"no" logo antes, para não sobrar na descrição.
    [original, norm] = cut(original, norm, m);
    original = original.replace(/\s+(?:no|na|do|da|pro|pra|para o|para a)?\s*(?:espa[cç]o)?\s*$/i, (x) => (x.trim() ? ' ' : x));
    return { space, text: original.replace(/\s+/g, ' ').trim() };
  }
  return { space: null, text };
}
