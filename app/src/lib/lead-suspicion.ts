import { looksAutomated, type Lead } from './lead-schema.ts';
import { REPEAT_DAYS, REPEAT_LIMIT, type ContactHistory } from './lead-history.ts';
import type { TicketState } from './lead-ticket.ts';

/**
 * Оценка заявки при приёме (решение Р-1085). Три исхода:
 * - `clean` — обычная заявка;
 * - `doubt` — один косвенный признак. Заявка новая, ответственный получает
 *   сигнал с пометкой; письмо «Заявка получена» не уходит: адрес, скорее
 *   всего, чужой или ненастоящий;
 * - `robot` — прямой признак или два косвенных. Заявка лежит в базе со
 *   статусом «Спам» и никого не тревожит.
 *
 * Один косвенный признак в спам не отправляет: редкая фамилия или страница,
 * открытая до выката, не должны стоить клиента.
 *
 * История контакта (решение Р-1089): отметка «Спам» от сотрудника и
 * череда неразобранных повторов — прямые признаки. Единичный повтор сам по
 * себе ничего не значит (человек дописал забытое), но вместе с косвенным
 * признаком — спам: первую заявку с контакта сотрудник уже получил.
 */
export type LeadVerdict = { level: 'clean' | 'doubt' | 'robot'; reason: string | null };

const TICKET_DOUBT: Partial<Record<TicketState, string>> = {
  missing: 'форма отправлена без метки сайта',
  forged: 'метка формы не выдана сайтом',
  expired: 'метка формы просрочена',
  reused: 'метка формы уже использована',
};

const HISTORY_DIRECT: Partial<Record<ContactHistory, string>> = {
  blocked: 'прежняя заявка с этого контакта отмечена спамом',
  repeated: `с этого контакта уже ${REPEAT_LIMIT} и более неразобранных заявок за ${REPEAT_DAYS} дней`,
};

export function assessLead(lead: Lead, ticket: TicketState, history: ContactHistory = 'none'): LeadVerdict {
  const direct = looksAutomated(lead)
    ?? (ticket === 'early' ? 'форма отправлена быстрее человека' : null)
    ?? HISTORY_DIRECT[history]
    ?? null;
  if (direct !== null) return { level: 'robot', reason: direct };

  const doubts = [
    TICKET_DOUBT[ticket],
    lead.contactKind === 'email' && looksRandomAddress(lead.contact)
      ? 'адрес почты похож на случайный набор букв'
      : undefined,
  ].filter((item) => item !== undefined);
  if (doubts.length === 0) return { level: 'clean', reason: null };
  if (history === 'seen') doubts.push('заявка с этого контакта уже есть');
  return { level: doubts.length > 1 ? 'robot' : 'doubt', reason: doubts.join('; ') };
}

/**
 * Пары букв, которых нет в русских фамилиях и именах в латинской записи
 * (три принятых способа) и в обычных английских словах: после буквы-ключа
 * не встречаются буквы значения. Таблица посчитана, а не придумана.
 */
const UNSEEN: Record<string, string> = {
  a: 'aoq', b: 'bcfhjkmnpqstvwxz', c: 'abcdfgjlmnpqrtuxyz', d: 'bcdfghklnpqtxy', e: 'hqu',
  f: 'bcdfghjkmnpqstvwxz', g: 'bcfgjklmpqsvwxz', h: 'fghpqrsx', i: 'q', j: 'bfhjkmpqrstvwxyz',
  k: 'bcdfgmpqxz', l: 'bhmpqrsx', m: 'cdfglmnpqrtvwz', n: 'hmpqrvwxz', o: 'eq',
  p: 'cdfgkmnqtuvwxz', q: 'abcdefghijklmnopqrstvwxyz', r: 'q', s: 'bdfgjqrxz', t: 'bfgpqx',
  u: 'acfijoquvw', v: 'bfhjkmnpqvwx', w: 'fmpqtvwx', x: 'bcdfghjknqrstuvwxz', y: 'fhipqrvwxz',
  z: 'cfgkqrstuwx',
};
const MIN_LETTERS = 10;
const MIN_UNSEEN = 3;

/**
 * Имя ящика — случайный набор букв, как у роботов ноября 2026 года. Судим
 * только о сплошной латинице от десяти букв: в коротком имени и в имени с
 * цифрами или точкой ошибиться слишком легко.
 */
export function looksRandomAddress(contact: string): boolean {
  const local = contact.slice(0, contact.lastIndexOf('@')).toLowerCase();
  if (local.length < MIN_LETTERS || !/^[a-z]+$/.test(local)) return false;
  let unseen = 0;
  for (let i = 1; i < local.length; i += 1) {
    if (UNSEEN[local[i - 1]!]!.includes(local[i]!)) unseen += 1;
  }
  return unseen >= MIN_UNSEEN;
}
