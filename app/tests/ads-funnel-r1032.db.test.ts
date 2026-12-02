/**
 * Воронка «Рекламы» на базе: направление — сумма его страниц (Р-550,
 * Р-1032). Выборка `funnelRows` берёт заявки всех страниц направлений, без
 * отзывов, в границах периода; расчёт складывает разводящую и посадочные.
 * Заявка из окна заявки (`form: 'dialog'`, Р-1029) — обычная заявка.
 *
 * Заявки теста лежат в 2003 году: базовый уровень и период теста в другие
 * годы их не видят, и чужие заявки общей базы в расчёт теста не попадают.
 *
 * Пропускается без заданного адреса базы; запускается `npm run test:db`.
 */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { Actor } from '../src/lib/cabinet/access.ts';

process.env.SESSION_SECRET ??= 'a'.repeat(48);

const enabled = Boolean(process.env.DATABASE_URL);
const stamp = Date.now();

describe('воронка «Рекламы» по страницам направления (Р-1032)', { skip: !enabled }, async () => {
  const { prisma } = await import('../src/lib/db.ts');
  const { funnelRows } = await import('../src/lib/cabinet/ads/funnel-rows.ts');
  const { directionFunnels, directionSources } = await import('../src/lib/cabinet/ads/funnel.ts');
  const { DIRECTION_SOURCES } = await import('../src/lib/cabinet/ads/registry.ts');
  const { AccessDenied } = await import('../src/lib/cabinet/access.ts');

  const created: string[] = [];
  const users: string[] = [];
  const who = (id: string, role: Actor['role']): Actor => ({
    id,
    role,
    status: 'ACTIVE',
    clientProfileId: null,
    expertNdaSignedAt: null,
  });
  let head: Actor;
  let manager: Actor;

  const baselineFrom = new Date('2003-02-01T00:00:00Z');
  const from = new Date('2003-03-01T00:00:00Z');
  const to = new Date('2003-04-01T00:00:00Z');

  before(async () => {
    const [headUser, managerUser] = await Promise.all([
      prisma.user.create({ data: { email: `af-head-${stamp}@example.org`, fullName: 'Руководитель Воронки', role: 'HEAD' } }),
      prisma.user.create({ data: { email: `af-mgr-${stamp}@example.org`, fullName: 'Менеджер Воронки', role: 'MANAGER' } }),
    ]);
    head = who(headUser.id, 'HEAD');
    manager = who(managerUser.id, 'MANAGER');
    users.push(headUser.id, managerUser.id);

    const lead = (source: string, day: string, extra: Record<string, unknown> = {}) =>
      prisma.lead.create({
        data: {
          source,
          name: `Заявитель ${source} ${stamp}`,
          contactKind: 'email',
          contact: `af-${source}-${stamp}@example.org`,
          form: 'request',
          consentGiven: true,
          consentVersion: '2026-08-21',
          createdAt: new Date(`${day}T09:00:00Z`),
          ...extra,
        },
      });
    const rows = await Promise.all([
      lead('students', '2003-02-10'),
      lead('students', '2003-03-05', { status: 'CONSULTED' }),
      lead('zashchita-diploma', '2003-03-06', { form: 'dialog' }),
      lead('magisterskaya-dissertaciya', '2003-03-07', { status: 'CONTRACTED' }),
      lead('zamechaniya-k-diplomu', '2003-03-08', { form: 'review' }),
      lead('statya-vak', '2003-03-09'),
      lead('normokontrol', '2003-02-20', { status: 'SPAM' }),
      lead('niokr', '2003-03-10'),
      lead('landing', '2003-03-11'),
      lead('students', '2003-04-02'),
    ]);
    created.push(...rows.map((row) => row.id));
  });

  after(async () => {
    await prisma.lead.deleteMany({ where: { id: { in: created } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it('выборка — страницы направлений без отзывов, чужих направлений и заявок вне периода', async () => {
    const rows = await funnelRows(head, directionSources(DIRECTION_SOURCES), baselineFrom, to);
    assert.deepEqual(
      rows.map((row) => row.source),
      ['students', 'normokontrol', 'students', 'zashchita-diploma', 'magisterskaya-dissertaciya', 'statya-vak'],
    );
  });

  it('строка направления — сумма разводящей и посадочных', async () => {
    const rows = await funnelRows(head, directionSources(DIRECTION_SOURCES), baselineFrom, to);
    const [students, postgrad] = directionFunnels(rows, DIRECTION_SOURCES, { from, to, baselineFrom });
    assert.deepEqual(
      { total: students!.test.total, targeted: students!.test.targeted, contracted: students!.test.contracted },
      { total: 3, targeted: 2, contracted: 1 },
    );
    assert.equal(students!.baselineWeekly! * 4, 1, 'одна заявка за четыре недели до запуска');
    assert.equal(postgrad!.test.total, 1);
    assert.equal(postgrad!.baselineWeekly, 0, 'спам до запуска в базовый уровень не входит');
  });

  it('менеджеру выборка закрыта', async () => {
    await assert.rejects(funnelRows(manager, directionSources(DIRECTION_SOURCES), baselineFrom, to), AccessDenied);
  });
});
