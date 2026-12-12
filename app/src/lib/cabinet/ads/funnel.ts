/**
 * Заявки с рекламных посадочных за период теста (решение Р-550).
 *
 * Метка кампании с заявкой не хранится (Р-496), поэтому заявки
 * направления — это заявки с его страниц сайта за период теста (разводящей
 * и посадочных услуг, Р-1032), а сравнение идёт с базовым уровнем тех же
 * страниц до запуска. Состояния —
 * те, что ставит менеджер по регламенту обработки заявок: целевая —
 * заявка, по которой состоялся разговор менеджера с заявителем:
 * «Консультация проведена» после его разговора или одобрение («Договор
 * заключён»); куратор в первом разговоре не участвует (П-5; решение
 * владельца 02.11.2026, П-25, Р-784). Модуль чистый: выборка из базы — в
 * `funnel-rows.ts`, чтобы расчёт проверялся без базы.
 */

import type { LeadStatus } from '../../../generated/prisma/client.js';

export interface FunnelRow {
  readonly source: string;
  readonly status: LeadStatus | string;
  readonly createdAt: Date;
}

export interface Funnel {
  /** Обращения без спама. */
  readonly total: number;
  /** В разборе: новые, в работе, ждут ответа. */
  readonly open: number;
  /** Консультация проведена или договор заключён. */
  readonly targeted: number;
  readonly contracted: number;
  readonly declined: number;
  readonly spam: number;
}

const OPEN = new Set(['NEW', 'IN_PROGRESS', 'AWAITING_REPLY']);

/** Воронка по строкам одной страницы. */
export function funnelOf(rows: readonly Pick<FunnelRow, 'status'>[]): Funnel {
  let open = 0;
  let targeted = 0;
  let contracted = 0;
  let declined = 0;
  let spam = 0;
  for (const row of rows) {
    if (row.status === 'SPAM') spam += 1;
    else if (OPEN.has(row.status)) open += 1;
    else if (row.status === 'CONSULTED') targeted += 1;
    else if (row.status === 'CONTRACTED') {
      targeted += 1;
      contracted += 1;
    } else if (row.status === 'DECLINED') declined += 1;
  }
  return { total: rows.length - spam, open, targeted, contracted, declined, spam };
}

export interface DirectionFunnel {
  readonly direction: string;
  /** Страницы направления, заявки с которых сложены в строку. */
  readonly sources: readonly string[];
  readonly test: Funnel;
  /** Обращений без спама в неделю до запуска; `null` — периода нет. */
  readonly baselineWeekly: number | null;
}

/** Все страницы всех направлений — для выборки из базы. */
export function directionSources(directions: Readonly<Record<string, readonly string[]>>): string[] {
  return [...new Set(Object.values(directions).flat())];
}

/**
 * Воронка по направлениям: период теста и базовый уровень до него. Строка
 * направления — сумма заявок с его страниц, разводящей и посадочных
 * (Р-1032); страница вне перечня направления в строку не входит.
 */
export function directionFunnels(
  rows: readonly FunnelRow[],
  directions: Readonly<Record<string, readonly string[]>>,
  window: { from: Date; to: Date; baselineFrom: Date },
): DirectionFunnel[] {
  const weeks = (window.from.getTime() - window.baselineFrom.getTime()) / (7 * 86_400_000);
  return Object.entries(directions).map(([direction, sources]) => {
    const pages = new Set(sources);
    const own = rows.filter((row) => pages.has(row.source));
    const inTest = own.filter((row) => row.createdAt >= window.from && row.createdAt < window.to);
    const before = own.filter(
      (row) => row.createdAt >= window.baselineFrom && row.createdAt < window.from && row.status !== 'SPAM',
    );
    return {
      direction,
      sources,
      test: funnelOf(inTest),
      baselineWeekly: weeks > 0 ? before.length / weeks : null,
    };
  });
}
