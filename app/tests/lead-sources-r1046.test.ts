/**
 * Источник заявки — страница (решение Р-1046; аудит конверсии 29.11.2026,
 * пункты 1.1 и 2.2; ответ владельца 29.11.2026). Перечень кодов и названий —
 * один модуль `lib/lead-sources.ts`: его читают схема приёма, доставка и
 * выгрузки; прежние таблицы названий в них сняты.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { LEAD_SOURCES, leadSourceCodes, leadSourceGroup, leadSourceName } from '../src/lib/lead-sources.ts';
import { leadSchema } from '../src/lib/lead-schema.ts';
import { leadMail, telegramSignal } from '../src/lib/notify.ts';

const APP = path.join(import.meta.dirname, '..');
const read = (...parts: string[]) => readFileSync(path.join(APP, ...parts), 'utf8');

/** Страницы с формой по Р-1046 и направление их формы-образца. */
const PAGES: Record<string, string> = {
  'kandidatskaya-dissertaciya': 'postgrad',
  'statya-vak': 'postgrad',
  normokontrol: 'postgrad',
  'predzashchita-dissertacii': 'postgrad',
  'ekspertiza-dissertacii': 'postgrad',
  'magisterskaya-dissertaciya': 'students',
  'zashchita-diploma': 'students',
  'zamechaniya-k-diplomu': 'students',
  niokr: 'business',
  patent: 'business',
  grant: 'business',
  contacts: 'landing',
  tools: 'landing',
  'proverka-oformleniya': 'landing',
};

const request = (source: string) => ({
  source, form: 'request', contactKind: 'email', contact: 'ivanova@example.org', consent: true,
});

describe('перечень страниц-источников (Р-1046)', () => {
  it('прежние четыре кода на месте и названы как в кабинете; к ним — 14 страниц', () => {
    assert.deepEqual(leadSourceCodes().slice(0, 4), ['landing', 'postgrad', 'students', 'business']);
    assert.deepEqual(
      ['landing', 'postgrad', 'students', 'business'].map(leadSourceName),
      ['Главная', 'Аспирантам', 'Студентам', 'Компаниям'],
    );
    assert.deepEqual(leadSourceCodes().slice(4).toSorted(), Object.keys(PAGES).toSorted());
    assert.equal(new Set(leadSourceCodes()).size, 18);
  });

  it('код новой страницы — её адрес без косой черты; направление — как у формы-образца', () => {
    for (const [code, group] of Object.entries(PAGES)) {
      const s = LEAD_SOURCES.find((x) => x.code === code)!;
      assert.equal(s.route, `/${code}`);
      assert.equal(leadSourceGroup(code), group, code);
      assert.ok(read('src', 'app', code, 'page.tsx'), `нет страницы /${code}`);
    }
    assert.equal(leadSourceGroup('nope'), undefined);
  });

  it('у каждой страницы название; неизвестный код показывается кодом, а не пустым местом', () => {
    for (const s of LEAD_SOURCES) assert.ok(s.label.trim() && (s.label as string) !== s.code, s.code);
    assert.equal(leadSourceName('cabinet-x'), 'cabinet-x');
    assert.equal(leadSourceName('toString'), 'toString');
  });

  it('схема приёма принимает каждый код перечня и отклоняет неизвестный', () => {
    for (const code of leadSourceCodes()) assert.ok(leadSchema.safeParse(request(code)).success, code);
    const bad = leadSchema.safeParse(request('landing-x'));
    assert.equal(bad.success, false);
    assert.deepEqual(bad.error!.issues.map((i) => i.path.join('.')), ['source']);
  });

  it('сигнал и письмо называют страницу из перечня', () => {
    const lead = leadSchema.parse(request('normokontrol'));
    assert.ok(telegramSignal(lead, 'id1', 7).includes('Нормоконтроль'));
    const mail = leadMail(lead, 'id1', 7);
    assert.ok(mail.text.includes('Нормоконтроль') && mail.html.includes('Нормоконтроль'));
  });

  it('своих таблиц названий у доставки и выгрузок нет — только общий перечень', () => {
    for (const file of [['src', 'lib', 'notify.ts'], ['scripts', 'export-leads.mjs'], ['scripts', 'export-reviews.mjs']]) {
      const src = read(...file);
      assert.doesNotMatch(src, /SOURCE_(?:NAMES|LABEL)\s*=|'Посадочная'|'Бизнесу'/u, file.join('/'));
      assert.match(src, /leadSourceName\(/u, file.join('/'));
    }
    assert.match(read('src', 'lib', 'lead-schema.ts'), /const SOURCES = LEAD_SOURCE_CODES;/u);
  });

  it('заявка из окна пишется с местом формы `dialog` (класс окна `pd-rq-open`)', () => {
    const src = read('src', 'lib', 'submit-lead.ts');
    assert.match(src, /form\.classList\.contains\('pd-rq-open'\) \? 'dialog' : formName/u);
    assert.match(src, /collect\(form, source, place\)/u);
  });
});
