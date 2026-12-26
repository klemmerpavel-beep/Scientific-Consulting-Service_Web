/**
 * Защита формы заявок от роботов (решение Р-1085): метка формы, выданная
 * сервером, и адреса из случайных букв. Один косвенный признак — пометка,
 * а не спам; два — спам.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { leadSchema } from '../src/lib/lead-schema.ts';
import { assessLead, looksRandomAddress } from '../src/lib/lead-suspicion.ts';
import { LeadTickets, TICKET_MIN_AGE_MS, TICKET_TTL_MS, ticketKey } from '../src/lib/lead-ticket.ts';
import { leadMail, telegramSignal } from '../src/lib/notify.ts';

const APP = path.join(import.meta.dirname, '..');
const read = (file: string) => readFileSync(path.join(APP, file), 'utf8');
const KEY = ticketKey('k'.repeat(48));
const T0 = Date.UTC(2027, 0, 12, 9);
const HUMAN = T0 + 20_000;

const lead = (extra: Record<string, unknown> = {}) => leadSchema.parse({
  source: 'postgrad',
  contactKind: 'email',
  contact: 'ivanova@example.org',
  consent: true,
  elapsed: 20_000,
  ...extra,
});
const RANDOM = 'qxzvbkjwtrfh@example.org';

describe('метка формы', () => {
  it('годна один раз', () => {
    const tickets = new LeadTickets(KEY);
    const ticket = tickets.issue(T0);
    assert.equal(tickets.redeem(ticket, HUMAN), 'ok');
    assert.equal(tickets.redeem(ticket, HUMAN + 1), 'reused');
  });

  it('заявка не записалась — метка возвращается', () => {
    const tickets = new LeadTickets(KEY);
    const ticket = tickets.issue(T0);
    tickets.redeem(ticket, HUMAN);
    tickets.release(ticket);
    assert.equal(tickets.redeem(ticket, HUMAN), 'ok');
  });

  it('границы срока: рано, вовремя, поздно', () => {
    const tickets = new LeadTickets(KEY);
    const ticket = tickets.issue(T0);
    assert.equal(tickets.redeem(ticket, T0 + TICKET_MIN_AGE_MS - 1), 'early');
    assert.equal(tickets.redeem(ticket, T0 + TICKET_TTL_MS + 1), 'expired');
    assert.equal(tickets.redeem(ticket, T0 + TICKET_MIN_AGE_MS), 'ok');
  });

  it('подделка, чужой ключ и сдвинутое время отклоняются', () => {
    const tickets = new LeadTickets(KEY);
    const [time, nonce, sign] = tickets.issue(T0).split('.') as [string, string, string];
    assert.equal(tickets.redeem('', HUMAN), 'missing');
    assert.equal(tickets.redeem('что угодно', HUMAN), 'forged');
    assert.equal(tickets.redeem(`${(T0 - 60_000).toString(36)}.${nonce}.${sign}`, HUMAN), 'forged');
    assert.equal(tickets.redeem(`${time}.${nonce}.${'A'.repeat(43)}`, HUMAN), 'forged');
    assert.equal(new LeadTickets(ticketKey('z'.repeat(48))).redeem(`${time}.${nonce}.${sign}`, HUMAN), 'forged');
  });

  it('переживает перезапуск при том же секрете; без секрета приём работает', () => {
    const ticket = new LeadTickets(ticketKey('k'.repeat(48))).issue(T0);
    assert.equal(new LeadTickets(KEY).redeem(ticket, HUMAN), 'ok');
    const bare = new LeadTickets(ticketKey(undefined));
    assert.equal(bare.redeem(bare.issue(T0), HUMAN), 'ok');
  });

  it('память о предъявленных метках ограничена', () => {
    const tickets = new LeadTickets(KEY, 2);
    const list = [0, 1, 2].map((i) => tickets.issue(T0 + i));
    for (const ticket of list) assert.equal(tickets.redeem(ticket, HUMAN), 'ok');
    assert.equal(tickets.redeem(list[2]!, HUMAN), 'reused', 'свежая метка вытеснена');
  });
});

describe('адрес из случайных букв', () => {
  it('случайный набор узнаётся', () => {
    for (const local of ['qxzvbkjwtrfh', 'bvqkxjwpzmhg', 'wqpzkvxjgfbd']) {
      assert.equal(looksRandomAddress(`${local}@example.org`), true, local);
    }
  });

  it('фамилии, имена и слова — нет, в том числе трудные', () => {
    for (const local of [
      'konstantinova', 'mkrtchyanartur', 'krzhizhanovskiy', 'dzerzhinskaya', 'mstislavskiy', 'shcherbakova',
      'mvpetrovskaya', 'rozhdestvenskaya', 'dzhugashvili', 'akhmetzyanov', 'goldshteynalex', 'vzdornovpavel',
      'xenyakuznecova', 'jekaterinazhuk', 'aspirantmgu', 'dissertation', 'psychologystudent', 'networkadmin',
    ]) assert.equal(looksRandomAddress(`${local}@example.org`), false, local);
  });

  it('короткое имя, цифры, точка и кириллица не судятся', () => {
    for (const contact of ['qxzvbk@example.org', 'qxzvbkjw7rfh@example.org', 'qxzvb.kjwtrfh@example.org', 'мария@почта.рф']) {
      assert.equal(looksRandomAddress(contact), false, contact);
    }
  });
});

describe('оценка заявки', () => {
  it('обычная заявка чиста', () => {
    assert.deepEqual(assessLead(lead(), 'ok'), { level: 'clean', reason: null });
  });

  it('один косвенный признак — пометка, а не спам', () => {
    for (const state of ['missing', 'forged', 'expired', 'reused'] as const) {
      assert.equal(assessLead(lead(), state).level, 'doubt', state);
    }
    assert.equal(assessLead(lead({ contact: RANDOM }), 'ok').level, 'doubt');
  });

  it('два косвенных или один прямой — спам', () => {
    const both = assessLead(lead({ contact: RANDOM }), 'missing');
    assert.equal(both.level, 'robot');
    assert.match(both.reason!, /без метки сайта; адрес почты/u);
    assert.equal(assessLead(lead(), 'early').level, 'robot');
    assert.equal(assessLead(lead({ company_website: 'x' }), 'ok').level, 'robot');
    assert.equal(assessLead(lead({ elapsed: 100 }), 'ok').level, 'robot');
  });

  it('метка любого вида заявку не отклоняет', () => {
    for (const ticket of [undefined, null, 5, {}, 'x'.repeat(900)]) {
      assert.equal(leadSchema.safeParse({ ...lead(), ticket }).success, true, String(ticket));
    }
  });
});

describe('сигнал о сомнительной заявке', () => {
  it('пометка и причина — в Telegram и в письме; у обычной их нет', () => {
    const reason = 'адрес почты похож на случайный набор букв';
    assert.ok(telegramSignal(lead(), 'id1', 7, reason).includes(`<b>Проверьте:</b> возможно, робот — ${reason}`));
    const mail = leadMail(lead(), 'id1', 7, reason);
    assert.match(mail.subject, /^Возможно, робот · Заявка/u);
    assert.ok(mail.text.includes(reason) && mail.html.includes(reason));
    assert.ok(!telegramSignal(lead(), 'id1', 7).includes('Проверьте'));
    assert.ok(!leadMail(lead(), 'id1', 7).text.includes('Проверьте'));
  });
});

describe('форма и приём', () => {
  it('форма берёт метку при входе в поле, шлёт её и меняет после отправки', () => {
    const source = read('src/lib/submit-lead.ts');
    assert.match(source, /addEventListener\('focusin'/u);
    assert.match(source, /ticket: await readyTicket\(\)/u);
    assert.match(source, /if \(res\.ok && body\?\.ok\) \{[\s\S]{0,120}?ticket = null;/u);
  });

  it('порог ожидания в форме выше серверного', () => {
    const wait = Number(/TICKET_READY_MS = (\d+)/u.exec(read('src/lib/submit-lead.ts'))![1]);
    assert.ok(wait > TICKET_MIN_AGE_MS);
  });

  it('метка гасится после разбора полей и возвращается при сбое базы', () => {
    const route = read('src/app/api/lead/route.ts');
    assert.ok(route.indexOf('redeem(') > route.indexOf('safeParse(raw)'));
    assert.match(route, /leadTickets\(\)\.release\(lead\.ticket\);/u);
  });
});
