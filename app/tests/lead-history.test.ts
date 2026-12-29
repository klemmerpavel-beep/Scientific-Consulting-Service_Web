/** Повторы заявок с одного контакта (решение Р-1089): правила без базы. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { REPEAT_DAYS, REPEAT_LIMIT, contactKey, judgeHistory, type PriorLead } from '../src/lib/lead-history.ts';
import { leadSchema } from '../src/lib/lead-schema.ts';
import { assessLead } from '../src/lib/lead-suspicion.ts';

const NOW = new Date('2027-01-12T09:00:00Z');
const prior = (status: PriorLead['status'], extra: Partial<PriorLead> & { days?: number } = {}): PriorLead => ({
  status,
  staffStatus: extra.staffStatus ?? null,
  createdAt: new Date(NOW.getTime() - (extra.days ?? 1) * 86_400_000),
});
const many = (n: number, days = 1) => Array.from({ length: n }, () => prior('NEW', { days }));

describe('один ящик — одна история', () => {
  const same = (a: string, b: string, kind = 'email') => assert.equal(contactKey(kind, a), contactKey(kind, b), `${a} / ${b}`);
  const differ = (a: string, b: string) => assert.notEqual(contactKey('email', a), contactKey('email', b), `${a} / ${b}`);

  it('регистр, метка, точки Gmail, домены и дефис Яндекса', () => {
    same('Ivanova+1@Example.org', 'ivanova@example.org');
    same('i.van.ova@gmail.com', 'ivanova@googlemail.com');
    same('anna-petrova@ya.ru', 'anna.petrova@yandex.ru');
    same('+7 900 000-00-00', '8 (900) 000 00 00', 'phone');
  });

  it('чужие ящики не сливаются', () => {
    differ('i.vanova@example.org', 'ivanova@example.org');
    differ('ivanova@mail.ru', 'ivanova@bk.ru');
    differ('anna-petrova@example.org', 'anna.petrova@example.org');
  });

  it('не контакт — нет ключа', () => {
    for (const value of ['', '+1@example.org', 'abc']) assert.equal(contactKey('email', value), null, value);
  });
});

describe('суждение по истории', () => {
  it('первая заявка — без истории; до предела — «уже была», дальше — повторы', () => {
    assert.equal(judgeHistory([], NOW), 'none');
    assert.equal(judgeHistory(many(REPEAT_LIMIT - 1), NOW), 'seen');
    assert.equal(judgeHistory(many(REPEAT_LIMIT), NOW), 'repeated');
  });

  it('повторы вне окна не считаются', () => {
    assert.equal(judgeHistory(many(REPEAT_LIMIT, REPEAT_DAYS + 1), NOW), 'none');
  });

  it('спам, поставленный машиной, историей не считается', () => {
    assert.equal(judgeHistory([prior('SPAM'), prior('SPAM'), prior('SPAM'), prior('SPAM')], NOW), 'none');
  });

  it('спам от сотрудника закрывает контакт, возврат в новые — открывает', () => {
    assert.equal(judgeHistory([prior('SPAM', { staffStatus: 'SPAM', days: 100 })], NOW), 'blocked');
    assert.equal(judgeHistory([prior('NEW', { staffStatus: 'NEW' }), ...many(REPEAT_LIMIT)], NOW), 'trusted');
  });

  it('контакт в работе повторами не закрывается', () => {
    for (const status of ['IN_PROGRESS', 'AWAITING_REPLY', 'CONSULTED', 'CONTRACTED'] as const) {
      assert.equal(judgeHistory([prior(status), prior('SPAM', { staffStatus: 'SPAM' }), ...many(9)], NOW), 'trusted', status);
    }
  });
});

describe('история в оценке заявки', () => {
  const lead = leadSchema.parse({
    source: 'postgrad', contactKind: 'email', contact: 'ivanova@example.org', consent: true, elapsed: 20_000,
  });

  it('единичный повтор чист, с косвенным признаком — спам', () => {
    assert.deepEqual(assessLead(lead, 'ok', 'seen'), { level: 'clean', reason: null });
    assert.equal(assessLead(lead, 'missing', 'seen').level, 'robot');
    assert.equal(assessLead(lead, 'missing', 'none').level, 'doubt');
    assert.equal(assessLead(lead, 'missing', 'trusted').level, 'doubt');
  });

  it('отметка сотрудника и череда повторов — спам; причина не содержит контакта', () => {
    for (const history of ['blocked', 'repeated'] as const) {
      const verdict = assessLead(lead, 'ok', history);
      assert.equal(verdict.level, 'robot');
      assert.ok(!verdict.reason!.includes('ivanova'));
    }
  });

  it('ответ формы от оценки не зависит', () => {
    const route = readFileSync(path.join(import.meta.dirname, '../src/app/api/lead/route.ts'), 'utf8');
    assert.equal(route.match(/NextResponse\.json\(\{ ok: true \}\)/gu)?.length, 1);
    assert.ok(route.includes('assessLead(lead, ticket, await contactHistory(lead))'));
  });
});
