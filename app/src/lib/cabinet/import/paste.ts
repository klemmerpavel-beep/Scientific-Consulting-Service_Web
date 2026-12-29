import { parseDeadline, findHeader } from './etl.ts';
import type { Cell, Row, Sheet } from './xlsx.ts';
import { ImportError } from './zip.ts';

/**
 * Строки, скопированные из Excel и вставленные в поле экрана «Внести из
 * Excel» (решение Р-1088).
 *
 * Буфер обмена отдаёт таблицу текстом: столбцы — через табуляцию, строки —
 * через перенос, ячейка с переносом внутри — в кавычках. Отсюда собирается
 * тот же лист, что из файла книги, и дальше работает прежний разбор: правила
 * типов, сроков, сумм и узнавания уже внесённых строк — одни.
 *
 * Заливки в тексте нет: состояние работы решает текст статуса.
 */

/** Столбцы книги заказов владельца в её порядке (решение Р-874). */
export const PASTE_COLUMNS = [
  'Дата',
  'Заказчик (ФИО)',
  'Тип работы',
  'Описание работы',
  'Дедлайн по работе',
  'Стоимость, руб.',
  'Статус работы',
  'Оплачено, руб.',
] as const;

export const PASTE_MAX_CHARS = 200_000;
export const PASTE_MAX_ROWS = 500;

/** Последний нужный столбец без шапки — «Стоимость»: правее ячейки могут быть пусты. */
const COST_INDEX = 5;

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

/** Таблица из буфера обмена: кавычки — только вокруг ячейки целиком. */
export function splitTable(text: string): string[][] {
  const source = text.replace(/\r\n?/gu, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  while (at <= source.length) {
    let cell = '';
    // Кавычка открывает ячейку, только если парная стоит перед границей
    // ячейки: «"Титул" — статья» остаётся обычным текстом.
    const quoted = /^"((?:[^"]|"")*)"(?=[\t\n]|$)/u.exec(source.slice(at, at + 20_000));
    if (quoted !== null) {
      cell = quoted[1]!.replace(/""/gu, '"');
      at += quoted[0].length;
    } else {
      const end = source.slice(at).search(/[\t\n]/u);
      cell = end === -1 ? source.slice(at) : source.slice(at, at + end);
      at += cell.length;
    }
    row.push(cell.trim());
    if (source[at] !== '\t') {
      rows.push(row);
      row = [];
      if (at >= source.length) break;
    }
    at += 1;
  }
  return rows;
}

/**
 * Дата заказа — порядковым днём Excel, как она лежит в файле: день входит в
 * ключ строки, и вставленная строка узнаётся при загрузке самой книги.
 * `null` — дата не читается.
 */
function serialDay(text: string): string | null {
  if (/^\d{5}(\.\d+)?$/u.test(text)) return text;
  const { date, issues } = parseDeadline(text, null);
  if (date === null || issues.length > 0) return null;
  return String(Math.round((date.getTime() - EXCEL_EPOCH) / 86_400_000));
}

const letter = (index: number) => String.fromCharCode(65 + index);

function toRow(number: number, values: readonly string[]): Row {
  const cells: Record<string, Cell> = {};
  values.slice(0, 26).forEach((value, index) => {
    if (value !== '') cells[letter(index)] = { value, type: 's', fill: null };
  });
  return { number, cells };
}

/** Лист из вставленного текста. Шапка необязательна: без неё — порядок книги. */
export function pastedSheet(text: string): Sheet {
  if (text.length > PASTE_MAX_CHARS) {
    throw new ImportError('UNSUPPORTED', 'Вставлено слишком много: вставьте только новые строки или загрузите файл.');
  }
  // Пустые строки держат место: номер строки на экране — номер во вставке.
  const table = splitTable(text);
  const filled = table.flatMap((values, index) => (values.some((value) => value !== '') ? [{ values, number: index + 1 }] : []));
  if (filled.length === 0) {
    throw new ImportError('EMPTY', 'Вставьте строки таблицы: поле пустое.');
  }

  let header = toRow(0, PASTE_COLUMNS);
  let body = filled;
  let ownHeader = false;
  try {
    const first = toRow(0, filled[0]!.values);
    findHeader({ name: '', rows: [first] });
    header = first;
    body = filled.slice(1);
    ownHeader = true;
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
  }
  if (body.length === 0) {
    throw new ImportError('EMPTY', 'Вставлена только шапка: скопируйте и строки с заказами.');
  }
  if (body.length > PASTE_MAX_ROWS) {
    throw new ImportError('UNSUPPORTED', `За один раз вносится до ${PASTE_MAX_ROWS} строк: загрузите файл.`);
  }

  const dateIndex = ownHeader
    ? Object.entries(findHeader({ name: '', rows: [header] }).columns).flatMap(([key, column]) =>
        key === 'date' && column !== undefined ? [column.charCodeAt(0) - 65] : [],
      )[0]
    : 0;

  const rows = body.map(({ values, number }) => {
    if (!ownHeader && values.length <= COST_INDEX) {
      throw new ImportError(
        'UNSUPPORTED',
        `Строка ${number}: столбцов ${values.length}, а нужно не меньше ${COST_INDEX + 1} — от «Даты» до «Стоимости». Выделите в Excel строки целиком или скопируйте их вместе с шапкой.`,
      );
    }
    const cells = [...values];
    const day = dateIndex === undefined ? '' : (cells[dateIndex] ?? '');
    if (dateIndex !== undefined && day !== '') {
      const serial = serialDay(day);
      if (serial === null) {
        throw new ImportError(
          'UNSUPPORTED',
          `Строка ${number}: в столбце «Дата» стоит «${day.slice(0, 40)}», а не дата вида 29.12.2026. Поправьте её или скопируйте строки вместе с шапкой.`,
        );
      }
      cells[dateIndex] = serial;
    }
    // Денежный формат Excel показывает ноль чертой: «-   ₽».
    return toRow(number, cells.map((value) => (/^[-–—]\s*(₽|р\.|руб\.?)?$/u.test(value) ? '' : value)));
  });

  return { name: '', rows: [header, ...rows] };
}
