import { prisma } from '../../db.ts';
import { ensure, type Actor } from '../access.ts';
import { loadBatch, type Preview, type PreviewRow } from './apply.ts';
import { normalizeName } from './etl.ts';

/**
 * Только новые заказы загрузки — для экрана «Внести из Excel» (решение
 * Р-1088). Отчёт «Переноса книги» отвечает на вопрос «что стало со всей
 * книгой»; здесь вопрос другой: какие заказы завести сейчас.
 */
export interface NewOrderRow {
  readonly row: PreviewRow;
  /** Работы кабинета, похожие на эту строку: тот же заказчик и день либо сумма в пределах месяца. */
  readonly similar: readonly string[];
  /**
   * Заказчик с таким ФИО уже входит в кабинет. Перенос такую карточку не
   * берёт (Р-659), и заказ лёг бы в новую — клиент его не увидел бы.
   */
  readonly hasLogin: boolean;
  /** Такая же строка уже встретилась выше в этой загрузке. */
  readonly repeated: boolean;
}

export interface NewOrders {
  readonly batch: Preview;
  readonly fresh: readonly NewOrderRow[];
  /** Строки, которые не заводятся, с причиной. */
  readonly held: readonly { row: PreviewRow; reason: string }[];
  /** Уже внесённые строки, чьи суммы, статус или срок в таблице другие. */
  readonly differs: readonly PreviewRow[];
  /** Уже внесённых строк, включая отличающиеся. */
  readonly known: number;
}

/** Почему фиксация такую строку не заведёт; `null` — заведёт. */
export function heldReason(row: PreviewRow): string | null {
  if (row.note !== null) return row.note;
  if (row.issues.some((issue) => issue.code === 'AMOUNT_UNREADABLE')) return 'сумма не читается: поправьте её в таблице';
  if (row.cost === 0n && row.paid > 0n) return 'есть оплата, но нет стоимости: укажите стоимость';
  return null;
}

export async function loadNewOrders(actor: Actor, batchId: string): Promise<NewOrders | null> {
  ensure(actor, 'IMPORT_RUN');
  const batch = await loadBatch(actor, batchId);
  if (batch === null) return null;

  const held: { row: PreviewRow; reason: string }[] = [];
  const candidates: PreviewRow[] = [];
  for (const row of batch.rows) {
    if (row.existingCode !== null) continue;
    const reason = heldReason(row);
    if (reason !== null) held.push({ row, reason });
    else if (row.action === 'CREATE') candidates.push(row);
  }

  // Заказ, набранный в кабинете вручную, сверка строк книги не знает: она
  // ведётся по прежним загрузкам. Похожие работы ищутся отдельно.
  const names = [...new Set(candidates.map((row) => normalizeName(row.customer)))];
  const works =
    names.length === 0 || batch.state === 'APPLIED'
      ? []
      : await prisma.project.findMany({
          where: { status: { not: 'CANCELLED' }, client: { normalizedName: { in: names }, erasedAt: null } },
          orderBy: { code: 'asc' },
          select: {
            code: true,
            startedOn: true,
            client: { select: { normalizedName: true } },
            contract: { select: { totalAmount: true } },
          },
        });
  const accounts =
    names.length === 0 || batch.state === 'APPLIED'
      ? []
      : await prisma.clientProfile.findMany({
          where: { normalizedName: { in: names }, erasedAt: null, mergedIntoId: null, userId: { not: null } },
          select: { normalizedName: true },
        });
  const withLogin = new Set(accounts.map((client) => client.normalizedName));
  // Постоянный клиент заказывает и по прежней цене: одна сумма без близкой
  // даты повтором не считается.
  const near = (a: Date | null, b: Date | null) =>
    a === null || b === null || Math.abs(a.getTime() - b.getTime()) <= 31 * 86_400_000;
  const day = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;

  return {
    batch,
    fresh: candidates.map((row) => ({
      row,
      similar: works
        .filter(
          (work) =>
            work.client.normalizedName === normalizeName(row.customer) &&
            ((row.orderDate !== null && day(work.startedOn) === day(row.orderDate)) ||
              (row.cost > 0n && work.contract?.totalAmount === row.cost && near(work.startedOn, row.orderDate))),
        )
        .map((work) => work.code),
      hasLogin: withLogin.has(normalizeName(row.customer)),
      repeated: /\|#\d+$/u.test(row.signature),
    })),
    held,
    differs: batch.rows.filter((row) => row.existingCode !== null && row.action === 'UPDATE'),
    known: batch.rows.filter((row) => row.existingCode !== null).length,
  };
}
