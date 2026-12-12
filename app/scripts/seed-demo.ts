/**
 * Наполнение базы демо-кабинета для посетителей сайта (решение Р-1044).
 *
 * Демо-кабинет `/demo-cabinet/` показывает посетителю кабинет клиента.
 * Прежде он был снят с базы прототипа, где работы показательного клиента
 * взяты из обезличенного свода книги заказов (Р-141): люди вымышленные, а
 * суммы и сроки настоящие. Ответ владельца 02.12.2026 «Условные суммы»:
 * для демо — отдельное наполнение с вымышленными суммами и сроками.
 *
 * Здесь всё вымышлено: клиент, куратор, менеджер, две работы, их темы,
 * этапы, даты, номера договоров и документов, суммы. Суммы круглые и
 * сходятся: транши по этапам складываются в сумму договора, этап
 * оплачивается после приёмки. Работы — сопровождение: текст пишет автор,
 * куратор разбирает редакции и даёт замечания. Ни одна сумма и ни одна
 * дата не берутся из `scripts/data/book.json` — это проверяет
 * `demo-cabinet-r1044.test.ts`.
 *
 * База очищается целиком перед посевом, поэтому скрипт работает только с
 * базой, в имени которой есть и «artboard», и «demo».
 *
 * Запуск: DATABASE_URL=…/prodisser_demo_artboards node scripts/seed-demo.ts
 */

import { prisma } from '../src/lib/db.ts';
import { createRawToken, digest } from '../src/lib/cabinet/token.ts';
import { moscowToday } from '../src/lib/cabinet/clock.ts';
import { addWorkdays } from '../src/lib/cabinet/workdays.ts';

const DOMAIN = 'demo.example';

/** День демо: часы кабинета при съёмке стоят на нём (решение Р-205). */
const REFERENCE = Date.UTC(2026, 10, 21, 9, 0, 0);

function day(offsetDays: number): Date {
  return new Date(REFERENCE - offsetDays * 86_400_000);
}

function money(rubles: number): bigint {
  return BigInt(rubles) * 100n;
}

const TYPES = [
  ['dissertation', 'Сопровождение диссертационного исследования', 10],
  ['postgrad', 'Сопровождение поступления и обучения в аспирантуре', 20],
  ['consulting', 'Научный консалтинг и сопровождение до защиты', 30],
  ['research', 'НИР, НИОКР и отчётные материалы', 40],
  ['article', 'Научные публикации и патентные материалы', 50],
  ['diploma', 'Сопровождение выпускной квалификационной работы', 60],
] as const;

/** Сведения одного вида документа: файл в хранилище не кладётся. */
function file(key: string, name: string, size: number, contentType = 'application/pdf') {
  return {
    storageKey: `demo/${key}`,
    originalName: name,
    sizeBytes: BigInt(size),
    sha256: 'd'.repeat(64),
    contentType,
  };
}

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Платежи называются по порядку; этап, за который платёж, экран называет сам. */
const ORDINAL = ['Первый платёж', 'Второй платёж', 'Третий платёж', 'Четвёртый платёж', 'Пятый платёж'];

async function wipe() {
  // Наполнение задаёт базу целиком: снимок не зависит от прошлых прогонов.
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((row) => `"public"."${row.tablename.replace(/"/gu, '')}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

async function main() {
  const url = process.env.DATABASE_URL ?? '';
  const name = url.split('?')[0]!.split('/').at(-1) ?? '';
  if (!/artboard/iu.test(name) || !/demo/iu.test(name)) {
    throw new Error(
      'Наполнение демо-кабинета очищает базу целиком: в имени базы нужны слова «artboard» и «demo». Наполнение остановлено.',
    );
  }
  await wipe();

  // ── Справочники ─────────────────────────────────────────────────────────
  const typeIds = new Map<string, string>();
  for (const [code, title, sortOrder] of TYPES) {
    const type = await prisma.serviceType.create({ data: { code, name: title, sortOrder } });
    typeIds.set(code, type.id);
  }

  // ── Люди ────────────────────────────────────────────────────────────────
  // Клиенту руководитель и менеджер видны как «Менеджер» без ФИО, куратор —
  // регалиями без имени; ФИО сотрудников здесь нужны только базе.
  const manager = await prisma.user.create({
    data: { email: `manager@${DOMAIN}`, fullName: 'Лаврова Дарья Михайловна', role: 'MANAGER' },
  });
  const curator = await prisma.user.create({
    data: { email: `curator@${DOMAIN}`, fullName: 'Воронцов Игорь Степанович', role: 'EXPERT' },
  });
  await prisma.expertProfile.create({
    data: {
      userId: curator.id,
      degree: 'к.э.н.',
      academicTitle: 'доцент',
      specialization: 'региональная и отраслевая экономика',
      specialtyCode: '5.2.3',
      position: 'доцент кафедры экономики',
      university: 'Вымышленный экономический университет',
      ndaSignedAt: day(700),
      experienceYears: 14,
      pubK1: 2,
      pubK2: 5,
      pubK3: 3,
      pubRsci: 4,
      pubIntl: 1,
      pubCheckedOn: new Date(Date.UTC(2026, 9, 12)),
    },
  });

  const client = await prisma.user.create({
    data: {
      email: `client@${DOMAIN}`,
      fullName: 'Ильина Мария Александровна',
      role: 'CLIENT',
      consentAcceptedAt: day(160),
      consentVersion: '2026-08-21',
    },
  });
  const profile = await prisma.clientProfile.create({
    data: {
      userId: client.id,
      fullName: client.fullName,
      normalizedName: client.fullName.toLowerCase(),
      phone: '+7 900 000-00-00',
      email: client.email,
      university: 'Вымышленный государственный университет',
      speciality: '5.2.3',
    },
  });
  await prisma.contactChannel.createMany({
    data: [
      { userId: client.id, kind: 'PHONE_CALL', value: '+7 900 000-00-00', note: 'Удобно после 17:00', preferred: true },
      { userId: client.id, kind: 'EMAIL', preferred: false },
    ],
  });

  // Завершённые работы куратора у других клиентов — без договоров и сумм:
  // в профиле куратора клиент видит их число, а не «пока нет».
  const others = await prisma.clientProfile.create({
    data: { fullName: 'Прочие клиенты демо', normalizedName: 'прочие клиенты демо' },
  });
  for (let index = 0; index < 11; index += 1) {
    await prisma.project.create({
      data: {
        code: `PD-2025-${String(201 + index).padStart(3, '0')}`,
        clientId: others.id,
        serviceTypeId: typeIds.get(index % 2 === 0 ? 'dissertation' : 'article')!,
        title: index % 2 === 0 ? TYPES[0][1] : TYPES[4][1],
        managerId: manager.id,
        expertId: curator.id,
        status: 'COMPLETED',
        source: 'WEB',
        startedOn: day(900 - index * 40),
        dueOn: day(700 - index * 40),
        closedOn: day(700 - index * 40),
        firstClosedOn: day(700 - index * 40),
      },
    });
  }

  // ── Работа 1: сопровождение кандидатской диссертации ────────────────────
  // Пять этапов по 95 000 ₽, договор — 475 000 ₽. Два этапа приняты и
  // оплачены; третий — на согласовании у клиента; к четвёртому нужны
  // данные клиента.
  const STAGE_PRICE = 95_000;
  const thesis = await prisma.project.create({
    data: {
      code: 'PD-2026-118',
      clientId: profile.id,
      serviceTypeId: typeIds.get('dissertation')!,
      title: TYPES[0][1],
      topic: 'Инвестиционная привлекательность малых городов: модели оценки и сравнения',
      summary:
        'Сопровождение кандидатской диссертации, которую вы пишете сами: план исследования, разбор каждой редакции с замечаниями куратора, апробация результатов и подготовка к предзащите.',
      managerId: manager.id,
      expertId: curator.id,
      expertRole: 'SUBJECT_EXPERT',
      status: 'ACTIVE',
      source: 'WEB',
      startedOn: day(150),
      dueOn: new Date(Date.UTC(2027, 3, 30, 9)),
    },
  });

  const approvalSentAt = day(1);
  const approvalDueOn = addWorkdays(moscowToday(approvalSentAt), 5, new Map());
  const thesisStages = [
    {
      title: 'План исследования',
      state: 'DONE' as const,
      dueOn: day(118),
      startedAt: day(150),
      completedAt: day(121),
      summary: 'Предмет, объект и границы исследования, рабочие гипотезы и календарный план с контрольными точками.',
    },
    {
      title: 'Обзор литературы и методика',
      state: 'DONE' as const,
      dueOn: day(66),
      startedAt: day(121),
      completedAt: day(68),
      summary: 'Вы готовите обзор источников и описание методики; куратор разбирает редакцию и проверяет обоснование выбранных показателей.',
    },
    {
      title: 'Глава 2: расчётная часть',
      state: 'IN_APPROVAL' as const,
      dueOn: day(-4),
      startedAt: day(68),
      completedAt: null,
      summary: 'Ваша редакция главы 2 с расчётом индекса привлекательности; куратор проверяет расчёты и выводы и даёт замечания.',
      outcome:
        'Куратор разобрал исправленную редакцию главы 2: замечания к расчёту индекса учтены, выводы следуют из данных. ' +
        'Дальше — апробация: доклад на конференции и статья.',
    },
    {
      title: 'Апробация: доклад и статья',
      state: 'AWAITING_CLIENT' as const,
      dueOn: day(-45),
      startedAt: day(6),
      completedAt: null,
      summary: 'Для доклада нужны ваши тезисы и выбор конференции из перечня, который прислал куратор.',
    },
    {
      title: 'Подготовка к предзащите',
      state: 'NOT_STARTED' as const,
      dueOn: new Date(Date.UTC(2027, 2, 31, 9)),
      startedAt: null,
      completedAt: null,
      summary: 'Сборка работы целиком, доклад и раздаточные материалы, разбор вопросов к предзащите на кафедре.',
    },
  ];
  const thesisStageIds: string[] = [];
  for (const [position, stage] of thesisStages.entries()) {
    const created = await prisma.stage.create({
      data: {
        projectId: thesis.id,
        position: position + 1,
        title: stage.title,
        summary: stage.summary,
        state: stage.state,
        dueOn: stage.dueOn,
        startedAt: stage.startedAt,
        completedAt: stage.completedAt,
        awaitingClientSince: stage.state === 'AWAITING_CLIENT' ? day(6) : null,
        outcome: 'outcome' in stage ? stage.outcome : null,
        approvalSentAt: stage.state === 'IN_APPROVAL' ? approvalSentAt : null,
        approvalDueOn: stage.state === 'IN_APPROVAL' ? approvalDueOn : null,
      },
    });
    thesisStageIds.push(created.id);
  }

  const thesisContract = await prisma.contract.create({
    data: { projectId: thesis.id, number: 'Д-2026/118', signedOn: day(150), totalAmount: money(STAGE_PRICE * 5) },
  });
  // Этап оплачивается после приёмки: два принятых — оплачены, остальные
  // запланированы на неделю после срока этапа.
  const thesisPaidOn = [day(117), day(64)];
  const thesisTranches: string[] = [];
  for (const [index, stage] of thesisStages.entries()) {
    const paid = index < 2;
    const planned = stage.state === 'IN_APPROVAL' ? new Date(approvalDueOn.getTime() + 7 * 86_400_000) : new Date(stage.dueOn.getTime() + 7 * 86_400_000);
    const tranche = await prisma.tranche.create({
      data: {
        contractId: thesisContract.id,
        title: ORDINAL[index]!,
        amount: money(STAGE_PRICE),
        status: paid ? 'PAID' : 'PLANNED',
        paidOn: paid ? thesisPaidOn[index] : null,
        plannedDate: paid ? null : planned,
        stageId: thesisStageIds[index],
      },
    });
    thesisTranches.push(tranche.id);
  }

  const documents = [
    { kind: 'CONTRACT' as const, contractId: thesisContract.id, trancheId: null, title: '№ Д-2026/118 на сопровождение диссертационного исследования', at: day(150), key: 'thesis/contract', name: 'Договор Д-2026-118.pdf', size: 312_000 },
    { kind: 'INVOICE' as const, contractId: null, trancheId: thesisTranches[0]!, title: '№ 61 за этап 1', at: day(121), key: 'thesis/invoice-1', name: 'Счёт 61.pdf', size: 84_000 },
    { kind: 'ACT' as const, contractId: null, trancheId: thesisTranches[0]!, title: '№ 61 о приёмке этапа 1', at: day(117), key: 'thesis/act-1', name: 'Акт 61.pdf', size: 92_000 },
    { kind: 'INVOICE' as const, contractId: null, trancheId: thesisTranches[1]!, title: '№ 87 за этап 2', at: day(68), key: 'thesis/invoice-2', name: 'Счёт 87.pdf', size: 84_000 },
    { kind: 'ACT' as const, contractId: null, trancheId: thesisTranches[1]!, title: '№ 87 о приёмке этапа 2', at: day(64), key: 'thesis/act-2', name: 'Акт 87.pdf', size: 92_000 },
  ];
  for (const document of documents) {
    await prisma.material.create({
      data: {
        kind: document.kind,
        projectId: thesis.id,
        contractId: document.contractId,
        trancheId: document.trancheId,
        title: document.title,
        createdById: manager.id,
        createdAt: document.at,
        versions: { create: { number: 1, ...file(document.key, document.name, document.size), uploadedById: manager.id, uploadedAt: document.at } },
      },
    });
  }

  // Материалы: редакции пишет автор, куратор возвращает их с замечаниями.
  const plan = await prisma.material.create({
    data: {
      projectId: thesis.id,
      stageId: thesisStageIds[0],
      title: 'План исследования',
      createdById: client.id,
      createdAt: day(140),
      versions: {
        create: [
          { number: 1, ...file('thesis/plan-v1', 'План исследования.docx', 64_000, DOCX), uploadedById: client.id, uploadedAt: day(140) },
          { number: 2, ...file('thesis/plan-v2', 'План исследования, замечания куратора.docx', 71_000, DOCX), uploadedById: curator.id, uploadedAt: day(133) },
          { number: 3, ...file('thesis/plan-v3', 'План исследования, итоговая редакция.docx', 69_000, DOCX), uploadedById: client.id, uploadedAt: day(124) },
        ],
      },
    },
  });
  await prisma.material.create({
    data: {
      projectId: thesis.id,
      stageId: thesisStageIds[1],
      title: 'Глава 1: обзор литературы и методика',
      createdById: client.id,
      createdAt: day(95),
      versions: {
        create: [
          { number: 1, ...file('thesis/ch1-v1', 'Глава 1.docx', 248_000, DOCX), uploadedById: client.id, uploadedAt: day(95) },
          { number: 2, ...file('thesis/ch1-v2', 'Глава 1, замечания куратора.docx', 256_000, DOCX), uploadedById: curator.id, uploadedAt: day(84) },
          { number: 3, ...file('thesis/ch1-v3', 'Глава 1, исправленная.docx', 262_000, DOCX), uploadedById: client.id, uploadedAt: day(72) },
        ],
      },
    },
  });
  const chapter = await prisma.material.create({
    data: {
      projectId: thesis.id,
      stageId: thesisStageIds[2],
      title: 'Глава 2: расчётная часть',
      createdById: client.id,
      createdAt: day(30),
      versions: {
        create: [
          { number: 1, ...file('thesis/ch2-v1', 'Глава 2.docx', 214_000, DOCX), uploadedById: client.id, uploadedAt: day(30) },
          { number: 2, ...file('thesis/ch2-v2', 'Глава 2, замечания куратора.docx', 221_000, DOCX), uploadedById: curator.id, uploadedAt: day(19) },
          { number: 3, ...file('thesis/ch2-v3', 'Глава 2, исправленная.docx', 226_000, DOCX), uploadedById: client.id, uploadedAt: day(8) },
        ],
      },
    },
    include: { versions: { select: { id: true, number: true } } },
  });
  const reviewed = chapter.versions.find((version) => version.number === 2)!;
  await prisma.versionComment.createMany({
    data: [
      {
        versionId: reviewed.id,
        authorId: curator.id,
        body: 'В п. 2.2 веса показателей стоит обосновать ссылкой на методику из главы 1 — сейчас они приведены без источника.',
        moderationStatus: 'PUBLISHED',
        createdAt: day(19),
        publishedAt: day(18),
      },
      {
        versionId: reviewed.id,
        authorId: manager.id,
        body: 'Куратор оставил замечания в файле. Исправленную редакцию приложите сюда же, следующей версией.',
        moderationStatus: 'PUBLISHED',
        createdAt: day(18),
        publishedAt: day(18),
      },
    ],
  });

  await prisma.message.createMany({
    data: [
      {
        projectId: thesis.id,
        authorId: manager.id,
        body: 'Добрый день! Куратор вернул главу 2 с замечаниями — они в файле и в комментариях к версии.',
        createdAt: day(18),
        readAt: day(18),
      },
      {
        projectId: thesis.id,
        authorId: client.id,
        body: 'Спасибо, исправила расчёт и приложила новую редакцию. Конференцию выберу до конца недели.',
        createdAt: day(8),
        readAt: day(8),
      },
      {
        projectId: thesis.id,
        authorId: manager.id,
        body: 'Этап «Глава 2: расчётная часть» передан вам на согласование. Если есть вопросы к итогу — пишите здесь.',
        createdAt: day(1),
      },
    ],
  });

  await prisma.projectEvent.createMany({
    data: [
      { projectId: thesis.id, actorId: manager.id, kind: 'PROJECT_CREATED', payload: { code: 'demo' }, createdAt: day(150) },
      { projectId: thesis.id, actorId: client.id, kind: 'VERSION_UPLOADED', payload: { materialId: plan.id, version: 3 }, createdAt: day(124) },
      { projectId: thesis.id, actorId: manager.id, kind: 'STAGE_STATE_CHANGED', payload: { stageId: thesisStageIds[0], from: 'IN_APPROVAL', to: 'DONE' }, createdAt: day(121) },
      { projectId: thesis.id, actorId: manager.id, kind: 'STAGE_STATE_CHANGED', payload: { stageId: thesisStageIds[1], from: 'IN_APPROVAL', to: 'DONE' }, createdAt: day(68) },
      { projectId: thesis.id, actorId: curator.id, kind: 'VERSION_UPLOADED', payload: { materialId: chapter.id, version: 2 }, createdAt: day(19) },
      { projectId: thesis.id, actorId: client.id, kind: 'VERSION_UPLOADED', payload: { materialId: chapter.id, version: 3 }, createdAt: day(8) },
      { projectId: thesis.id, actorId: manager.id, kind: 'STAGE_STATE_CHANGED', payload: { stageId: thesisStageIds[3], from: 'NOT_STARTED', to: 'AWAITING_CLIENT' }, createdAt: day(6) },
      { projectId: thesis.id, actorId: manager.id, kind: 'STAGE_STATE_CHANGED', payload: { stageId: thesisStageIds[2], from: 'IN_PROGRESS', to: 'IN_APPROVAL' }, createdAt: day(1) },
    ],
  });

  // ── Работа 2: научная статья ────────────────────────────────────────────
  // Три этапа по 28 000 ₽, договор — 84 000 ₽. Первый принят и оплачен;
  // второй идёт: куратор разбирает черновик автора.
  const ARTICLE_PRICE = 28_000;
  const article = await prisma.project.create({
    data: {
      code: 'PD-2026-131',
      clientId: profile.id,
      serviceTypeId: typeIds.get('article')!,
      title: 'Научная статья в журнал из перечня ВАК',
      topic: 'Сравнение моделей оценки инвестиционной привлекательности малых городов',
      summary:
        'Сопровождение статьи по результатам главы 2: структура и выбор журнала, разбор вашего черновика с замечаниями куратора, подготовка к подаче по требованиям редакции.',
      managerId: manager.id,
      expertId: curator.id,
      expertRole: 'SCIENCE_EDITOR',
      status: 'ACTIVE',
      source: 'WEB',
      startedOn: day(41),
      dueOn: new Date(Date.UTC(2027, 0, 29, 9)),
    },
  });
  const articleStages = [
    { title: 'Структура статьи и выбор журнала', state: 'DONE' as const, dueOn: day(22), startedAt: day(41), completedAt: day(24), summary: 'План статьи, аннотация и три журнала из перечня ВАК с требованиями редакций.' },
    { title: 'Черновик автора: разбор и замечания', state: 'IN_PROGRESS' as const, dueOn: day(-12), startedAt: day(24), completedAt: null, summary: 'Вы готовите черновик статьи; куратор разбирает его и даёт замечания по структуре, расчётам и выводам.' },
    { title: 'Подготовка к подаче в журнал', state: 'NOT_STARTED' as const, dueOn: new Date(Date.UTC(2027, 0, 22, 9)), startedAt: null, completedAt: null, summary: 'Оформление по требованиям журнала, список литературы, сопроводительное письмо.' },
  ];
  const articleStageIds: string[] = [];
  for (const [position, stage] of articleStages.entries()) {
    const created = await prisma.stage.create({
      data: {
        projectId: article.id,
        position: position + 1,
        title: stage.title,
        summary: stage.summary,
        state: stage.state,
        dueOn: stage.dueOn,
        startedAt: stage.startedAt,
        completedAt: stage.completedAt,
      },
    });
    articleStageIds.push(created.id);
  }
  const articleContract = await prisma.contract.create({
    data: { projectId: article.id, number: 'Д-2026/131', signedOn: day(41), totalAmount: money(ARTICLE_PRICE * 3) },
  });
  for (const [index, stage] of articleStages.entries()) {
    const paid = index === 0;
    const tranche = await prisma.tranche.create({
      data: {
        contractId: articleContract.id,
        title: ORDINAL[index]!,
        amount: money(ARTICLE_PRICE),
        status: paid ? 'PAID' : 'PLANNED',
        paidOn: paid ? day(21) : null,
        plannedDate: paid ? null : new Date(stage.dueOn.getTime() + 7 * 86_400_000),
        stageId: articleStageIds[index],
      },
    });
    if (paid) {
      await prisma.material.create({
        data: {
          kind: 'ACT',
          projectId: article.id,
          trancheId: tranche.id,
          title: '№ 104 о приёмке этапа 1',
          createdById: manager.id,
          createdAt: day(21),
          versions: { create: { number: 1, ...file('article/act-1', 'Акт 104.pdf', 90_000), uploadedById: manager.id, uploadedAt: day(21) } },
        },
      });
    }
  }
  await prisma.material.create({
    data: {
      kind: 'CONTRACT',
      projectId: article.id,
      contractId: articleContract.id,
      title: '№ Д-2026/131 на сопровождение научной публикации',
      createdById: manager.id,
      createdAt: day(41),
      versions: { create: { number: 1, ...file('article/contract', 'Договор Д-2026-131.pdf', 286_000), uploadedById: manager.id, uploadedAt: day(41) } },
    },
  });
  const outline = await prisma.material.create({
    data: {
      projectId: article.id,
      stageId: articleStageIds[0],
      title: 'Структура статьи и аннотация',
      createdById: curator.id,
      createdAt: day(30),
      versions: { create: { number: 1, ...file('article/outline-v1', 'Структура статьи.docx', 48_000, DOCX), uploadedById: curator.id, uploadedAt: day(30) } },
    },
  });
  const draft = await prisma.material.create({
    data: {
      projectId: article.id,
      stageId: articleStageIds[1],
      title: 'Черновик статьи',
      createdById: client.id,
      createdAt: day(5),
      versions: { create: { number: 1, ...file('article/draft-v1', 'Черновик статьи.docx', 132_000, DOCX), uploadedById: client.id, uploadedAt: day(5) } },
    },
  });
  await prisma.message.createMany({
    data: [
      {
        projectId: article.id,
        authorId: client.id,
        body: 'Приложила черновик статьи. Объём пока больше требований журнала — подскажите, что сократить.',
        createdAt: day(5),
        readAt: day(5),
      },
      {
        projectId: article.id,
        authorId: manager.id,
        body: 'Черновик у куратора. Замечания и предложения по сокращению пришлём до 1 декабря.',
        createdAt: day(4),
      },
    ],
  });
  await prisma.projectEvent.createMany({
    data: [
      { projectId: article.id, actorId: manager.id, kind: 'PROJECT_CREATED', payload: { code: 'demo' }, createdAt: day(41) },
      { projectId: article.id, actorId: curator.id, kind: 'VERSION_UPLOADED', payload: { materialId: outline.id, version: 1 }, createdAt: day(30) },
      { projectId: article.id, actorId: manager.id, kind: 'STAGE_STATE_CHANGED', payload: { stageId: articleStageIds[0], from: 'IN_APPROVAL', to: 'DONE' }, createdAt: day(24) },
      { projectId: article.id, actorId: client.id, kind: 'VERSION_UPLOADED', payload: { materialId: draft.id, version: 1 }, createdAt: day(5) },
    ],
  });

  // Что и когда отправлено — перечень в «Настройках» клиента (П-04, Р-402).
  await prisma.notificationOutbox.createMany({
    data: [
      {
        userId: client.id,
        projectId: thesis.id,
        channel: 'EMAIL',
        eventKind: 'STAGE_IN_APPROVAL',
        subject: 'Этап «Глава 2: расчётная часть» ждёт согласования',
        body: 'Ход работы виден в кабинете.',
        dedupKey: `demo:stage-approval:${thesis.id}`,
        state: 'SENT',
        attempts: 1,
        createdAt: day(1),
        scheduledAt: day(1),
        sentAt: day(1),
      },
      {
        userId: client.id,
        projectId: article.id,
        channel: 'EMAIL',
        eventKind: 'MESSAGE_RECEIVED',
        subject: 'Новое сообщение по работе',
        body: 'Ход работы виден в кабинете.',
        dedupKey: `demo:message:${article.id}`,
        state: 'SENT',
        attempts: 1,
        createdAt: day(4),
        scheduledAt: day(4),
        sentAt: day(4),
      },
    ],
  });

  // ── Ссылка входа для снимка ─────────────────────────────────────────────
  const token = createRawToken();
  await prisma.loginToken.create({
    data: {
      selector: token.selector,
      verifierHash: digest(token.verifier),
      userId: client.id,
      expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      requestIp: 'demo',
    },
  });

  process.stdout.write(`${JSON.stringify({ links: { client: token.value }, now: new Date(REFERENCE).toISOString() })}\n`);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  process.stderr.write(`${String(error)}\n`);
  await prisma.$disconnect();
  process.exit(1);
});
