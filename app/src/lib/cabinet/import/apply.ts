/**
 * Перенос книги заказов в систему: предпросмотр и фиксация.
 *
 * Фиксация без предпросмотра невозможна по устройству: `applyBatch`
 * принимает не файл, а идентификатор уже разобранной загрузки. Разбор
 * исторических данных необратим по последствиям — проекты получают коды,
 * и отменять их задним числом хуже, чем показать отчёт до записи.
 *
 * Кода заказа в книге нет, поэтому повторность определяется естественным
 * ключом строки (`ParsedRow.signature`): дата, ФИО и написание типа работы.
 * Ключ хранится в `ImportRow.signature`, и повторная загрузка того же файла
 * даёт строки со значением `SKIP`, а не новые проекты. Сумма в ключ больше
 * не входит, а строки со старыми ключами (с суммой) сверяются по основе —
 * см. `import/match.ts` (решение Р-252).
 */

import { createHash } from 'node:crypto';

import type { Prisma } from '../../../generated/prisma/client.js';
import { prisma } from '../../db.ts';
import { ensure, type Actor } from '../access.ts';
import { record } from '../audit.ts';
import { nextProjectCode } from '../projects.ts';
import { REST_TRANCHE_TITLE } from '../money.ts';
import {
  DEFAULT_FILLS,
  ERASED_KEY_PREFIX,
  ISSUE_LABEL,
  KEY_VERSION,
  STATUS_LABEL,
  erasedKey,
  erasedTwin,
  normalizeName,
  normalizeTypeAlias,
  parseBook,
  signatureBase,
  type IssueCode,
  type LegacyStatus,
  type ParsedRow,
} from './etl.ts';
import {
  changed,
  matchBook,
  type BookRowKey,
  type ErasedWork,
  type KnownWork,
  type RowMatch,
} from './match.ts';
import { pastedSheet } from './paste.ts';
import { readWorkbook, type Sheet } from './xlsx.ts';
import { ImportError } from './zip.ts';

/** Состояние работы из книги → состояние проекта. */
const PROJECT_STATUS: Record<LegacyStatus, 'ACTIVE' | 'PAUSED' | 'COMPLETED'> = {
  CLOSED: 'COMPLETED',
  IN_WORK: 'ACTIVE',
  ON_START: 'ACTIVE',
  STOPPED: 'PAUSED',
};

export type RowAction = 'CREATE' | 'UPDATE' | 'SKIP';
export type RowSeverity = 'OK' | 'WARNING' | 'ERROR';

export interface PreviewRow {
  readonly rowNumber: number;
  readonly signature: string;
  readonly action: RowAction;
  readonly severity: RowSeverity;
  readonly customer: string;
  readonly rawType: string;
  readonly typeCode: string | null;
  readonly topic: string;
  readonly orderDate: Date | null;
  readonly deadline: Date | null;
  readonly cost: bigint;
  readonly paid: bigint;
  readonly status: LegacyStatus;
  readonly statusLabel: string;
  readonly rawStatus: string;
  readonly fill: string | null;
  readonly issues: readonly { code: IssueCode; label: string; note: string }[];
  /** Код проекта, если строка уже перенесена прежней загрузкой. */
  readonly existingCode: string | null;
  /** Данные заказчика стёрты по требованию субъекта: строка не переносится. */
  readonly erased: boolean;
  /** Пояснение к решению по строке, если оно не очевидно из самого решения. */
  readonly note: string | null;
}

export interface DuplicateGroup {
  readonly normalizedName: string;
  readonly spellings: readonly string[];
  readonly rowNumbers: readonly number[];
  /** Карточка, уже заведённая прежней загрузкой, если она есть. */
  readonly existingClientId: string | null;
}

export interface Preview {
  readonly batchId: string;
  readonly fileName: string;
  readonly sheet: string;
  readonly state: 'PARSED' | 'PREVIEWED' | 'APPLIED' | 'CANCELLED';
  readonly createdAt: Date;
  readonly rows: readonly PreviewRow[];
  /**
   * Итоги книги. Остаток считается по строкам, как в кабинете (`outstandingOf`):
   * переплата одной работы не гасит долг другой (решение Р-257).
   */
  readonly totals: {
    readonly cost: bigint;
    readonly paid: bigint;
    readonly outstanding: bigint;
    readonly overpaid: bigint;
  };
  /** Итог фиксации; у незафиксированной загрузки его нет. */
  readonly applied: {
    readonly created: number;
    readonly updated: number;
    readonly skipped: number;
    readonly rejected: number;
  } | null;
  readonly issueCounts: Readonly<Record<IssueCode, number>>;
  readonly conflicts: readonly { rowNumber: number; text: string; fill: string | null }[];
  readonly duplicates: readonly DuplicateGroup[];
  /** Написания типа работы, не сведённые к позиции справочника. */
  readonly unresolvedTypes: readonly { spelling: string; rowNumbers: readonly number[] }[];
  readonly counts: Readonly<Record<RowAction, number>>;
}

function severityOf(row: ParsedRow): RowSeverity {
  if (row.issues.some((issue) => issue.severity === 'ERROR')) return 'ERROR';
  return row.issues.length > 0 ? 'WARNING' : 'OK';
}

/** Значения разобранной строки в том виде, в каком их хранит загрузка. */
function valuesOf(row: ParsedRow) {
  return {
    cost: row.cost.toString(),
    paid: row.paid.toString(),
    status: row.status,
    deadline: row.deadline?.toISOString() ?? null,
  };
}

/** Название транша, которым перенос заводит неоплаченный остаток договора. */
// Плановый транш «остатка»: название — одно с поступлениями кабинета,
// которые его пересчитывают (`settleRest`, решение Р-871).
const REST_TITLE = REST_TRANCHE_TITLE;
/** Поступление сверх стоимости из книги — доплата за дополнительную услугу (Р-273). */
export const EXTRA_TITLE = 'Доплата сверх стоимости по книге (доп. услуги)';

/** Маркер вместо стёртого заказчика — тот же, что у обезличивания. */
const ERASED_CUSTOMER = '[удалено по требованию субъекта]';

/** Почему строка стёртого заказчика не переносится (решение Р-252). */
export const ERASED_NOTE =
  'данные заказчика удалены по требованию субъекта — строка не переносится';

/**
 * Вместо ФИО строки, которая может оказаться строкой стёртого заказчика
 * (шаг 7 сверки дал неоднозначность, решение Р-506). Не «удалено»: строка
 * может быть и живой работой — какой именно, решает человек по книге.
 */
const HIDDEN_CUSTOMER = '[скрыто до сверки]';

/** Почему такая строка не заводится и где её сверять (решение Р-506). */
export const ERASED_UNCLEAR_NOTE =
  'строка похожа на стёртую работу — сверьте по номеру строки в книге';

/** След «день заказа | сумма» в разобранных значениях надгробия (Р-501). */
function twinField(twin: string | null): { twin?: string } {
  return twin === null ? {} : { twin };
}

/** Почему строка оставлена на разбор, а не заведена. */
function unclearNote(candidates: number): string {
  return (
    `похожих перенесённых работ (та же дата, ФИО и тип): ${candidates}; ` +
    'какая из них эта строка, неясно — сверьте суммы в книге'
  );
}

/**
 * Прежние переносы, с которыми сверяются строки: зафиксированные строки
 * с работой и с той же основой ключа — любой из двух формул (Р-252).
 *
 * Отбор идёт по началу подписи: у прежней формулы основа стоит в начале, у
 * новой — после метки. Совпадение начала ещё не совпадение основы, поэтому
 * найденное перепроверяется точным сравнением основ.
 *
 * `days` — дни заказа (первое поле основы), чьи работы нужны целиком: среди
 * них сверка ищет работу, чья строка в книге поправлена (шаг 6, Р-452).
 * Прежде такие работы не загружались вовсе — их основы в книге уже нет, —
 * и шаг 6 на базе не срабатывал (решение Р-502).
 */
async function knownWorks(
  db: Pick<typeof prisma, 'importRow'>,
  signatures: readonly (string | null)[],
  exceptBatch: string | null,
  days: ReadonlySet<string> = new Set(),
): Promise<(KnownWork & { code: string | null })[]> {
  const bases = new Set(
    signatures.map(signatureBase).filter((base): base is string => base !== null),
  );
  if (bases.size === 0 && days.size === 0) return [];
  // Сначала — лёгкие столбцы всех прежних версий строк, без разобранных
  // значений: строк набирается «строки книги × зафиксированные загрузки», а
  // сверка (`matchBook`) берёт у каждой работы только последнюю. Разобранные
  // значения читаются вторым запросом — лишь у последних (решение Р-477).
  const found = await db.importRow.findMany({
    where: {
      projectId: { not: null },
      batch: { state: 'APPLIED' },
      ...(exceptBatch === null ? {} : { batchId: { not: exceptBatch } }),
      OR: [...bases, ...days].flatMap((base) => [
        { signature: { startsWith: `${base}|` } },
        { signature: { startsWith: `${KEY_VERSION}|${base}` } },
      ]),
    },
    select: {
      id: true,
      signature: true,
      projectId: true,
      rowNumber: true,
      batch: { select: { appliedAt: true } },
    },
  });
  const ordered = found
    .filter((row) => {
      const base = signatureBase(row.signature);
      return base !== null && (bases.has(base) || days.has(dayOf(base)));
    })
    // Порядок фиксации, внутри загрузки — порядок строк. Номером по порядку,
    // а не произведением: миллисекунды на номер строки не помещаются в
    // точное целое, и строки одной загрузки сравнялись бы.
    .sort(
      (a, b) =>
        (a.batch.appliedAt?.getTime() ?? 0) - (b.batch.appliedAt?.getTime() ?? 0) ||
        a.rowNumber - b.rowNumber,
    )
    .map((row, order) => ({ ...row, order }));
  // Последняя строка каждой работы — та же, что выбрала бы сверка.
  const latest = new Map<string, (typeof ordered)[number]>();
  for (const row of ordered) latest.set(row.projectId!, row);
  if (latest.size === 0) return [];
  const details = await db.importRow.findMany({
    where: { id: { in: [...latest.values()].map((row) => row.id) } },
    select: { id: true, parsed: true, project: { select: { code: true } } },
  });
  const byId = new Map(details.map((row) => [row.id, row]));
  return [...latest.values()]
    .sort((a, b) => a.order - b.order)
    .map((row) => ({
      signature: row.signature,
      projectId: row.projectId!,
      parsed: byId.get(row.id)?.parsed ?? null,
      order: row.order,
      code: byId.get(row.id)?.project?.code ?? null,
    }));
}

/** Надгробия, оставленные обезличиванием для строк этой книги. */
async function erasedKeys(
  db: Pick<typeof prisma, 'importRow'>,
  signatures: readonly (string | null)[],
): Promise<Set<string>> {
  const keys = [
    ...new Set(signatures.map(erasedKey).filter((key): key is string => key !== null)),
  ];
  if (keys.length === 0) return new Set();
  const found = await db.importRow.findMany({
    where: { signature: { in: keys } },
    select: { signature: true },
    distinct: ['signature'],
  });
  return new Set(found.map((row) => row.signature!));
}

/**
 * Стёртые работы с теми же днём заказа и суммой, что у строк книги
 * (решение Р-501). След хранится в разобранных значениях надгробия;
 * надгробия, оставленные до Р-501, следа не имеют — у них день берётся из
 * начала обезличенной работы, сумма — из её договора.
 */
async function erasedWorks(
  db: Pick<typeof prisma, 'importRow'>,
  twins: readonly string[],
): Promise<ErasedWork[]> {
  const wanted = new Set(twins);
  if (wanted.size === 0) return [];
  const [marked, older] = await Promise.all([
    db.importRow.findMany({
      where: {
        signature: { startsWith: ERASED_KEY_PREFIX },
        OR: [...wanted].map((twin) => ({ parsed: { path: ['twin'], equals: twin } })),
      },
      select: { signature: true, parsed: true },
    }),
    db.importRow.findMany({
      where: { signature: { startsWith: ERASED_KEY_PREFIX }, projectId: { not: null } },
      select: {
        signature: true,
        parsed: true,
        project: { select: { startedOn: true, contract: { select: { totalAmount: true } } } },
      },
    }),
  ]);
  const found = new Map<string, ErasedWork>();
  const add = (tomb: string | null, twin: string | null) => {
    if (tomb !== null && twin !== null && wanted.has(twin)) found.set(`${tomb} ${twin}`, { tomb, twin });
  };
  for (const row of marked) add(row.signature, (row.parsed as { twin?: string } | null)?.twin ?? null);
  for (const row of older) {
    if (typeof (row.parsed as { twin?: unknown } | null)?.twin === 'string') continue;
    add(row.signature, erasedTwin(row.project?.startedOn ?? null, row.project?.contract?.totalAmount ?? null));
  }
  return [...found.values()];
}

/** День заказа — первое поле основы ключа. */
function dayOf(base: string): string {
  return base.split('|')[0]!;
}

/**
 * Сверка строк с перенесённым и стёртым. Работы тех же дней, что у новых
 * строк (шаг 6, Р-502), и стёртые работы по дню и сумме (шаг 7, Р-501)
 * ищутся, только если после обычной сверки новые строки остались: так
 * неизменная книга обходится без лишних запросов.
 */
async function settle(
  db: Pick<typeof prisma, 'importRow'>,
  rows: readonly BookRowKey[],
  exceptBatch: string | null,
  partial = false,
): Promise<{ matches: RowMatch[]; known: (KnownWork & { code: string | null })[] }> {
  const signatures = rows.map((row) => row.signature);
  const known = await knownWorks(db, signatures, exceptBatch);
  const tombs = await erasedKeys(db, signatures);
  const first = matchBook(rows, known, tombs, [], partial);
  const fresh = rows.filter((_, index) => first[index]!.kind === 'NEW');
  if (fresh.length === 0) return { matches: first, known };
  const days = new Set(
    fresh.flatMap((row) => {
      const base = signatureBase(row.signature);
      return base === null ? [] : [dayOf(base)];
    }),
  );
  const twins = fresh.flatMap((row) => (row.twin === undefined || row.twin === null ? [] : [row.twin]));
  const wider = partial || days.size === 0 ? known : await knownWorks(db, signatures, exceptBatch, days);
  return { matches: matchBook(rows, wider, tombs, await erasedWorks(db, twins), partial), known: wider };
}

/**
 * Свести строки в отчёт. Вынесено отдельно, потому что отчёт собирается
 * дважды: сразу после разбора и при повторном открытии уже сохранённой
 * загрузки. Две отдельные сборки разошлись бы в первый же месяц.
 */
async function assemble(
  rows: readonly PreviewRow[],
): Promise<
  Pick<
    Preview,
    'totals' | 'issueCounts' | 'conflicts' | 'duplicates' | 'unresolvedTypes' | 'counts'
  >
> {
  const issueCounts = Object.fromEntries(
    (Object.keys(ISSUE_LABEL) as IssueCode[]).map((code) => [
      code,
      rows.reduce(
        (sum, row) => sum + row.issues.filter((issue) => issue.code === code).length,
        0,
      ),
    ]),
  ) as Record<IssueCode, number>;

  const conflicts = rows
    .filter((row) => row.issues.some((issue) => issue.code === 'STATUS_FILL_CONFLICT'))
    .map((row) => ({ rowNumber: row.rowNumber, text: row.rawStatus, fill: row.fill }));

  const byName = new Map<string, { spellings: Set<string>; rowNumbers: number[] }>();
  for (const row of rows) {
    // Стёртые строки ФИО не несут: в однофамильцы их не сводить.
    if (row.erased) continue;
    const key = normalizeName(row.customer);
    const group = byName.get(key) ?? { spellings: new Set<string>(), rowNumbers: [] };
    group.spellings.add(row.customer);
    group.rowNumbers.push(row.rowNumber);
    byName.set(key, group);
  }
  const existing = await prisma.clientProfile.findMany({
    where: { normalizedName: { in: [...byName.keys()] }, erasedAt: null, mergedIntoId: null },
    select: { id: true, normalizedName: true },
  });
  const existingByName = new Map(existing.map((client) => [client.normalizedName, client.id]));

  const duplicates: DuplicateGroup[] = [...byName.entries()]
    .filter(([, group]) => group.rowNumbers.length > 1)
    .map(([normalizedName, group]) => ({
      normalizedName,
      spellings: [...group.spellings],
      rowNumbers: group.rowNumbers,
      existingClientId: existingByName.get(normalizedName) ?? null,
    }));

  const unresolved = new Map<string, number[]>();
  for (const row of rows) {
    if (row.typeCode !== null || row.rawType.length === 0) continue;
    const list = unresolved.get(row.rawType) ?? [];
    list.push(row.rowNumber);
    unresolved.set(row.rawType, list);
  }

  const counts: Record<RowAction, number> = { CREATE: 0, UPDATE: 0, SKIP: 0 };
  for (const row of rows) counts[row.action] += 1;

  return {
    totals: {
      cost: rows.reduce((sum, row) => sum + row.cost, 0n),
      paid: rows.reduce((sum, row) => sum + row.paid, 0n),
      outstanding: rows.reduce(
        (sum, row) => sum + (row.cost > row.paid ? row.cost - row.paid : 0n),
        0n,
      ),
      overpaid: rows.reduce(
        (sum, row) => sum + (row.paid > row.cost ? row.paid - row.cost : 0n),
        0n,
      ),
    },
    issueCounts,
    conflicts,
    duplicates,
    unresolvedTypes: [...unresolved.entries()].map(([spelling, rowNumbers]) => ({
      spelling,
      rowNumbers,
    })),
    counts,
  };
}

export interface PreviewInput {
  readonly fileName: string;
  readonly bytes: Buffer;
}

/**
 * Разобрать книгу и записать загрузку. Ни одного проекта на этом шаге не
 * создаётся: результат — отчёт, по которому руководитель принимает решение.
 */
export async function previewBook(actor: Actor, input: PreviewInput): Promise<Preview> {
  ensure(actor, 'IMPORT_RUN');
  return previewSheets(actor, {
    fileName: input.fileName,
    sha256: createHash('sha256').update(input.bytes).digest('hex'),
    sheets: readWorkbook(input.bytes),
    partial: false,
  });
}

/**
 * Разобрать строки, вставленные из Excel (решение Р-1088). Загрузка — такая
 * же, как у файла: строка узнаётся и при следующей вставке, и при переносе
 * самой книги, поэтому второй работы по ней не заводится.
 */
export async function previewPaste(actor: Actor, text: string): Promise<Preview> {
  ensure(actor, 'IMPORT_RUN');
  return previewSheets(actor, {
    fileName: 'Строки из Excel',
    sha256: createHash('sha256').update(text, 'utf8').digest('hex'),
    sheets: [pastedSheet(text)],
    partial: true,
  });
}

async function previewSheets(
  actor: Actor,
  input: {
    readonly fileName: string;
    readonly sha256: string;
    readonly sheets: readonly Sheet[];
    /** Часть строк книги, а не вся: сверка не считает прочие работы пропавшими. */
    readonly partial: boolean;
  },
): Promise<Preview> {
  // Таблица заливок берётся из справочника: прежде экран справочников
  // показывал её, а разбор держал два цвета в коде и таблицу не читал
  // (решение Р-216). Записи справочника перекрывают таблицу по умолчанию.
  const fills: Record<string, LegacyStatus> = { ...DEFAULT_FILLS };
  for (const color of await prisma.importColorMap.findMany()) {
    if (color.mapsTo in STATUS_LABEL) fills[color.argb.toUpperCase()] = color.mapsTo as LegacyStatus;
  }
  // Исторические написания — тоже из справочника: прежде их только
  // записывали и показывали, а разбор их не читал (решение Р-657).
  const aliases = new Map(
    (
      await prisma.serviceTypeAlias.findMany({
        select: { alias: true, serviceType: { select: { code: true } } },
      })
    ).map((alias) => [normalizeTypeAlias(alias.alias), alias.serviceType.code]),
  );
  const book = parseBook(input.sheets, fills, aliases);
  if (book.rows.length === 0) {
    throw new ImportError('EMPTY_HEADER', 'В книге не нашлось ни одной содержательной строки.');
  }

  // Ранее перенесённые строки. Берутся только зафиксированные загрузки,
  // иначе брошенный предпросмотр закрывал бы строки от переноса. Сверка —
  // по основе ключа, а не по ключу целиком: так находят свои работы и
  // строки с исправленной суммой, и строки со старыми ключами (Р-252).
  const { matches, known } = await settle(
    prisma,
    book.rows.map((row) => ({
      signature: row.signature,
      cost: row.cost,
      twin: erasedTwin(row.orderDate, row.cost),
    })),
    null,
    input.partial,
  );
  const codes = new Map(known.map((work) => [work.projectId, work.code]));

  const rows: PreviewRow[] = book.rows.map((row, index) => {
    const match = matches[index]!;
    if (match.kind === 'ERASED') {
      // Строка стёртого заказчика: ни ФИО, ни тема из книги в отчёт не
      // идут — отчёт сохраняется и открывается повторно (решение Р-252).
      return {
        rowNumber: row.rowNumber,
        signature: erasedKey(row.signature)!,
        action: 'SKIP',
        severity: 'OK',
        customer: ERASED_CUSTOMER,
        rawType: '',
        typeCode: null,
        topic: '',
        orderDate: null,
        deadline: null,
        cost: row.cost,
        paid: row.paid,
        status: row.status,
        statusLabel: STATUS_LABEL[row.status],
        rawStatus: '',
        fill: null,
        issues: [],
        existingCode: null,
        erased: true,
        note: ERASED_NOTE,
      };
    }
    if (match.kind === 'UNCLEAR' && match.erased === true) {
      // Строка может быть строкой стёртого заказчика с поправленным ФИО или
      // типом, а может — живой работой того же дня и суммы. Какая из них
      // какая, неизвестно, поэтому она хранится и показывается так же, как
      // надгробие: без ФИО, темы, написания типа и цитат ячеек в замечаниях
      // разбора. Фиксация её не заводит (решение Р-506).
      return {
        rowNumber: row.rowNumber,
        signature: '',
        action: 'SKIP',
        severity: 'ERROR',
        customer: HIDDEN_CUSTOMER,
        rawType: '',
        typeCode: null,
        topic: '',
        orderDate: null,
        deadline: null,
        cost: row.cost,
        paid: row.paid,
        status: row.status,
        statusLabel: STATUS_LABEL[row.status],
        rawStatus: '',
        fill: null,
        issues: [
          {
            code: 'PREVIOUS_WORK_UNCLEAR',
            label: ISSUE_LABEL.PREVIOUS_WORK_UNCLEAR,
            note: ERASED_UNCLEAR_NOTE,
          },
        ],
        existingCode: null,
        erased: false,
        note: ERASED_UNCLEAR_NOTE,
      };
    }
    const issues = row.issues.map((issue) => ({
      code: issue.code,
      label: ISSUE_LABEL[issue.code],
      note: issue.note,
    }));
    if (match.kind === 'UNCLEAR') {
      issues.push({
        code: 'PREVIOUS_WORK_UNCLEAR',
        label: ISSUE_LABEL.PREVIOUS_WORK_UNCLEAR,
        note: unclearNote(match.candidates),
      });
    }
    const action: RowAction =
      match.kind === 'KNOWN'
        ? changed(valuesOf(row), match.parsed)
          ? 'UPDATE'
          : 'SKIP'
        : 'CREATE';
    return {
      rowNumber: row.rowNumber,
      signature: row.signature,
      action,
      // Неясное соответствие — ошибка: мост оставляет такие строки
      // человеку, а фиксация их не заводит.
      severity: match.kind === 'UNCLEAR' ? 'ERROR' : severityOf(row),
      customer: row.customer,
      rawType: row.rawType,
      typeCode: row.typeCode,
      topic: row.topic,
      orderDate: row.orderDate,
      deadline: row.deadline,
      cost: row.cost,
      paid: row.paid,
      status: row.status,
      statusLabel: STATUS_LABEL[row.status],
      rawStatus: row.rawStatus,
      fill: row.fill,
      issues,
      existingCode: match.kind === 'KNOWN' ? (codes.get(match.projectId) ?? null) : null,
      erased: false,
      note: match.kind === 'UNCLEAR' ? unclearNote(match.candidates) : null,
    };
  });

  // Отчёт считается до записи: число строк по действиям уходит в журнал.
  const report = await assemble(rows);

  // Загрузка и строка журнала — одной транзакцией (Ф-15, Р-985). Срок —
  // как у фиксации: строки книги пишутся одной вставкой, и большая книга
  // не укладывается в пять секунд транзакции по умолчанию.
  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.importBatch.create({
      data: {
        fileName: input.fileName,
        sha256: input.sha256,
        uploadedById: actor.id,
        state: 'PREVIEWED',
        stats: {
          sheet: book.sheet,
          rows: book.rows.length,
          cost: book.totals.cost.toString(),
          paid: book.totals.paid.toString(),
          issueCounts: book.issueCounts,
          conflicts: book.conflicts.length,
          ...(input.partial ? { partial: true } : {}),
        },
        rows: {
          create: book.rows.map((row, index) => {
            const match = matches[index]!;
            const preview = rows[index]!;
            // Строка стёртого заказчика хранится надгробием: ФИО и тема из
            // книги в базу снова не попадают, суммы — не персональные данные.
            if (match.kind === 'ERASED') {
              return {
                rowNumber: row.rowNumber,
                signature: preview.signature,
                raw: { erased: true },
                parsed: {
                  erased: true,
                  cost: row.cost.toString(),
                  paid: row.paid.toString(),
                  ...twinField(erasedTwin(row.orderDate, row.cost)),
                },
                severity: preview.severity,
                errors: [],
                action: preview.action,
              };
            }
            // Строка, похожая на стёртую работу, — тоже без ячеек и без
            // подписи: подпись несёт ФИО, а свёртка её основы стала бы новым
            // надгробием и навсегда заперла бы строку, которая может быть
            // живой работой (решение Р-506).
            if (match.kind === 'UNCLEAR' && match.erased === true) {
              return {
                rowNumber: row.rowNumber,
                signature: null,
                raw: { erased: true },
                parsed: {
                  erased: true,
                  unclear: true,
                  cost: row.cost.toString(),
                  paid: row.paid.toString(),
                  ...twinField(erasedTwin(row.orderDate, row.cost)),
                },
                severity: preview.severity,
                errors: preview.issues,
                action: preview.action,
              };
            }
            return {
              rowNumber: row.rowNumber,
              signature: row.signature,
              // Исходные значения ячеек вместе с кодом заливки: разбор остаётся
              // воспроизводимым и оспоримым без обращения к самому файлу.
              raw: {
                customer: row.customer,
                type: row.rawType,
                description: row.topic,
                deadline: row.rawDeadline,
                cost: row.cost.toString(),
                paid: row.paid.toString(),
                status: row.rawStatus,
                fill: row.fill,
              },
              parsed: {
                typeCode: row.typeCode,
                orderDate: row.orderDate?.toISOString() ?? null,
                deadline: row.deadline?.toISOString() ?? null,
                cost: row.cost.toString(),
                paid: row.paid.toString(),
                status: row.status,
                normalizedName: row.normalizedName,
              },
              severity: preview.severity,
              // Строка, уже перенесённая раньше, помнит свою работу: без этого
              // «обновление» при фиксации проходило как новая строка и заводило
              // вторую работу с договором и оплатой (решение Р-233).
              projectId: match.kind === 'KNOWN' ? match.projectId : null,
              errors: preview.issues,
              action: preview.action,
            };
          }),
        },
      },
      select: { id: true },
    });
    await record(actor, {
      action: 'IMPORT_PREVIEWED',
      objectType: 'ImportBatch',
      objectId: created.id,
      payload: { fileName: input.fileName, rows: rows.length, counts: report.counts },
    }, tx);
    return created;
  }, { timeout: 120_000, maxWait: 20_000 });

  return {
    batchId: batch.id,
    fileName: input.fileName,
    sheet: book.sheet,
    state: 'PREVIEWED',
    createdAt: new Date(),
    rows,
    applied: null,
    ...report,
  };
}

/** Прочитать сохранённую загрузку. Отчёт открывается повторно как есть. */
export async function loadBatch(actor: Actor, batchId: string): Promise<Preview | null> {
  ensure(actor, 'IMPORT_RUN');

  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { id: true, fileName: true, state: true, createdAt: true, stats: true },
  });
  if (batch === null) return null;

  const stored = await prisma.importRow.findMany({
    where: { batchId },
    orderBy: { rowNumber: 'asc' },
    select: {
      rowNumber: true,
      signature: true,
      raw: true,
      parsed: true,
      errors: true,
      severity: true,
      action: true,
      project: { select: { code: true } },
    },
  });

  const rows: PreviewRow[] = stored.map((row) => {
    const raw = row.raw as {
      erased?: boolean;
      customer?: string;
      type?: string;
      description?: string;
      status?: string;
      fill?: string | null;
    } | null;
    const parsed = row.parsed as {
      unclear?: boolean;
      typeCode?: string | null;
      orderDate?: string | null;
      deadline?: string | null;
      cost?: string;
      paid?: string;
      status?: LegacyStatus;
    } | null;
    // Стёртая строка хранит `{ erased: true }` вместо ячеек: прежде отчёт с
    // такой строкой не открывался вовсе — разбор ФИО падал на пустом месте.
    // Строка, похожая на стёртую работу (Р-506), хранится так же, но не
    // стёрта: она ждёт сверки человеком и показывается как не перенесённая.
    const hidden = raw?.erased === true && parsed?.unclear === true;
    const erased = raw?.erased === true && !hidden;
    const status = parsed?.status ?? 'IN_WORK';
    const issues = Array.isArray(row.errors) ? (row.errors as unknown as PreviewRow['issues']) : [];
    const unclear = issues.find((issue) => issue.code === 'PREVIOUS_WORK_UNCLEAR');
    return {
      rowNumber: row.rowNumber,
      signature: row.signature ?? '',
      action: row.action,
      severity: row.severity,
      customer: erased ? ERASED_CUSTOMER : hidden ? HIDDEN_CUSTOMER : (raw?.customer ?? ''),
      rawType: raw?.type ?? '',
      typeCode: parsed?.typeCode ?? null,
      topic: raw?.description ?? '',
      orderDate: parsed?.orderDate == null ? null : new Date(parsed.orderDate),
      deadline: parsed?.deadline == null ? null : new Date(parsed.deadline),
      cost: BigInt(parsed?.cost ?? '0'),
      paid: BigInt(parsed?.paid ?? '0'),
      status,
      statusLabel: STATUS_LABEL[status],
      rawStatus: raw?.status ?? '',
      fill: raw?.fill ?? null,
      issues,
      existingCode: row.project?.code ?? null,
      erased,
      note: erased ? ERASED_NOTE : (unclear?.note ?? null),
    };
  });

  const stats = (batch.stats ?? {}) as {
    sheet?: string;
    created?: number;
    updated?: number;
    skipped?: number;
    rejected?: number;
  };
  return {
    batchId: batch.id,
    fileName: batch.fileName,
    sheet: stats.sheet ?? '',
    state: batch.state,
    createdAt: batch.createdAt,
    rows,
    applied:
      batch.state === 'APPLIED' && stats.created !== undefined
        ? {
            created: stats.created,
            updated: stats.updated ?? 0,
            skipped: stats.skipped ?? 0,
            rejected: stats.rejected ?? 0,
          }
        : null,
    ...(await assemble(rows)),
  };
}

/** Последние загрузки — история переносов на экране импорта. */
export async function listBatches(actor: Actor, limit = 20) {
  ensure(actor, 'IMPORT_RUN');
  return prisma.importBatch.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      fileName: true,
      state: true,
      createdAt: true,
      appliedAt: true,
      stats: true,
      uploadedBy: { select: { fullName: true } },
      _count: { select: { rows: true } },
    },
  });
}

export interface ApplyInput {
  /** Менеджер, за которым закрепляются перенесённые проекты. */
  readonly managerId: string;
  /** Написание типа работы → позиция справочника, для несведённых строк. */
  readonly typeOverrides?: Readonly<Record<string, string>>;
  /** Номера строк, которые руководитель исключил из переноса. */
  readonly excludeRows?: readonly number[];
  /**
   * Завести только эти строки и только новыми работами (экран «Внести из
   * Excel», решение Р-1088): прочие строки не вносятся, а уже внесённая
   * работа не переписывается, даже если в таблице другие суммы или срок.
   */
  readonly onlyNewRows?: readonly number[];
}

export interface ApplyReport {
  readonly batchId: string;
  readonly created: number;
  readonly updated: number;
  readonly skipped: number;
  readonly clientsCreated: number;
  readonly clientsReused: number;
  /** Строки, которые перенести не удалось, с причиной. */
  readonly rejected: readonly { rowNumber: number; reason: string }[];
  readonly totals: { readonly cost: bigint; readonly paid: bigint };
}

/**
 * Договор перенесённой работы: сумма из книги, поступление и остаток.
 * Общий для заведения работы и для правки, заставшей работу без договора.
 */
export async function openContract(
  tx: Prisma.TransactionClient,
  input: {
    readonly projectId: string;
    readonly code: string;
    readonly orderDate: Date | null;
    readonly deadline: Date | null;
    readonly rowCost: bigint;
    readonly rowPaid: bigint;
    /** Название уже полученного поступления; заказ, заведённый вручную, — не книга. */
    readonly paidTitle?: string;
  },
): Promise<void> {
  // Оплачено больше стоимости — доплата за дополнительную услугу:
  // сумма договора — всё полученное, а доплата стоит отдельным
  // поступлением, чтобы стоимость по книге читалась в договоре (Р-273).
  const extra = input.rowPaid > input.rowCost ? input.rowPaid - input.rowCost : 0n;
  const contract = await tx.contract.create({
    data: {
      projectId: input.projectId,
      number: input.code,
      signedOn: input.orderDate,
      totalAmount: input.rowCost + extra,
    },
    select: { id: true },
  });

  // Дата поступления в книге не ведётся, поэтому у транша её нет:
  // пустое поле честнее подставленной даты заказа.
  if (input.rowPaid - extra > 0n) {
    await tx.tranche.create({
      data: {
        contractId: contract.id,
        title: input.paidTitle ?? 'Поступление по книге учёта',
        amount: input.rowPaid - extra,
        status: 'PAID',
      },
    });
  }
  if (extra > 0n) {
    await tx.tranche.create({
      data: { contractId: contract.id, title: EXTRA_TITLE, amount: extra, status: 'PAID' },
    });
  }
  if (input.rowCost > input.rowPaid) {
    await tx.tranche.create({
      data: {
        contractId: contract.id,
        title: REST_TITLE,
        amount: input.rowCost - input.rowPaid,
        plannedDate: input.deadline,
        status: 'PLANNED',
      },
    });
  }
}

interface StoredRow {
  readonly id: string;
  readonly rowNumber: number;
  readonly signature: string | null;
  readonly raw: unknown;
  readonly parsed: unknown;
  readonly action: RowAction;
  readonly projectId: string | null;
  readonly errors: unknown;
}

/**
 * Зафиксировать загрузку. Одна транзакция на всю книгу: половина
 * перенесённой истории хуже, чем непереносённая — по ней уже нельзя
 * понять, что именно осталось снаружи.
 */
export async function applyBatch(
  actor: Actor,
  batchId: string,
  input: ApplyInput,
): Promise<ApplyReport> {
  ensure(actor, 'IMPORT_RUN');

  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { id: true, state: true, fileName: true, stats: true },
  });
  if (batch === null) throw new Error('Загрузка не найдена');
  if (batch.state === 'APPLIED') throw new Error('Загрузка уже зафиксирована');
  if (batch.state !== 'PREVIEWED') throw new Error('Фиксация возможна только после предпросмотра');

  // Куратор перенесённых работ приходит с формы и проверяется так же, как
  // при передаче работы (`assignManager`): действующий менеджер или
  // руководитель. Прежде подставленный идентификатор клиента или
  // приостановленной записи закреплял за ней всю книгу — работы, которых
  // не видел ни один куратор (решение Р-251).
  const curator = await prisma.user.findFirst({
    where: { id: input.managerId, status: 'ACTIVE', role: { in: ['MANAGER', 'HEAD'] } },
    select: { id: true },
  });
  if (curator === null) throw new Error('Менеджером работы может быть менеджер или руководитель');

  const stored = (await prisma.importRow.findMany({
    where: { batchId },
    orderBy: { rowNumber: 'asc' },
    select: {
      id: true,
      rowNumber: true,
      signature: true,
      raw: true,
      parsed: true,
      action: true,
      projectId: true,
      errors: true,
    },
  })) as StoredRow[];

  const types = await prisma.serviceType.findMany({ select: { id: true, code: true } });
  const typeByCode = new Map(types.map((type) => [type.code, type.id]));

  // Исключаемый номер сверяется со строками загрузки: опечатка в поле
  // «Исключить строки» прежде молча пропускалась, и строка, которую хотели
  // исключить, заводилась работой (решение Р-661).
  const onlyNew = input.onlyNewRows === undefined ? null : new Set(input.onlyNewRows);
  const present = new Set(stored.map((row) => row.rowNumber));
  const excluded = new Set(
    onlyNew === null ? (input.excludeRows ?? []) : [...present].filter((rowNumber) => !onlyNew.has(rowNumber)),
  );
  const missing = [...(onlyNew ?? excluded)].filter((rowNumber) => !present.has(rowNumber));
  if (missing.length > 0) {
    throw new Error(
      `В загрузке нет ${missing.length === 1 ? 'строки' : 'строк'} ${missing.join(', ')}: проверьте номера ${onlyNew === null ? 'исключённых' : 'отмеченных'} строк`,
    );
  }
  const rejected: { rowNumber: number; reason: string }[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let clientsCreated = 0;
  let clientsReused = 0;
  let cost = 0n;
  let paid = 0n;

  await prisma.$transaction(
    async (tx) => {
      // Фиксации идут по одной: две загрузки одной книги, применённые
      // разом, не видели бы строк друг друга и завели бы каждую работу
      // дважды (решение Р-233).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('import-apply'))`;

      // Загрузка захватывается условием на её состояние: второе нажатие
      // «Зафиксировать» ждёт первого и находит её уже зафиксированной.
      const claimed = await tx.importBatch.updateMany({
        where: { id: batchId, state: 'PREVIEWED' },
        data: { state: 'APPLIED', appliedAt: new Date() },
      });
      if (claimed.count !== 1) throw new Error('Загрузка уже зафиксирована');

      // Действие строки сверяется заново с тем, что перенесено к этой
      // минуте, а не берётся из предпросмотра: между ними могла быть
      // зафиксирована другая загрузка той же книги, а заказчик — стёрт по
      // требованию субъекта. Сверка та же, что в предпросмотре (Р-252).
      const { matches } = await settle(
        tx,
        stored.map((row) => {
          const values = row.parsed as { cost?: string; orderDate?: string | null } | null;
          return {
            signature: row.signature,
            cost: BigInt(values?.cost ?? '0'),
            twin: erasedTwin(values?.orderDate ?? null, values?.cost ?? null),
          };
        }),
        batchId,
        (batch.stats as { partial?: unknown } | null)?.partial === true,
      );

      // Написание, привязанное в «Справочниках» уже после предпросмотра, тоже
      // сводит строку: руководитель видит несведённое написание в отчёте,
      // привязывает его и фиксирует ту же загрузку (решение Р-657).
      const aliases = new Map(
        (
          await tx.serviceTypeAlias.findMany({
            select: { alias: true, serviceType: { select: { id: true, code: true } } },
          })
        ).map((alias) => [normalizeTypeAlias(alias.alias), alias.serviceType]),
      );

      const clients = new Map<string, string>();

      for (const [index, row] of stored.entries()) {
        const match: RowMatch = matches[index]!;
        // Строка, стёртая прежним обезличиванием, ключа не имеет вовсе, а
        // ячеек в ней нет: заводить по ней нечего (решение Р-252).
        const wiped = (row.raw as { erased?: unknown } | null)?.erased === true;
        // Строка, похожая на стёртую работу (Р-506): ячеек в ней нет, и
        // заводить по ней нечего, а надгробием её не сделать — она может
        // быть живой работой. Отклоняется как неясная; хранимое не меняется.
        if (wiped && (row.parsed as { unclear?: unknown } | null)?.unclear === true) {
          if (excluded.has(row.rowNumber)) skipped += 1;
          else rejected.push({ rowNumber: row.rowNumber, reason: ERASED_UNCLEAR_NOTE });
          await tx.importRow.update({
            where: { id: row.id },
            data: { action: 'SKIP', severity: 'ERROR', projectId: null },
          });
          continue;
        }
        if (match.kind === 'ERASED' || wiped) {
          // Заказчик стёрт — строка не заводит работу никогда, а её ячейки
          // заменяются надгробием и здесь, если стирание пришлось между
          // предпросмотром и фиксацией.
          const tomb = row.signature?.startsWith(ERASED_KEY_PREFIX) ? row.signature : erasedKey(row.signature);
          const amounts = row.parsed as { cost?: string; paid?: string; orderDate?: string | null; twin?: string } | null;
          await tx.importRow.update({
            where: { id: row.id },
            data: {
              action: 'SKIP',
              signature: tomb,
              raw: { erased: true },
              parsed: {
                erased: true,
                cost: amounts?.cost ?? '0',
                paid: amounts?.paid ?? '0',
                ...twinField(amounts?.twin ?? erasedTwin(amounts?.orderDate ?? null, amounts?.cost ?? null)),
              },
              errors: [],
              projectId: null,
            },
          });
          skipped += 1;
          continue;
        }

        const raw = row.raw as {
          customer: string;
          type: string;
          description: string;
          status: string;
        };
        const parsed = row.parsed as {
          typeCode: string | null;
          orderDate: string | null;
          deadline: string | null;
          cost: string;
          paid: string;
          status: LegacyStatus;
          normalizedName: string;
        };

        const action: RowAction =
          match.kind === 'KNOWN'
            ? changed({ ...parsed, deadline: parsed.deadline ?? null }, match.parsed)
              ? 'UPDATE'
              : 'SKIP'
            : 'CREATE';
        const projectId = match.kind === 'KNOWN' ? match.projectId : null;

        if (excluded.has(row.rowNumber) || action === 'SKIP' || (onlyNew !== null && action === 'UPDATE')) {
          if (action === 'SKIP' && projectId !== null) {
            await tx.importRow.update({ where: { id: row.id }, data: { action, projectId } });
          } else {
            // Исключённая строка не внесена — и не должна ни помнить работу,
            // ни значиться «завести»: иначе следующая сверка взяла бы её
            // значения за уже перенесённые (Р-252), а отчёт зафиксированной
            // загрузки показывал бы «завести» у строки, которой в кабинете
            // нет (Р-260).
            await tx.importRow.update({
              where: { id: row.id },
              data: { action: 'SKIP', projectId: null },
            });
          }
          skipped += 1;
          continue;
        }

        const codes = Array.isArray(row.errors)
          ? (row.errors as { code?: string }[]).map((error) => error.code)
          : [];
        // Строка похожа на несколько перенесённых работ сразу либо две
        // строки — на одну: заводить её значило бы рискнуть второй работой
        // с договором и оплатой (решение Р-252). Разбирает человек.
        if (match.kind === 'UNCLEAR') {
          rejected.push({
            rowNumber: row.rowNumber,
            reason: match.erased === true ? ERASED_UNCLEAR_NOTE : unclearNote(match.candidates),
          });
          await tx.importRow.update({
            where: { id: row.id },
            data:
              match.erased === true
                ? {
                    // Стёртая работа появилась между предпросмотром и
                    // фиксацией: строка убирается в ту же форму, что и в
                    // предпросмотре, — без ячеек и подписи (Р-506).
                    action: 'SKIP',
                    severity: 'ERROR',
                    projectId: null,
                    signature: null,
                    raw: { erased: true },
                    parsed: {
                      erased: true,
                      unclear: true,
                      cost: parsed.cost,
                      paid: parsed.paid,
                      ...twinField(erasedTwin(parsed.orderDate, parsed.cost)),
                    },
                    errors: [
                      {
                        code: 'PREVIOUS_WORK_UNCLEAR',
                        label: ISSUE_LABEL.PREVIOUS_WORK_UNCLEAR,
                        note: ERASED_UNCLEAR_NOTE,
                      },
                    ],
                  }
                : { action: 'SKIP', severity: 'ERROR', projectId: null },
          });
          continue;
        }
        // Нечитаемая сумма — не ноль: без договора оплата по строке
        // потерялась бы. Строка не переносится, пока её не поправят в книге.
        if (codes.includes('AMOUNT_UNREADABLE')) {
          rejected.push({ rowNumber: row.rowNumber, reason: 'сумма в книге не читается' });
          await tx.importRow.update({
            where: { id: row.id },
            data: { action: 'SKIP', severity: 'ERROR', projectId: null },
          });
          continue;
        }
        // Оплата при пустой стоимости — та же ошибка (Р-273): договора не
        // будет, и поступление потерялось бы, а итог загрузки засчитывал
        // его перенесённым. Мост такие строки исключает и прежде; здесь —
        // фиксация вручную, где строку не исключили (решение Р-504).
        if (BigInt(parsed.cost) === 0n && BigInt(parsed.paid) > 0n) {
          rejected.push({ rowNumber: row.rowNumber, reason: 'оплата указана при пустой стоимости' });
          await tx.importRow.update({
            where: { id: row.id },
            data: { action: 'SKIP', severity: 'ERROR', projectId: null },
          });
          continue;
        }

        const rowCost = BigInt(parsed.cost);
        const rowPaid = BigInt(parsed.paid);
        const orderDate = parsed.orderDate === null ? null : new Date(parsed.orderDate);
        const deadline = parsed.deadline === null ? null : new Date(parsed.deadline);
        const status = PROJECT_STATUS[parsed.status];

        if (action === 'UPDATE' && projectId !== null) {
          // Изменившаяся строка: поправляются состояние, сроки и сумма
          // договора. Транши, внесённые руками, не трогаются; из книги
          // доносится только разница оплаты — отдельным поступлением, — и
          // остаток, заведённый прошлым переносом, пересчитывается под новую
          // сумму. Прежде разница оплаты шла в итог загрузки, но в базу не
          // попадала (решение Р-233).
          // Пишется только то, что в книге поменялось с прошлого переноса:
          // правка одной оплаты прежде переписывала и состояние со сроком, и
          // работа, завершённая или отменённая в кабинете, возвращалась «в
          // работу» (решение Р-451).
          const prior = (match.kind === 'KNOWN' ? match.parsed : null) as {
            status?: unknown;
            deadline?: unknown;
            cost?: unknown;
            paid?: unknown;
          } | null;
          const statusChanged = prior === null || prior.status !== parsed.status;
          const deadlineChanged = prior === null || (prior.deadline ?? null) !== (parsed.deadline ?? null);
          // Сумма договора — тем же правилом: правка срока или состояния
          // прежде возвращала к книге сумму, исправленную в кабинете, и
          // снимала остаток под неё (решение Р-503).
          const moneyChanged = prior === null || prior.cost !== parsed.cost || prior.paid !== parsed.paid;
          const changes = {
            ...(statusChanged
              ? {
                  status,
                  closedOn: status === 'COMPLETED' ? (deadline ?? orderDate) : null,
                  // Дата закрытия книги — плановый срок (РК-23, Р-355).
                  closedOnPlanned: status === 'COMPLETED',
                }
              : {}),
            ...(deadlineChanged ? { dueOn: deadline } : {}),
          };
          if (Object.keys(changes).length > 0) {
            await tx.project.update({ where: { id: projectId }, data: changes });
          }
          // Первая дата закрытия — один раз (УМ-13, Р-392).
          if (statusChanged && status === 'COMPLETED') {
            await tx.project.updateMany({
              where: { id: projectId, firstClosedOn: null },
              data: { firstClosedOn: deadline ?? orderDate },
            });
          }
          const contract = await tx.contract.findFirst({
            where: { projectId },
            select: {
              id: true,
              totalAmount: true,
              tranches: { select: { id: true, title: true, amount: true, status: true, plannedDate: true } },
            },
          });
          // Работа заведена с нулевой суммой, и договора у неё нет, а в книге
          // сумму проставили: договор заводится так же, как при заведении
          // работы. Прежде такая правка до базы не доходила (решение Р-252).
          if (contract === null && rowCost > 0n) {
            const { code } = await tx.project.findUniqueOrThrow({
              where: { id: projectId },
              select: { code: true },
            });
            await openContract(tx, { projectId, code, orderDate, deadline, rowCost, rowPaid });
            paid += rowPaid;
          }
          if (contract !== null) {
            // Сумма договора не ниже полученного: оплата сверх стоимости —
            // доплата за дополнительную услугу (Р-273). Если стоимость и
            // оплата в книге прежние, остаётся сумма договора из кабинета
            // (Р-503), а остаток считается от неё.
            const total = moneyChanged ? (rowPaid > rowCost ? rowPaid : rowCost) : contract.totalAmount;
            if (moneyChanged) {
              await tx.contract.update({ where: { id: contract.id }, data: { totalAmount: total } });
            }
            // Сторнированное в кабинете книга ещё помнит оплаченным: оно
            // считается учтённым, иначе правка любого поля строки заводила
            // бы ту же оплату заново и отменяла сторно (решение Р-435).
            const paidSoFar = contract.tranches
              .filter((tranche) => tranche.status === 'PAID' || tranche.status === 'REVERSED')
              .reduce((sum, tranche) => sum + tranche.amount, 0n);
            let received = 0n;
            if (rowPaid > paidSoFar) {
              received = rowPaid - paidSoFar;
              await tx.tranche.create({
                data: {
                  contractId: contract.id,
                  title: 'Поступление по книге учёта',
                  amount: received,
                  status: 'PAID',
                },
              });
            }
            const rest = contract.tranches.find(
              (tranche) => tranche.title === REST_TITLE && tranche.status === 'PLANNED',
            );
            // Сторнированное снова к получению (Р-257) — в разнесённое по
            // траншам оно не входит и ложится в остаток (решение Р-435).
            const others = contract.tranches
              .filter((tranche) => tranche.id !== rest?.id && tranche.status !== 'REVERSED')
              .reduce((sum, tranche) => sum + tranche.amount, 0n);
            const left = total - others - received;
            if (rest !== undefined) {
              if (left > 0n) {
                // Остаток стоит на сроке книги (`openContract`) и переносится
                // вместе с ним: прежде срок работы переносился, а остаток
                // оставался на прежнем и со следующего дня числился
                // просроченным. Дата, перенесённая в кабинете, с прежним сроком
                // книги не совпадает и остаётся (Р-451, Р-503, решение Р-658).
                const priorDeadline = typeof prior?.deadline === 'string' ? prior.deadline : null;
                const movedWithBook =
                  deadlineChanged && (rest.plannedDate?.toISOString() ?? null) === priorDeadline;
                await tx.tranche.update({
                  where: { id: rest.id },
                  data: { amount: left, ...(movedWithBook ? { plannedDate: deadline } : {}) },
                });
              } else {
                await tx.tranche.delete({ where: { id: rest.id } });
              }
            } else if (left > 0n) {
              // Остаток был погашен и снят, а сумму в книге подняли: без
              // нового остатка разница не стояла бы ни в одном плане
              // (решение Р-252).
              await tx.tranche.create({
                data: {
                  contractId: contract.id,
                  title: REST_TITLE,
                  amount: left,
                  plannedDate: deadline,
                  status: 'PLANNED',
                },
              });
            }
            paid += received;
          }
          await tx.importRow.update({ where: { id: row.id }, data: { action, projectId } });
          updated += 1;
          cost += rowCost;
          continue;
        }

        // Позиция справочника нужна только новой работе: у перенесённой она
        // уже есть. Прежде проверка стояла до обновления, и правка суммы в
        // строке с несведённым написанием отклонялась при каждом прогоне
        // моста — он замен написаний не передаёт (решение Р-252).
        const override = input.typeOverrides?.[raw.type];
        const bound =
          override === undefined && parsed.typeCode === null
            ? aliases.get(normalizeTypeAlias(raw.type))
            : undefined;
        const serviceTypeId =
          override ??
          bound?.id ??
          (parsed.typeCode === null ? undefined : typeByCode.get(parsed.typeCode));
        if (serviceTypeId === undefined) {
          rejected.push({
            rowNumber: row.rowNumber,
            reason: `написание «${raw.type}» не сведено к позиции справочника`,
          });
          await tx.importRow.update({
            where: { id: row.id },
            data: { action: 'SKIP', severity: 'ERROR', projectId: null },
          });
          continue;
        }

        // Карточка клиента — тоже только новой работе. Прежде она искалась до
        // обновления, и правка строки, чья карточка сведена в другую,
        // заводила пустую карточку с тем же ФИО (решение Р-252).
        // Учётная запись при переносе не заводится
        // (решение Р-133) — историческим клиентам вход не открывается,
        // и рассылки им не уходят.
        let clientId = clients.get(parsed.normalizedName);
        if (clientId === undefined) {
          // Сведённая карточка ведёт к основной: сведение соединяет разные
          // написания, и строка с написанием сведённой прежде заводила
          // новую карточку-дубль (решение Р-453). Живая карточка с тем же
          // написанием — впереди сведённой.
          // Карточка со входом в кабинет по одному совпадению ФИО не берётся:
          // однофамилец из книги увидел бы чужую тему, договор и оплаты.
          // Строка получает свою карточку без входа, а если это один
          // человек, руководитель сводит их среди кандидатов (решение Р-659).
          let existing = await tx.clientProfile.findFirst({
            where: { normalizedName: parsed.normalizedName, erasedAt: null, userId: null },
            orderBy: [{ mergedIntoId: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
            select: { id: true, mergedIntoId: true, erasedAt: true },
          });
          for (let hop = 0; existing !== null && existing.mergedIntoId !== null && hop < 10; hop += 1) {
            existing = await tx.clientProfile.findUnique({
              where: { id: existing.mergedIntoId },
              select: { id: true, mergedIntoId: true, erasedAt: true },
            });
          }
          if (existing !== null && (existing.erasedAt !== null || existing.mergedIntoId !== null)) existing = null;
          if (existing === null) {
            const client = await tx.clientProfile.create({
              data: { fullName: raw.customer, normalizedName: parsed.normalizedName },
              select: { id: true },
            });
            clientId = client.id;
            clientsCreated += 1;
          } else {
            clientId = existing.id;
            clientsReused += 1;
          }
          clients.set(parsed.normalizedName, clientId);
        }

        // Код выдаётся по году заказа, а не по текущему: перенесённая
        // история должна читаться в своей хронологии.
        const year = orderDate?.getUTCFullYear() ?? new Date().getUTCFullYear();
        const code = await nextProjectCode(tx as never, year);

        const project = await tx.project.create({
          data: {
            code,
            clientId,
            serviceTypeId,
            title: raw.type.length > 0 ? raw.type : 'Работа по книге учёта',
            topic: raw.description.length > 0 ? raw.description : null,
            managerId: input.managerId,
            status,
            source: 'IMPORT',
            startedOn: orderDate,
            dueOn: deadline,
            closedOn: status === 'COMPLETED' ? (deadline ?? orderDate) : null,
            closedOnPlanned: status === 'COMPLETED',
            firstClosedOn: status === 'COMPLETED' ? (deadline ?? orderDate) : null,
          },
          select: { id: true },
        });

        if (rowCost > 0n) {
          await openContract(tx, { projectId: project.id, code, orderDate, deadline, rowCost, rowPaid });
        }

        // Написание, сведённое только при фиксации, записывается в строку:
        // иначе отчёт зафиксированной загрузки числил бы её несведённой.
        const kept =
          bound !== undefined && Array.isArray(row.errors)
            ? (row.errors as Prisma.InputJsonObject[]).filter((issue) => issue.code !== 'UNKNOWN_SUPPORT_TYPE')
            : [];
        await tx.importRow.update({
          where: { id: row.id },
          data: {
            projectId: project.id,
            action: 'CREATE',
            ...(bound === undefined
              ? {}
              : {
                  parsed: { ...parsed, typeCode: bound.code },
                  errors: kept,
                  ...(kept.length === 0 ? { severity: 'OK' as const } : {}),
                }),
          },
        });
        created += 1;
        cost += rowCost;
        paid += rowPaid;
      }

      await tx.importBatch.update({
        where: { id: batchId },
        data: {
          // Сведения предпросмотра (лист, замечания) сохраняются: прежде
          // фиксация затирала их, и отчёт писал «Лист «»» (решение Р-257).
          stats: {
            ...((batch.stats ?? {}) as Record<string, unknown>),
            created,
            updated,
            skipped,
            rejected: rejected.length,
            cost: cost.toString(),
            paid: paid.toString(),
          },
        },
      });

      // Строка журнала — в транзакции фиксации: сбой журнала откатывает
      // загрузку целиком, с работами и договорами (Ф-15, Р-985).
      await record(actor, {
        action: 'IMPORT_APPLIED',
        objectType: 'ImportBatch',
        objectId: batchId,
        payload: { fileName: batch.fileName, created, updated, skipped, rejected: rejected.length },
      }, tx);
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  return {
    batchId,
    created,
    updated,
    skipped,
    clientsCreated,
    clientsReused,
    rejected,
    totals: { cost, paid },
  };
}

/**
 * Свести две карточки клиента. Разное написание одного ФИО — случай
 * книги такого вида («Самир ХалиловРашид Мансур» и «Самир Халилов Рашид
 * Мансур» — один человек), и машинно оно не различимо от однофамильцев.
 * Поэтому сведение — ручное действие руководителя, а не правило разбора.
 */
export async function mergeClients(
  actor: Actor,
  sourceId: string,
  targetId: string,
): Promise<{ moved: number }> {
  ensure(actor, 'IMPORT_RUN');
  if (sourceId === targetId) throw new Error('Карточка сводится сама с собой');

  const card = { id: true, erasedAt: true, mergedIntoId: true, userId: true } as const;
  const [source, target] = await Promise.all([
    prisma.clientProfile.findUnique({ where: { id: sourceId }, select: card }),
    prisma.clientProfile.findUnique({ where: { id: targetId }, select: card }),
  ]);
  if (source === null || target === null) throw new Error('Карточка не найдена');
  // Сводятся только живые карточки. Прежде проверок не было: сведение
  // A→B, а затем B→A выводило обе карточки из всех перечней, и требование
  // об удалении исполнить было не по чему; обезличенная карточка получала
  // работы с живыми данными (решение Р-245).
  if (source.erasedAt !== null || target.erasedAt !== null) {
    throw new Error('Обезличенная карточка не сводится');
  }
  if (source.mergedIntoId !== null || target.mergedIntoId !== null) {
    throw new Error('Карточка уже сведена в другую');
  }
  // У карточки с учётной записью клиент входит в кабинет: после сведения
  // он потерял бы все свои работы — видит он работы своей карточки.
  if (source.userId !== null) {
    throw new Error('У сводимой карточки есть вход в кабинет: сводите в неё, а не её');
  }

  const moved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.project.updateMany({
      where: { clientId: sourceId },
      data: { clientId: targetId },
    });
    // Карточка не удаляется: на неё могут ссылаться журналы и требования
    // об удалении данных субъекта.
    await tx.clientProfile.update({
      where: { id: sourceId },
      data: { mergedIntoId: targetId },
    });
    // Строка журнала — в транзакции сведения (Ф-15, Р-985).
    await record(actor, {
      action: 'CLIENT_MERGED',
      objectType: 'ClientProfile',
      objectId: sourceId,
      payload: { into: targetId, projects: count },
    }, tx);
    return count;
  });
  return { moved };
}

/**
 * Карточки, похожие на одного человека: одинаковое ФИО без пробелов и
 * с «ё» как «е» — «ХалиловРашид» и «Халилов Рашид».
 *
 * Прежде блок сведения показывался по совпадению ФИО в книге — а такие
 * строки при переносе и так ложатся на одну карточку, — и просил ввести
 * идентификаторы карточек, которые нигде не выводятся (решение Р-245).
 */
export async function mergeCandidates(actor: Actor) {
  ensure(actor, 'IMPORT_RUN');
  const cards = await prisma.clientProfile.findMany({
    where: { erasedAt: null, mergedIntoId: null },
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      fullName: true,
      normalizedName: true,
      userId: true,
      _count: { select: { projects: true } },
    },
  });
  const groups = new Map<string, typeof cards>();
  for (const card of cards) {
    const key = card.normalizedName.replace(/ё/gu, 'е').replace(/\s+/gu, '');
    const list = groups.get(key) ?? [];
    list.push(card);
    groups.set(key, list);
  }
  return [...groups.values()]
    .filter((list) => list.length > 1)
    .map((list) =>
      list.map((card) => ({
        id: card.id,
        fullName: card.fullName,
        projects: card._count.projects,
        hasAccount: card.userId !== null,
      })),
    );
}

/** Приведение написания ФИО к виду поиска — тем же правилом, что и разбор. */
export { normalizeName };
