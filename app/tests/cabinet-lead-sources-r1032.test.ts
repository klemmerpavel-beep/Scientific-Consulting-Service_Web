/**
 * Кабинет понимает страницы-источники (решение Р-1032; аудит конверсии
 * 29.11.2026, пункт 2.2 в части страницы и места формы).
 *
 * С Р-1046 у одиннадцати посадочных, «Контактов» и «Инструментов» своя
 * форма, и источником заявки пишется сама страница. Кабинет берёт названия
 * из общего перечня `lib/lead-sources.ts`, отбирает заявки по каждой
 * странице, называет место формы «Окно заявки», а воронка «Рекламы»
 * считает направление суммой его страниц — иначе с запуска Директа
 * 07.12.2026 заявки пяти групп, ведущих на посадочные, выпали бы из неё.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { directionFunnels, directionSources } from '../src/lib/cabinet/ads/funnel.ts';
import { DIRECTION_SOURCES } from '../src/lib/cabinet/ads/registry.ts';
import { LEAD_FORM_LABEL, LEAD_SOURCE_LABEL, leadFormLabel, leadSourceLabel, leadStatusLabel } from '../src/lib/cabinet/lead-labels.ts';
import { LEAD_SOURCES, leadSourceName } from '../src/lib/lead-sources.ts';

const APP = path.join(import.meta.dirname, '..');
const read = (...parts: string[]) => readFileSync(path.join(APP, ...parts), 'utf8');

describe('названия страниц-источников в кабинете (Р-1032)', () => {
  it('девятнадцать значений: восемнадцать страниц общего перечня и кабинет', () => {
    const codes = Object.keys(LEAD_SOURCE_LABEL);
    assert.equal(codes.length, 19);
    assert.deepEqual(codes, [...LEAD_SOURCES.map((source) => source.code), 'cabinet']);
    for (const source of LEAD_SOURCES) assert.equal(leadSourceLabel(source.code), leadSourceName(source.code), source.code);
    assert.equal(leadSourceLabel('cabinet'), 'Из кабинета');
  });

  it('главная — «Главная», а не «Посадочная»; разводящие названы как прежде', () => {
    assert.equal(leadSourceLabel('landing'), 'Главная');
    assert.ok(!Object.values(LEAD_SOURCE_LABEL).includes('Посадочная'));
    assert.deepEqual(
      ['postgrad', 'students', 'business'].map(leadSourceLabel),
      ['Аспирантам', 'Студентам', 'Компаниям'],
    );
    assert.equal(leadSourceLabel('zashchita-diploma'), 'Защита диплома');
  });

  it('неизвестная страница показывается кодом, в том числе имя свойства объекта', () => {
    for (const code of ['landing-x', 'toString', 'constructor', '__proto__']) {
      assert.equal(leadSourceLabel(code), code);
      assert.equal(leadFormLabel(code), code);
      assert.equal(leadStatusLabel(code), code);
    }
  });

  it('место формы `dialog` — «Окно заявки»; прежние места не менялись', () => {
    assert.equal(leadFormLabel('dialog'), 'Окно заявки');
    assert.deepEqual(LEAD_FORM_LABEL, {
      top: 'Первый экран',
      main: 'Основная форма',
      bottom: 'Внизу страницы',
      request: 'Основная форма',
      dialog: 'Окно заявки',
    });
  });

  it('своей таблицы названий страниц у кабинета нет — только общий перечень', () => {
    const src = read('src', 'lib', 'cabinet', 'lead-labels.ts');
    assert.match(src, /from '\.\.\/lead-sources\.ts'/u);
    assert.doesNotMatch(src, /landing: '|postgrad: '|students: '|business: '/u);
  });
});

describe('отбор «Все заявки» по странице (Р-1032)', () => {
  const page = read('src', 'app', 'cabinet', 'manage', 'leads', 'page.tsx');

  it('список страниц строится из той же таблицы, неизвестный код остаётся выбранным', () => {
    assert.match(page, /Object\.entries\(LEAD_SOURCE_LABEL\)\.map\(/u);
    assert.match(page, /!Object\.hasOwn\(LEAD_SOURCE_LABEL, filter\.source\)/u);
    assert.match(page, /страница — \$\{leadSourceLabel\(filter\.source\)\}/u);
  });
});

describe('воронка «Рекламы»: направление — сумма его страниц (Р-1032)', () => {
  it('страницы направлений — по перечню плана выпуска', () => {
    assert.deepEqual([...DIRECTION_SOURCES.students].toSorted(), [
      'magisterskaya-dissertaciya',
      'students',
      'zamechaniya-k-diplomu',
      'zashchita-diploma',
    ]);
    assert.deepEqual([...DIRECTION_SOURCES.postgrad].toSorted(), [
      'ekspertiza-dissertacii',
      'kandidatskaya-dissertaciya',
      'normokontrol',
      'postgrad',
      'predzashchita-dissertacii',
      'statya-vak',
    ]);
    assert.deepEqual(Object.keys(DIRECTION_SOURCES), ['students', 'postgrad'], 'порядок строк прежний');
    assert.equal(directionSources(DIRECTION_SOURCES).length, 10);
  });

  it('пять групп Директа (Р-1027) ведут на страницы своих направлений', () => {
    const all = directionSources(DIRECTION_SOURCES);
    for (const code of ['kandidatskaya-dissertaciya', 'statya-vak', 'normokontrol', 'magisterskaya-dissertaciya', 'zashchita-diploma']) {
      assert.ok(all.includes(code), code);
    }
  });

  it('заявки посадочных входят в строку направления; чужие и неизвестные — нет', () => {
    const from = new Date('2026-12-06T21:00:00Z');
    const to = new Date('2027-01-03T21:00:00Z');
    const baselineFrom = new Date(from.getTime() - 42 * 86_400_000);
    const at = (day: string) => new Date(`${day}T10:00:00Z`);
    const rows = [
      // До запуска: заявка с посадочной ещё записана на разводящую.
      { source: 'students', status: 'NEW', createdAt: at('2026-11-10') },
      { source: 'students', status: 'SPAM', createdAt: at('2026-11-11') },
      // Период теста.
      { source: 'students', status: 'CONSULTED', createdAt: at('2026-12-08') },
      { source: 'zashchita-diploma', status: 'NEW', createdAt: at('2026-12-09') },
      { source: 'magisterskaya-dissertaciya', status: 'CONTRACTED', createdAt: at('2026-12-10') },
      { source: 'zamechaniya-k-diplomu', status: 'SPAM', createdAt: at('2026-12-11') },
      { source: 'normokontrol', status: 'DECLINED', createdAt: at('2026-12-12') },
      { source: 'kandidatskaya-dissertaciya', status: 'NEW', createdAt: at('2026-12-12') },
      { source: 'niokr', status: 'NEW', createdAt: at('2026-12-12') },
      { source: 'landing', status: 'NEW', createdAt: at('2026-12-12') },
      { source: 'unknown-page', status: 'NEW', createdAt: at('2026-12-12') },
    ];
    const [students, postgrad] = directionFunnels(rows, DIRECTION_SOURCES, { from, to, baselineFrom });
    assert.equal(students?.direction, 'students');
    assert.deepEqual(students?.test, { total: 3, open: 1, targeted: 2, contracted: 1, declined: 0, spam: 1 });
    assert.equal(students?.baselineWeekly, 1 / 6);
    assert.equal(postgrad?.direction, 'postgrad');
    assert.deepEqual(postgrad?.test, { total: 2, open: 1, targeted: 0, contracted: 0, declined: 1, spam: 0 });
    assert.equal(postgrad?.baselineWeekly, 0);
  });

  it('экран «Рекламы» берёт выборку и строки из перечня страниц направлений', () => {
    const page = read('src', 'app', 'cabinet', 'manage', 'ads', 'page.tsx');
    assert.match(page, /funnelRows\(actor, directionSources\(DIRECTION_SOURCES\), baselineFrom, to\)/u);
    assert.match(page, /directionFunnels\(rows, DIRECTION_SOURCES,/u);
    assert.match(page, /labelOf\(DIRECTION_LABEL, row\.direction\)/u);
    assert.doesNotMatch(page, /DIRECTION_SOURCE\b/u);
  });
});
