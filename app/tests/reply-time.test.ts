/**
 * Срок ответа и «Что подготовить к разговору» в окне «Спасибо!» (Р-1035).
 * Ответ владельца на В-2 30.11.2026 — «Время по часам»: до 17:00 рабочего
 * дня — «сегодня до 19:00 по Москве», иначе — ближайший рабочий день с 10:00.
 * Время мгновения задаётся с поясом браузера: срок считается по Москве.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PREPARE_LISTS } from '../src/lib/cabinet/prepare-lists.ts';
import { PREPARE_BY_PAGE, prepareItems, replyLine } from '../src/lib/reply-time.ts';

/** Строка без неразрывных пробелов — для сравнения с текстом ответа владельца. */
const plain = (at: string) => replyLine(new Date(at)).replace(/ /gu, ' ');

describe('срок ответа по часам практики (Р-1035, В-2)', () => {
  it('рабочий день до 17:00 — сегодня до 19:00; с 17:00 — следующий рабочий день', () => {
    // 27.11.2026 — пятница.
    assert.equal(plain('2026-11-27T16:59:00+03:00'), 'Ответим сегодня до 19:00 по Москве.');
    assert.equal(plain('2026-11-27T17:00:00+03:00'), 'Ответим в понедельник с 10:00 по Москве.');
    assert.equal(plain('2026-11-30T08:00:00+03:00'), 'Ответим сегодня до 19:00 по Москве.');
    assert.equal(plain('2026-11-30T18:00:00+03:00'), 'Ответим завтра с 10:00 по Москве.');
  });

  it('суббота — в понедельник, воскресенье — завтра', () => {
    assert.equal(plain('2026-11-28T11:00:00+03:00'), 'Ответим в понедельник с 10:00 по Москве.');
    assert.equal(plain('2026-11-29T11:00:00+03:00'), 'Ответим завтра с 10:00 по Москве.');
  });

  it('праздники ст. 112 ТК РФ: 31 декабря — 11 января; 8 марта на понедельник — во вторник', () => {
    assert.equal(plain('2026-12-31T17:30:00+03:00'), 'Ответим 11 января с 10:00 по Москве.');
    // 08.03.2027 — понедельник.
    assert.equal(plain('2027-03-05T18:00:00+03:00'), 'Ответим во вторник с 10:00 по Москве.');
    assert.equal(plain('2027-03-08T12:00:00+03:00'), 'Ответим завтра с 10:00 по Москве.');
  });

  it('пояс браузера не важен: граница суток и 17:00 — по Москве', () => {
    // UTC+7: 23:30 понедельника = 19:30 МСК понедельника.
    assert.equal(plain('2026-11-30T23:30:00+07:00'), 'Ответим завтра с 10:00 по Москве.');
    // UTC+7: 04:30 вторника = 00:30 МСК вторника.
    assert.equal(plain('2026-12-01T04:30:00+07:00'), 'Ответим сегодня до 19:00 по Москве.');
    // UTC−5: 08:30 = 16:30 МСК, 09:30 = 17:30 МСК.
    assert.equal(plain('2026-11-30T08:30:00-05:00'), 'Ответим сегодня до 19:00 по Москве.');
    assert.equal(plain('2026-11-30T09:30:00-05:00'), 'Ответим завтра с 10:00 по Москве.');
    // UTC−5: 18:00 пятницы = 02:00 МСК субботы.
    assert.equal(plain('2026-11-27T18:00:00-05:00'), 'Ответим в понедельник с 10:00 по Москве.');
  });

  it('предлоги связаны неразрывным пробелом', () => {
    const line = replyLine(new Date('2026-11-27T17:00:00+03:00'));
    assert.match(line, /^Ответим в понедельник с 10:00 по Москве\.$/u);
    assert.match(replyLine(new Date('2026-11-27T10:00:00+03:00')), /до 19:00 по Москве/u);
  });
});

describe('«Что подготовить к разговору» по странице (Р-1035, Р-564)', () => {
  const titles = (code: string) => PREPARE_LISTS.find((l) => l.code === code)!.items.slice(0, 3).map((i) => i.title);

  it('перечни по таблице плана', () => {
    const table: Record<string, string> = {
      '/main': 'dissertation', '/kandidatskaya-dissertaciya': 'dissertation', '/normokontrol': 'dissertation',
      '/predzashchita-dissertacii': 'dissertation', '/ekspertiza-dissertacii': 'dissertation',
      '/statya-vak': 'article',
      '/students': 'diploma', '/magisterskaya-dissertaciya': 'diploma', '/zashchita-diploma': 'diploma', '/zamechaniya-k-diplomu': 'diploma',
      '/business': 'research', '/niokr': 'research',
      '/': 'consulting', '/contacts': 'consulting', '/tools': 'consulting', '/proverka-oformleniya': 'consulting', '/patent': 'consulting', '/grant': 'consulting',
    };
    for (const [page, code] of Object.entries(table)) assert.deepEqual(prepareItems(page), titles(code), page);
    assert.equal(Object.keys(PREPARE_BY_PAGE).length, Object.keys(table).length);
  });

  it('названия пунктов — дословно из принятых перечней; пунктов три', () => {
    assert.deepEqual(prepareItems('/main'), ['Паспорт научной специальности', 'Требования диссертационного совета', 'Текущий текст диссертации']);
    assert.deepEqual(prepareItems('/statya-vak'), ['Требования журнала к рукописи', 'Текст статьи или черновик', 'Список литературы']);
    assert.deepEqual(prepareItems('/students'), ['Методические указания кафедры', 'Задание на выпускную работу', 'Текущий текст работы']);
    assert.deepEqual(prepareItems('/business'), ['Техническое задание', 'Календарный план', 'Требования к отчёту']);
    assert.deepEqual(prepareItems('/'), ['Описание задачи', 'Имеющиеся материалы по задаче', 'Требования к результату']);
  });

  it('витрина в подпапке и косая черта в конце; неизвестная страница — консультирование', () => {
    assert.deepEqual(prepareItems('/Scientific-Consulting-Service_Web/main/'), titles('dissertation'));
    assert.deepEqual(prepareItems('/Scientific-Consulting-Service_Web/'), titles('consulting'));
    assert.deepEqual(prepareItems('/offer'), titles('consulting'));
  });
});
