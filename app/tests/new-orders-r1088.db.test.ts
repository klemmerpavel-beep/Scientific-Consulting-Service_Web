/**
 * «Внести из Excel» на настоящей базе (решение Р-1088): заводятся только
 * отмеченные новые строки, внесённая работа не меняется и не повторяется.
 *
 * Пропускается без заданного адреса базы: запускается `npm run test:db`.
 */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { Actor } from '../src/lib/cabinet/access.ts';
import { excelSerial, makeWorkbook } from './helpers/make-workbook.ts';

process.env.SESSION_SECRET ??= 'n'.repeat(48);

const enabled = Boolean(process.env.DATABASE_URL);

describe('новые заказы из Excel', { skip: !enabled }, async () => {
  const { prisma } = await import('../src/lib/db.ts');
  const { AccessDenied } = await import('../src/lib/cabinet/access.ts');
  const { applyBatch, previewBook, previewPaste } = await import('../src/lib/cabinet/import/apply.ts');
  const { loadNewOrders } = await import('../src/lib/cabinet/import/new-orders.ts');
  const { createManualOrder } = await import('../src/lib/cabinet/manual-order.ts');
  const { PASTE_COLUMNS } = await import('../src/lib/cabinet/import/paste.ts');

  const stamp = Date.now();
  const batches: string[] = [];
  const typeCode = `neworders-${stamp}`;
  let head: Actor;
  let manager: Actor;
  let typeId = '';

  const actor = (id: string, role: Actor['role']): Actor => ({
    id, role, status: 'ACTIVE', clientProfileId: null, expertNdaSignedAt: null,
  });
  const line = (name: string, cost = '150 000', date = '14.10.2026', type = 'Диссертация') =>
    `${date}\t${name} ${stamp}\t${type}\tТема\t01.06.2027\t${cost}\tв работе\t50 000`;
  const paste = async (text: string) => {
    const preview = await previewPaste(head, text);
    batches.push(preview.batchId);
    return (await loadNewOrders(head, preview.batchId))!;
  };
  const works = (name: string) =>
    prisma.project.findMany({
      where: { client: { fullName: `${name} ${stamp}` } },
      include: { contract: { include: { tranches: true } } },
    });

  before(async () => {
    const users = await Promise.all(
      (['HEAD', 'MANAGER'] as const).map((role) =>
        prisma.user.create({ data: { email: `no-${role}-${stamp}@example.org`, fullName: role, role } }),
      ),
    );
    head = actor(users[0]!.id, 'HEAD');
    manager = actor(users[1]!.id, 'MANAGER');
    await prisma.serviceType.upsert({
      where: { code: 'dissertation' },
      create: { code: 'dissertation', name: 'Диссертация' },
      update: {},
    });
    typeId = (await prisma.serviceType.create({ data: { code: typeCode, name: 'Разбор особый' } })).id;
  });

  after(async () => {
    const projects = await prisma.project.findMany({
      where: { client: { fullName: { contains: String(stamp) } } },
      select: { id: true },
    });
    const ids = projects.map((project) => project.id);
    await prisma.importRow.deleteMany({ where: { batchId: { in: batches } } });
    await prisma.importBatch.deleteMany({ where: { id: { in: batches } } });
    await prisma.tranche.deleteMany({ where: { contract: { projectId: { in: ids } } } });
    await prisma.contract.deleteMany({ where: { projectId: { in: ids } } });
    await prisma.notificationOutbox.deleteMany({ where: { projectId: { in: ids } } });
    await prisma.projectEvent.deleteMany({ where: { projectId: { in: ids } } });
    await prisma.auditEvent.deleteMany({ where: { actorId: { in: [head.id, manager.id] } } });
    await prisma.project.deleteMany({ where: { id: { in: ids } } });
    await prisma.clientProfile.deleteMany({ where: { fullName: { contains: String(stamp) } } });
    await prisma.serviceType.delete({ where: { id: typeId } });
    await prisma.user.deleteMany({ where: { id: { in: [head.id, manager.id] } } });
    await prisma.$disconnect();
  });

  it('заводится только отмеченная строка — с договором и остатком', async () => {
    const view = await paste([line('Первый'), line('Второй', '90 000')].join('\n'));
    assert.equal(view.fresh.length, 2);
    assert.equal((await works('Первый')).length, 0, 'предпросмотр работ не заводит');
    const report = await applyBatch(head, view.batch.batchId, { managerId: manager.id, onlyNewRows: [1] });
    assert.equal(report.created, 1);
    const [work] = await works('Первый');
    assert.equal(work!.managerId, manager.id);
    assert.equal(work!.contract!.totalAmount, 15_000_000n);
    assert.deepEqual(work!.contract!.tranches.map((t) => t.amount).sort(), [10_000_000n, 5_000_000n]);
    assert.equal((await works('Второй')).length, 0);
  });

  it('повторная вставка и файл с той же строкой второй работы не заводят и суммы не меняют', async () => {
    const again = await paste([line('Первый', '170 000'), line('Второй', '90 000')].join('\n'));
    assert.deepEqual(again.fresh.map(({ row }) => row.rowNumber), [2]);
    assert.equal(again.differs.length, 1);
    // Номер внесённой строки, подставленный в форму, работу не переписывает.
    const report = await applyBatch(head, again.batch.batchId, { managerId: head.id, onlyNewRows: [1, 2] });
    assert.deepEqual([report.created, report.updated], [1, 0]);
    const [work, ...more] = await works('Первый');
    assert.equal(more.length, 0);
    assert.equal(work!.contract!.totalAmount, 15_000_000n);

    const file = await previewBook(head, {
      fileName: 'книга.xlsx',
      bytes: makeWorkbook([
        [...PASTE_COLUMNS],
        [excelSerial('2026-10-14'), `Первый ${stamp}`, 'Диссертация', 'Тема', excelSerial('2027-06-01'), '150000', 'в работе', '50000'],
      ]),
    });
    batches.push(file.batchId);
    assert.deepEqual(file.rows.map((row) => row.action), ['SKIP']);
  });

  it('другой заказчик того же дня и суммы — новый заказ', async () => {
    const view = await paste(line('Третий'));
    assert.equal(view.fresh.length, 1);
    const report = await applyBatch(head, view.batch.batchId, { managerId: head.id, onlyNewRows: [1] });
    assert.equal(report.created, 1, 'фиксация помнит, что вставлена часть книги');
  });

  it('заказ, набранный в кабинете вручную, назван в строке похожим', async () => {
    const order = await createManualOrder(head, {
      customer: `Ручной ${stamp}`, serviceTypeId: typeId, title: '', orderedOn: new Date('2026-10-14T00:00:00Z'),
    });
    const project = await prisma.project.findUniqueOrThrow({ where: { id: order.projectId } });
    assert.equal(project.title, 'Разбор особый', 'без названия — имя типа');
    const view = await paste(line('Ручной'));
    assert.deepEqual(view.fresh[0]!.similar, [order.code]);
  });

  it('новый заказ постоянного клиента по прежней цене похожим не считается', async () => {
    const view = await paste(line('Первый', '150 000', '20.12.2026'));
    assert.deepEqual(view.fresh[0]!.similar, []);
    const near = await paste(line('Первый', '150 000', '20.10.2026'));
    assert.equal(near.fresh[0]!.similar.length, 1);
  });

  it('незнакомый тип заводится с выбранной позицией; оплата без стоимости не заводится', async () => {
    const view = await paste([line('Четвёртый', '20 000', '15.10.2026', 'Ворожба'), line('Пятый', '')].join('\n'));
    assert.deepEqual(view.fresh.map(({ row }) => row.typeCode), [null]);
    assert.match(view.held[0]!.reason, /нет стоимости/u);
    await applyBatch(head, view.batch.batchId, { managerId: head.id, onlyNewRows: [1], typeOverrides: { Ворожба: typeId } });
    assert.equal((await works('Четвёртый'))[0]!.serviceTypeId, typeId);
  });

  it('менеджеру вставка закрыта, чужой номер строки — отказ', async () => {
    await assert.rejects(previewPaste(manager, line('Шестой')), AccessDenied);
    const view = await paste(line('Шестой'));
    await assert.rejects(loadNewOrders(manager, view.batch.batchId), AccessDenied);
    await assert.rejects(applyBatch(head, view.batch.batchId, { managerId: head.id, onlyNewRows: [9] }), /отмеченных строк/u);
  });
});
