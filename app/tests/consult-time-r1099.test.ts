/** Выбор дня и времени консультации в форме заявки (Р-1099). */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { CALL_DAYS, CALL_SLOTS, callDays, callLine } from '../src/lib/consult-time.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

describe('дни и промежутки', () => {
  it('новогодние праздники и выходные пропущены', () => {
    const days = callDays(new Date('2027-01-01T19:40:00Z'));
    assert.equal(days.length, CALL_DAYS);
    assert.deepEqual(days[0], { key: '2027-01-11', label: 'понедельник, 11 января' });
    assert.equal(days[5]!.key, '2027-01-18');
  });
  it('сегодняшний день не предлагается, день считается по Москве', () => {
    assert.equal(callDays(new Date('2027-01-12T08:00:00Z'))[0]!.key, '2027-01-13');
    assert.equal(callDays(new Date('2027-01-12T21:30:00Z'))[0]!.key, '2027-01-14');
  });
  it('промежутки покрывают часы практики', () => {
    assert.deepEqual(CALL_SLOTS, ['10:00—13:00', '13:00—16:00', '16:00—19:00']);
  });
});

describe('строка пожелания', () => {
  it('без выбора строки нет', () => {
    assert.equal(callLine(undefined, undefined), undefined);
    assert.equal(callLine('', ''), undefined);
  });
  it('день, время или оба', () => {
    assert.equal(callLine('понедельник, 11 января', '10:00—13:00'), 'Удобное время консультации: понедельник, 11 января, 10:00—13:00 по Москве.');
    assert.equal(callLine('', '10:00—13:00'), 'Удобное время консультации: любой рабочий день, 10:00—13:00 по Москве.');
    assert.equal(callLine('понедельник, 11 января', ''), 'Удобное время консультации: понедельник, 11 января, любое рабочее время.');
  });
  it('уходит в поле «Сообщение»: схема заявки прежняя', () => {
    assert.match(read('app', 'src', 'lib', 'submit-lead.ts'), /callLine\(str\('call_day'\), str\('call_slot'\)\)/u);
    assert.doesNotMatch(read('app', 'src', 'lib', 'lead-schema.ts'), /call_(day|slot)/u);
  });
});

describe('место в формах', () => {
  it('выбор стоит перед согласиями в форме раздела «#request» каждой страницы', () => {
    let total = 0;
    for (const file of readdirSync(path.join(ROOT, 'design')).filter((f) => f.endsWith('.dc.html'))) {
      const html = read('design', file);
      for (const [form] of html.matchAll(/<form[\s\S]*?<\/form>/gu)) {
        const at = form.indexOf('<consult-time>');
        if (at === -1) continue;
        total += 1;
        assert.ok(at < form.indexOf('name="consent"'), `${file}: выбор после согласия`);
      }
      const request = /<section[^>]*id="request"[\s\S]*?<\/section>/u.exec(html)?.[0];
      if (request?.includes('name="consent"') && file !== 'ExpertsPage.dc.html') {
        assert.ok(request.includes('<consult-time>'), `${file}: нет выбора времени`);
      }
    }
    assert.equal(total, 17);
  });
  it('на первом экране главной выбора нет: кнопка отправки остаётся на экране', () => {
    const hero = /<form[\s\S]*?<\/form>/u.exec(read('design', 'StartPage.dc.html'))![0];
    assert.doesNotMatch(hero, /<consult-time>/u);
  });
});
