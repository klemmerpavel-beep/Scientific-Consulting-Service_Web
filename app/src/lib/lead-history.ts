import { emailKey, phoneKey } from './cabinet/contacts.ts';
import type { LeadStatus } from '../generated/prisma/client.js';

/**
 * Повторы с одного контакта (решение Р-1089): правила без базы.
 *
 * Инвариант: в «Спам» по истории уходит только контакт, который сотрудник
 * уже видел, — прежняя заявка с него пришла как новая либо сам сотрудник
 * отметил её спамом. Заявка, которую в спам убрала машина, историей не
 * считается: иначе одна ошибка правила закрывала бы человеку вход навсегда.
 */

/** Сколько назад смотрим отметки сотрудников. */
export const HISTORY_DAYS = 180;
/** В каком окне считаются повторы. */
export const REPEAT_DAYS = 30;
/** Столько неразобранных заявок с контакта уже есть — следующая лишняя. */
export const REPEAT_LIMIT = 3;

/**
 * - `none` — контакт новый;
 * - `trusted` — с контактом работают или работали: повторы не считаются;
 * - `seen` — заявка с него уже была, и её никто не разобрал;
 * - `repeated` — таких заявок `REPEAT_LIMIT` и больше за `REPEAT_DAYS` дней;
 * - `blocked` — прежнюю заявку сотрудник отметил спамом.
 */
export type ContactHistory = 'none' | 'trusted' | 'seen' | 'repeated' | 'blocked';

export interface PriorLead {
  readonly status: LeadStatus;
  readonly createdAt: Date;
  /** Состояние, которое последним поставил сотрудник; `null` — не трогал. */
  readonly staffStatus: string | null;
}

const WORKED: ReadonlySet<LeadStatus> = new Set(['IN_PROGRESS', 'AWAITING_REPLY', 'CONSULTED', 'CONTRACTED']);

/** С контактом работали, либо сотрудник вернул заявку из спама в новые. */
const isWorked = (lead: PriorLead) =>
  WORKED.has(lead.status) || (lead.status === 'NEW' && lead.staffStatus !== null);

export function judgeHistory(prior: readonly PriorLead[], now: Date): ContactHistory {
  // Работа с контактом важнее отметки «Спам» на соседней заявке: у
  // настоящего клиента так отмечают случайный дубль.
  if (prior.some(isWorked)) return 'trusted';
  if (prior.some((lead) => lead.status === 'SPAM' && lead.staffStatus === 'SPAM')) return 'blocked';
  const from = now.getTime() - REPEAT_DAYS * 86_400_000;
  const seen = prior.filter((lead) => lead.status !== 'SPAM' && lead.createdAt.getTime() >= from).length;
  if (seen === 0) return 'none';
  return seen >= REPEAT_LIMIT ? 'repeated' : 'seen';
}

const GMAIL = ['gmail.com', 'googlemail.com'];
const YANDEX = ['yandex.ru', 'ya.ru', 'yandex.com', 'yandex.by', 'yandex.kz'];

/** Домены, на которых лежит тот же самый ящик. */
export function mailboxDomains(domain: string): readonly string[] {
  return [GMAIL, YANDEX].find((group) => group.includes(domain)) ?? [domain];
}

/**
 * Ящик, а не строка адреса: метка после «+» отбрасывается; у Gmail точки
 * не значат ничего, у Яндекса точка и дефис — один знак. `null` — не адрес.
 */
export function mailboxKey(contact: string): string | null {
  const email = emailKey(contact);
  if (email === null) return null;
  const at = email.lastIndexOf('@');
  const domain = mailboxDomains(email.slice(at + 1))[0]!;
  let local = email.slice(0, at).split('+')[0]!;
  if (domain === GMAIL[0]) local = local.replaceAll('.', '');
  if (domain === YANDEX[0]) local = local.replaceAll('-', '.');
  return local === '' ? null : `${local}@${domain}`;
}

/** Ключ сверки контакта; почта и телефон не пересекаются. */
export function contactKey(kind: string, contact: string): string | null {
  return kind === 'phone' ? phoneKey(contact) : mailboxKey(contact);
}
