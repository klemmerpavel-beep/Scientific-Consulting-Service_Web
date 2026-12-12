/**
 * «Проверьте свой минимум» на «Аспирантам» (Р-1040; решение владельца
 * 29.11.2026 — аудит конверсии, п. 3.5 «Хватает ли публикаций к защите»).
 *
 * - Блок стоит в карточке п. 13 раздела `#articles` между таблицей минимумов
 *   и подвалом «Как помогаем с публикациями к защите».
 * - Минимум берётся из того же массива `pubRows`, что и таблица: второй копии
 *   чисел нет.
 * - Ответ — живая область `aria-live="polite"`; при пустом поле она пустая
 *   (прецедент Р-811).
 * - Счёт в браузере: ни формы, ни запроса (Р-96).
 * - О допуске к защите и решении совета блок не говорит.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const SRC = read('design', 'MainPage.dc.html');
const TSX = read('app', 'src', 'components', 'pages', 'PostgradPage.tsx');
const NB = ' ';

/** Разметка блока: от комментария Р-1040 до подвала карточки (Р-833). */
export function block(src: string): string {
  const at = src.indexOf('<div class="pd-pubpad pd-pubcheck"');
  assert.ok(at >= 0, 'нет блока «Проверьте свой минимум»');
  const end = src.indexOf('<!-- Р-833', at);
  assert.ok(end > at, 'блок стоит не перед подвалом карточки');
  return src.slice(at, end);
}

/** Исходник вычисления ответа: тело IIFE `pubSay`. */
export function sayBody(src: string): string {
  const m = src.match(/pubSay: \(\(\) => \{([\s\S]*?)\n {6}\}\)\(\),/u);
  assert.ok(m, 'нет вычисления pubSay');
  return m[1];
}

type Row = { title: string; cand: number; doc: number };
/** Ответ блока для данных таблицы и состояния — тем же кодом, что в макете. */
function say(rows: Row[], state: { pubDeg: number; pubField: number; pubCount: string }, src = SRC): string {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function('pubRows', sayBody(src)).call({ state }, rows) as string;
}

/** Строки таблицы из макета: тот же массив, что выводит таблица. */
function pubRows(): Row[] {
  const m = SRC.match(/const pubRows = \[([\s\S]*?)\]\.map\(/u);
  assert.ok(m, 'нет массива pubRows');
  const rows = [...m[1].matchAll(/\['([^']+)', (\d+), (\d+)\]/gu)].map(([, title, cand, doc]) => ({ title, cand: Number(cand), doc: Number(doc) }));
  assert.equal(rows.length, 2);
  return rows;
}

const head = (min: number, n: number) => `По${NB}п.${NB}13 Положения о${NB}присуждении учёных степеней нужно не${NB}менее${NB}${min}, у${NB}вас ${n}.`;

describe('«Проверьте свой минимум» (Р-1040)', () => {
  const html = block(SRC);
  const rows = pubRows();

  it('стоит между таблицей п. 13 и подвалом карточки', () => {
    const table = SRC.indexOf('<div class="pd-pubmx" role="table"');
    const check = SRC.indexOf('<div class="pd-pubpad pd-pubcheck"');
    const foot = SRC.indexOf('<div class="pd-pubpad pd-pubfoot"');
    assert.ok(table > 0 && table < check && check < foot, 'порядок: таблица → расчёт → подвал');
    assert.ok(SRC.indexOf('<section id="articles"') < table);
  });

  it('метка, три поля и подписи отраслей — строки таблицы', () => {
    assert.match(html, />Проверьте свой минимум<\/span>/u);
    assert.match(html, />Степень<\/span>/u);
    assert.match(html, /aria-pressed="true"[^>]*>\{\{ c\.label \}\}<\/button>/u, 'переключатель степени — исполнение Р-1002');
    assert.match(SRC, /pubDegTabs: \['Кандидатская', 'Докторская'\]/u);
    assert.match(html, /<legend[^>]*>Отрасль науки<\/legend>/u);
    assert.match(html, /<input type="radio" name="mp-pub-field" checked="\{\{ f\.on \}\}" onChange="\{\{ f\.pick \}\}"/u);
    assert.match(SRC, /pubFields: pubRows\.map\(\(row, i\) => \(\{ title: row\.title,/u, 'подписи отраслей — не из строк таблицы');
    assert.match(html, new RegExp(`<label for="mp-pubcheck-n"[^>]*>Статей в${NB}рецензируемых изданиях</label>`, 'u'));
    assert.match(html, /<input id="mp-pubcheck-n" type="text" inputmode="numeric"[^>]*font-size:16px/u);
  });

  it('поля по плану: степень, отрасль, число статей — и фокус в том же порядке (Р-1045)', () => {
    const at = (re: RegExp) => {
      const m = re.exec(html);
      assert.ok(m, String(re));
      return m.index;
    };
    const deg = at(/<button type="button" aria-pressed="true" onClick="\{\{ c\.pick \}\}"/u);
    const field = at(/<input type="radio" name="mp-pub-field"/u);
    const count = at(/<input id="mp-pubcheck-n"/u);
    assert.ok(deg < field && field < count, 'порядок в разметке: степень → отрасль → статей');
    assert.ok(at(/>Степень</u) < at(/>Отрасль науки</u) && at(/>Отрасль науки</u) < at(/>Статей в/u), 'подписи в том же порядке');
    assert.doesNotMatch(html, /tabindex="[1-9]|[;"]order:/u, 'порядок фокуса и показа не переставлен стилями');
    const tsx = TSX.slice(TSX.indexOf('Проверьте свой минимум'));
    assert.ok(tsx.indexOf('Степень') < tsx.indexOf('Отрасль науки') && tsx.indexOf('Отрасль науки') < tsx.indexOf('mp-pubcheck-n'), 'компонент перенесён');
  });

  it('ответ — живая область; формы и отправки нет', () => {
    assert.match(html, /<p aria-live="polite" aria-atomic="true"[^>]*>\{\{ pubSay \}\}<\/p>/u);
    assert.doesNotMatch(html, /<form|type="submit"/u);
    const logic = SRC.slice(SRC.indexOf('pubDegTabs:'), SRC.indexOf('})(),', SRC.indexOf('pubSay:')));
    assert.doesNotMatch(logic, /fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|navigator\./u);
    assert.doesNotMatch(TSX.slice(TSX.indexOf('pubDegTabs:'), TSX.indexOf('pubSay:') + 2000), /fetch\(|sendBeacon/u);
  });

  it('числа берутся из pubRows, второй копии нет', () => {
    const body = sayBody(SRC);
    assert.match(body, /pubRows\[this\.state\.pubField\]/u);
    assert.match(body, /row\.cand : row\.doc/u);
    assert.doesNotMatch(body.replace(/% 10|% 100|>= 2|<= 4|< 12|> 14|=== 1|!== 11|slice\(0, 2\)|=== 0/gu, ''), /\b(?:3|15|10)\b/u, 'в расчёте числа таблицы записаны второй раз');
    // Проба: другое число в таблице меняет ответ.
    assert.equal(say([{ title: 'x', cand: 7, doc: 9 }], { pubDeg: 0, pubField: 0, pubCount: '7' }), `${head(7, 7)} Минимум по${NB}числу публикаций выполнен.`);
  });

  it('при пустом поле живая область молчит', () => {
    for (const pubDeg of [0, 1]) for (const pubField of [0, 1]) {
      assert.equal(say(rows, { pubDeg, pubField, pubCount: '' }), '');
    }
  });

  it('тексты ответа по обеим степеням и отраслям', () => {
    assert.equal(say(rows, { pubDeg: 0, pubField: 0, pubCount: '2' }), `${head(3, 2)} До${NB}минимума${NB}— 1 публикация.`);
    assert.equal(say(rows, { pubDeg: 0, pubField: 0, pubCount: '3' }), `${head(3, 3)} Минимум по${NB}числу публикаций выполнен.`);
    assert.equal(say(rows, { pubDeg: 1, pubField: 0, pubCount: '4' }), `${head(15, 4)} До${NB}минимума${NB}— 11 публикаций.`);
    assert.equal(say(rows, { pubDeg: 0, pubField: 1, pubCount: '0' }), `${head(2, 0)} До${NB}минимума${NB}— 2 публикации.`);
    assert.equal(say(rows, { pubDeg: 1, pubField: 1, pubCount: '5' }), `${head(10, 5)} До${NB}минимума${NB}— 5 публикаций.`);
    assert.equal(say(rows, { pubDeg: 1, pubField: 1, pubCount: '99' }), `${head(10, 99)} Минимум по${NB}числу публикаций выполнен.`);
  });

  it('«не менее» и число не разрываются переносом (доводка Р-1040)', () => {
    assert.match(sayBody(SRC), /не\u00a0менее\u00a0' \+ min/u);
  });

  it('согласование числительного: 1, 2, 5, 11, 21', () => {
    const word = (d: number) => say([{ title: 'x', cand: d, doc: d }], { pubDeg: 0, pubField: 0, pubCount: '0' }).split('— ')[1];
    assert.equal(word(1), '1 публикация.');
    assert.equal(word(2), '2 публикации.');
    assert.equal(word(5), '5 публикаций.');
    assert.equal(word(11), '11 публикаций.');
    assert.equal(word(21), '21 публикация.');
    assert.equal(word(12), '12 публикаций.');
    assert.equal(word(22), '22 публикации.');
  });

  it('поле принимает только цифры, не больше двух (0—99)', () => {
    assert.match(SRC, /setPubCount: e => this\.setState\(\{ pubCount: String\(e\.target\.value\)\.replace\(\/\\D\/g, ''\)\.slice\(0, 2\) \}\)/u);
  });

  it('о допуске к защите и решении совета не говорит', () => {
    const text = html + sayBody(SRC);
    assert.doesNotMatch(text, /допуск|допущ|совет|гарант|защитит/iu);
  });

  it('перенесено в компонент', () => {
    assert.ok(TSX.includes('Проверьте свой минимум'));
    assert.match(TSX, /aria-live="polite" aria-atomic="true"[^>]*>\{pubSay\}<\/p>/u);
    assert.ok(TSX.includes('pubRows[this.state.pubField]'));
  });

  it('проба: расчёт со своими числами ловится', () => {
    const probe = SRC.replace('const min = this.state.pubDeg === 0 ? row.cand : row.doc;', 'const min = this.state.pubDeg === 0 ? 3 : 15;');
    assert.notEqual(probe, SRC);
    assert.doesNotMatch(sayBody(probe), /row\.cand : row\.doc/u);
  });
});
