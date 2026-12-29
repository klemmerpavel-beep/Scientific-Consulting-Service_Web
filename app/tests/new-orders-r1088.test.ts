/**
 * «Внести из Excel»: вставленные строки читаются как строки книги, короткая
 * форма «Нового заказа» (решение Р-1088). Без базы; имена вымышлены.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { parseBook } from '../src/lib/cabinet/import/etl.ts';
import { matchBook } from '../src/lib/cabinet/import/match.ts';
import { statusDoubt } from '../src/lib/cabinet/import/issue-note.ts';
import { PASTE_COLUMNS, pastedSheet, splitTable } from '../src/lib/cabinet/import/paste.ts';
import { readWorkbook } from '../src/lib/cabinet/import/xlsx.ts';
import { excelSerial, makeWorkbook } from './helpers/make-workbook.ts';

const LINE = '14.10.2026\tПримеров Пётр Ильич\tДиссертация\tФизика плазмы\t01.06.2027\t150 000,00 ₽\tв работе\t50 000,00 ₽';
const read = (text: string) => parseBook([pastedSheet(text)]).rows;

describe('вставка строк из Excel', () => {
  it('строка без шапки читается в порядке книги', () => {
    const [row] = read(LINE);
    assert.equal(row!.customer, 'Примеров Пётр Ильич');
    assert.equal(row!.typeCode, 'dissertation');
    assert.equal(row!.topic, 'Физика плазмы');
    assert.equal(row!.orderDate!.toISOString().slice(0, 10), '2026-10-14');
    assert.equal(row!.deadline!.toISOString().slice(0, 10), '2027-06-01');
    assert.equal(row!.cost, 15_000_000n);
    assert.equal(row!.paid, 5_000_000n);
    assert.equal(row!.status, 'IN_WORK');
    assert.equal(row!.rowNumber, 1);
  });

  it('ключ тот же, что у этой строки в файле: загрузка книги её узнает', () => {
    const file = makeWorkbook([
      [...PASTE_COLUMNS],
      [excelSerial('2026-10-14'), 'Примеров Пётр Ильич', 'Диссертация', 'Физика плазмы', excelSerial('2027-06-01'), '150000', 'в работе', '50000'],
    ]);
    const [fromFile] = parseBook(readWorkbook(file)).rows;
    const [pasted] = read(LINE);
    assert.equal(pasted!.signature, fromFile!.signature);
    assert.deepEqual(pasted!.deadline, fromFile!.deadline);
  });

  it('шапка вместе со строками задаёт свой порядок столбцов', () => {
    const [row] = read('Заказчик\tСтоимость\tТип работы\tДата\nПримерова Анна\t90 000\tСтатья\t05.11.2026');
    assert.equal(row!.customer, 'Примерова Анна');
    assert.equal(row!.cost, 9_000_000n);
    assert.equal(row!.typeCode, 'article');
    assert.equal(row!.orderDate!.toISOString().slice(0, 10), '2026-11-05');
    assert.equal(row!.rowNumber, 2);
  });

  it('перенос строки внутри ячейки строку таблицы не рвёт', () => {
    const rows = splitTable('a\t"две\nстроки ""и кавычки"""\tb\r\nc\t"Титул" и прочее\td\r\n');
    assert.deepEqual(rows[0], ['a', 'две\nстроки "и кавычки"', 'b']);
    assert.deepEqual(rows[1], ['c', '"Титул" и прочее', 'd']);
  });

  it('ноль денежного формата — ноль, а не нечитаемая сумма', () => {
    const [row] = read('14.10.2026\tПримеров Пётр\tДиплом\t\t\t40 000\t\t-   ₽');
    assert.equal(row!.paid, 0n);
    assert.equal(row!.issues.length, 0);
  });

  it('сдвинутые, неполные и пустые вставки отклоняются словами', () => {
    assert.throws(() => pastedSheet('  \n\t\n'), /поле пустое/u);
    assert.throws(() => pastedSheet('Примеров Пётр\tДиплом'), /столбцов 2/u);
    assert.throws(() => pastedSheet('Примеров\tДиплом\tтема\t01.02.2027\t40000\tв работе\t0'), /в столбце «Дата» стоит «Примеров»/u);
    assert.throws(() => pastedSheet(PASTE_COLUMNS.join('\t')), /только шапка/u);
  });

  it('часть книги: новый заказ того же дня и суммы не принимается за правку чужой работы', () => {
    const known = [{ signature: 'k2|46309|иванов|диплом', projectId: 'p1', parsed: { cost: '4000000' }, order: 1 }];
    const rows = [{ signature: 'k2|46309|петров|статья', cost: 4_000_000n }];
    assert.equal(matchBook(rows, known, new Set())[0]!.kind, 'KNOWN');
    assert.equal(matchBook(rows, known, new Set(), [], true)[0]!.kind, 'NEW');
  });
});

describe('состояние новой работы', () => {
  const row = { issues: [], fill: null };
  it('завершённая и остановленная названы, рабочие — без замечания', () => {
    assert.match(statusDoubt({ ...row, status: 'CLOSED', rawStatus: 'черновик готов' })!, /по тексту «черновик готов» заведётся завершённой/u);
    const conflict = [{ code: 'STATUS_FILL_CONFLICT', note: '' }];
    assert.match(statusDoubt({ ...row, status: 'CLOSED', rawStatus: 'на старте', fill: 'FF00B050', issues: conflict })!, /по цвету строки/u);
    assert.equal(statusDoubt({ ...row, status: 'IN_WORK', rawStatus: 'на старте', fill: 'FFFFFF00', issues: conflict }), null);
    assert.equal(statusDoubt({ ...row, status: 'CLOSED', rawStatus: 'готово', fill: 'FF00B050' }), null);
  });
});

describe('короткая форма «Нового заказа»', () => {
  const code = readFileSync(path.join(import.meta.dirname, '../src/app/cabinet/manage/orders/new/page.tsx'), 'utf8');
  const form = code.slice(code.indexOf('<Form action={createOrder}>'));
  const names = (part: string) => [...part.matchAll(/\bname="(\w+)"/gu)].map((match) => match[1]);
  const fold = form.indexOf('<Disclosure');

  it('на виду шесть полей и выбор карточки однофамильца', () => {
    assert.deepEqual(
      names(form.slice(0, fold)).filter((name) => name !== 'brief' && name !== 'clientChoice'),
      ['customer', 'serviceTypeId', 'topic', 'dueOn', 'cost', 'paid'],
    );
  });

  it('прочие поля не потеряны, и обязательных среди них нет', () => {
    const rest = form.slice(fold, form.indexOf('</Disclosure>'));
    assert.deepEqual(names(rest).sort(), [
      'email', 'managerId', 'orderedOn', 'phone', 'speciality', 'status', 'summary', 'title', 'university',
    ]);
    assert.equal(/\brequired\b/u.test(rest), false);
  });
});
