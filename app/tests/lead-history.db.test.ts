/**
 * История контакта на настоящей базе (решение Р-1089): отбор строк,
 * отметки сотрудника из журнала, клиент с кабинетом.
 *
 * Пропускается без заданного адреса базы; запускается `npm run test:db`.
 */

import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

process.env.SESSION_SECRET ??= 'r'.repeat(48);

const enabled = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe('история контакта', { skip: !enabled }, async () => {
  const { prisma } = await import('../src/lib/db.ts');
  const { contactHistory } = await import('../src/lib/lead-history-read.ts');
  const { setLeadStatus } = await import('../src/lib/cabinet/lead-work.ts');

  const leadIds: string[] = [];
  const userIds: string[] = [];
  const add = async (contact: string, data: Record<string, unknown> = {}) => {
    const row = await prisma.lead.create({
      data: {
        source: 'postgrad', form: 'request', contactKind: 'email', contact,
        consentGiven: true, consentVersion: 'test', ...data,
      } as never,
    });
    leadIds.push(row.id);
    return row.id;
  };
  const ask = (contact: string, contactKind = 'email', form = 'request') => contactHistory({ form, contactKind, contact });
  const head = async () => {
    const row = await prisma.user.create({
      data: { email: `lh-head-${stamp}-${userIds.length}@example.org`, fullName: 'Руководитель', role: 'HEAD' },
    });
    userIds.push(row.id);
    return { id: row.id, role: 'HEAD' as const, status: 'ACTIVE' as const, clientProfileId: null, expertNdaSignedAt: null };
  };

  after(async () => {
    await prisma.auditEvent.deleteMany({ where: { objectType: 'Lead', objectId: { in: leadIds } } });
    await prisma.lead.deleteMany({ where: { id: { in: leadIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it('четвёртая неразобранная заявка с ящика — повтор, как бы адрес ни писали', async () => {
    const at = `lh${stamp}`;
    assert.equal(await ask(`${at}@gmail.com`), 'none');
    await add(`${at}@gmail.com`);
    assert.equal(await ask(`${at.toUpperCase()}+x@Gmail.com`), 'seen');
    await add(`l.${at.slice(1)}@googlemail.com`);
    await add(`${at}+promo@gmail.com`);
    assert.equal(await ask(`${at}@gmail.com`), 'repeated');
    assert.equal(await ask(`${at}0@gmail.com`), 'none', 'соседний ящик');
    assert.equal(await ask(`${at}@gmail.com`, 'email', 'review'), 'none', 'отзыв');
  });

  it('отметка «Спам» от сотрудника закрывает контакт, снятие — открывает', async () => {
    const actor = await head();
    const contact = `lh-block-${stamp}@example.org`;
    const id = await add(contact);
    await setLeadStatus(actor, id, 'SPAM');
    assert.equal(await ask(contact), 'blocked');
    await setLeadStatus(actor, id, 'NEW');
    assert.equal(await ask(contact), 'trusted');
  });

  it('спам, поставленный при приёме, следующую заявку не топит', async () => {
    const contact = `lh-auto-${stamp}@example.org`;
    for (let i = 0; i < 4; i += 1) await add(contact, { status: 'SPAM' });
    assert.equal(await ask(contact), 'none');
  });

  it('клиенту с кабинетом повторы не считаются', async () => {
    const contact = `lh-client-${stamp}@example.org`;
    const user = await prisma.user.create({ data: { email: contact, fullName: 'Клиент', role: 'CLIENT' } });
    userIds.push(user.id);
    for (let i = 0; i < 4; i += 1) await add(contact);
    assert.equal(await ask(contact), 'trusted');
  });

  it('телефон сверяется по десяти цифрам', async () => {
    const digits = `9${String(stamp).slice(-9)}`;
    await add(`+7 ${digits.slice(0, 3)} ${digits.slice(3)}`, { contactKind: 'phone' });
    assert.equal(await ask(`8${digits}`, 'phone'), 'seen');
  });
});
