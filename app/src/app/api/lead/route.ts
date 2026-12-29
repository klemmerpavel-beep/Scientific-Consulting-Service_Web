import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '../../../lib/db';
import { deliver } from '../../../lib/notify';
import { enqueueLeadReceived } from '../../../lib/cabinet/outbox';
import {
  CONSENT_VERSION,
  RATE_LIMIT_MESSAGE,
  forIntake,
  leadSchema,
} from '../../../lib/lead-schema';
import { contactHistory } from '../../../lib/lead-history-read';
import { assessLead } from '../../../lib/lead-suspicion';
import { leadTickets } from '../../../lib/lead-ticket';
import { RateLimiter } from '../../../lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Приём заявки.
 *
 * Порядок намеренный: сначала сохранить, потом доставлять. Заявка, которая
 * записана в базу, но не ушла в Telegram, — это задержка ответа. Заявка,
 * которая ушла в Telegram, но не записана, — это потерянный клиент и
 * отсутствующий журнал согласий.
 */

/**
 * Ограничение частоты по адресу: защита от перебора, не от нагрузки.
 * Окно намеренно широкое: у целой аудитории вуза один внешний адрес на всех,
 * и жёсткий лимит отрезал бы живых заявителей вместе с роботами. Роботов
 * ловят ловушка в форме, отсчёт времени и метка формы, а не этот счётчик.
 */
const limiter = new RateLimiter({ windowMs: 5 * 60_000, limit: 15, maxKeys: 5000 });

/**
 * Адрес заявителя. Порядок источников намеренный.
 *
 * X-Forwarded-For приходит от клиента и лишь дополняется прокси, поэтому
 * первый элемент списка задаёт сам отправитель: по нему легко обойти
 * ограничение частоты и записать в журнал согласий чужой адрес. X-Real-IP
 * наш nginx выставляет из $remote_addr и затирает клиентское значение —
 * ему верить можно. Если его нет, берём последний элемент списка: его
 * дописал ближайший прокси, и подделать его клиент не может.
 */
function clientIp(req: NextRequest): string {
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const hops = fwd.split(',').map((h) => h.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  return 'unknown';
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req);

  if (limiter.hit(ip)) {
    return NextResponse.json(
      { ok: false, message: RATE_LIMIT_MESSAGE },
      { status: 429 },
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: 'Не удалось разобрать запрос.' }, { status: 400 });
  }

  const parsed = leadSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      if (!errors[key]) errors[key] = issue.message;
    }
    return NextResponse.json(
      { ok: false, message: 'Проверьте отмеченные поля.', errors },
      { status: 422 },
    );
  }

  // Одна очищенная запись и для базы, и для доставки (решение Р-241).
  const lead = forIntake(parsed.data);
  // Метка формы гасится здесь, а не до разбора: ошибка в поле её не тратит.
  const ticket = leadTickets().redeem(lead.ticket);
  // Повторы с одного контакта (Р-1087). Ответ формы от исхода не зависит.
  const verdict = assessLead(lead, ticket, await contactHistory(lead));
  const automated = verdict.level === 'robot';
  const doubt = verdict.level === 'doubt' ? verdict.reason : null;

  let id: string;
  let number: number;
  try {
    const saved = await prisma.lead.create({
      data: {
        source: lead.source,
        form: lead.form,
        name: lead.name || null,
        contactKind: lead.contactKind,
        // Отзыв не собирает контакт: форма его не спрашивает, и если
        // значение всё же пришло — прислал его не человек. Пишем пусто,
        // иначе через эту форму можно было бы собрать контакт в обход
        // отметки согласия, которой у отзыва нет (Р-110).
        contact: lead.contact,
        organization: lead.organization || null,
        topic: lead.topic || null,
        speciality: lead.speciality || null,
        need: lead.need || null,
        deadline: lead.deadline || null,
        direction: lead.direction || null,
        message: lead.message || null,
        consentGiven: lead.consent,
        consentVersion: CONSENT_VERSION,
        termsAccepted: lead.terms,
        marketingOptIn: lead.marketing,
        publishAllowed: lead.publish,
        ip,
        userAgent: req.headers.get('user-agent')?.slice(0, 512) ?? null,
        status: automated ? 'SPAM' : 'NEW',
        notes: verdict.reason === null ? null : `Признак автоматической отправки: ${verdict.reason}`,
      },
      // Номер выдаёт база при записи (П-3, решение Р-763): им названа
      // заявка в сигнале и письмах. В ответ формы он не попадает.
      select: { id: true, number: true },
    });
    id = saved.id;
    number = saved.number;
  } catch (e) {
    // База — единственное место, отказ которого обязан быть виден заявителю:
    // без записи нет ни заявки, ни журнала согласия.
    console.error('[lead] не удалось сохранить заявку', e);
    leadTickets().release(lead.ticket);
    return NextResponse.json(
      {
        ok: false,
        message:
          'Не удалось сохранить заявку. Напишите нам на почту или позвоните — ответим тем же порядком.',
      },
      { status: 503 },
    );
  }

  // Помеченные как автоматические не тревожат ответственного, но лежат в базе.
  //
  // Доставка идёт после ответа. Прежде заявитель ждал, пока ответят
  // Telegram и почтовый сервер: при их задержке форма висела на
  // «Отправляем» десятки секунд, хотя заявка уже была записана, — а
  // записанная заявка и есть принятая (решение Р-241). Исход доставки
  // по-прежнему ложится в журнал.
  if (!automated) {
    after(async () => {
      // Заявителю — «Заявка получена»: что дальше, срок ответа, контакты
      // (требование Т-05, решение Р-312). Отзыву и заявке без почты письма
      // нет; на один адрес — не больше письма в сутки. Сомнительной заявке —
      // тоже нет (Р-1085): письмо на выдуманный адрес портит репутацию домена.
      if (doubt === null) {
        await enqueueLeadReceived(id).catch((e) => console.error('[lead] письмо «Заявка получена» не поставлено', e));
      }
      const results = await deliver(lead, id, number, doubt);
      await prisma.delivery
        .createMany({
          data: results.map((r) => ({ leadId: id, channel: r.channel, ok: r.ok, error: r.error ?? null })),
        })
        .catch((e) => console.error('[lead] не удалось записать журнал доставки', e));
    });
  }

  // Номер записи наружу не отдаётся (Р-250): форме он не нужен, а первичный
  // ключ в ответе открытого маршрута — лишнее знание о внутреннем устройстве.
  // Номер заявки «№ N» тоже: благодарность после формы (Р-406) его не
  // показывает, он приходит письмом «Заявка получена» (решение Р-763).
  return NextResponse.json({ ok: true });
}
