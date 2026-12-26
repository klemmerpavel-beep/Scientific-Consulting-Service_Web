import nodemailer from 'nodemailer';
import { leadNumberLabel } from './cabinet/lead-labels.ts';
import type { Lead } from './lead-schema';
// Названия страниц — из общего перечня (Р-1046): прежняя таблица здесь
// называла «Компаниям» «Бизнесу», а кабинет — «Компаниям».
import { leadSourceName } from './lead-sources.ts';

/**
 * Доставка заявки ответственному. Каналов два — Telegram и почта, — и они
 * дублируют друг друга намеренно: заявка уже сохранена в базе, доставка лишь
 * ускоряет ответ. Поэтому отказ канала никогда не роняет приём заявки; он
 * записывается в журнал доставок и виден в админ-панели.
 */

type DeliveryResult = { channel: string; ok: boolean; error?: string };


/** Строки заявки в порядке, удобном для чтения с телефона */
function fields(lead: Lead): [string, string][] {
  const rows: [string, string | undefined][] = [
    ['Страница', leadSourceName(lead.source)],
    // В отзыве поле `name` — роль автора, а не имя (Р-110).
    [lead.form === 'review' ? 'Автор' : 'Имя', lead.name],
    [lead.contactKind === 'email' ? 'E-mail' : 'Телефон', lead.contact],
    ['Организация', lead.organization],
    ['Направление', lead.direction],
    ['Тема работы', lead.topic],
    ['Специальность', lead.speciality],
    ['Что нужно', lead.need],
    ['Срок', lead.deadline],
    ['Сообщение', lead.message],
  ];
  return rows.filter((r): r is [string, string] => Boolean(r[1] && r[1].trim()));
}

/**
 * Значение, попадающее в заголовок письма. Перевод строки внутри такого
 * значения — приём подмены заголовков: за ним можно дописать свои Bcc или
 * Content-Type. Библиотека кодирует заголовки сама, но полагаться на это
 * в единственном месте, куда приходит чужой текст, не стоит.
 */
export const header = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

/**
 * Текст ошибки уходит в журнал доставок и оттуда — в админ-панель. Сообщение
 * сетевого отказа умеет включать адрес запроса, а в адресе Telegram лежит
 * токен бота; сообщение SMTP умеет включать строку авторизации. Секреты в
 * базе и на экране оператора — это уже утечка, поэтому вырезаем их до записи.
 */
export function hideSecrets(text: string): string {
  let out = text;
  for (const secret of [
    process.env.TELEGRAM_BOT_TOKEN,
    process.env.SMTP_PASSWORD,
    process.env.TELEGRAM_CHAT_ID,
  ]) {
    if (secret && secret.length >= 8) out = out.split(secret).join('***');
  }
  return out.replace(/bot\d+:[A-Za-z0-9_-]{20,}/g, 'bot***');
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ------------------------------------------------------------------ Telegram

/**
 * Сигнал о заявке — имя и контакт заявителя, чтобы связаться сразу.
 *
 * Прежде в мессенджер уходили только страница, форма, время и номер, а имя
 * и контакт открывались по ссылке в кабинете (Р-187, Р-276). Владелец
 * 09.10.2026 решил иначе (Р-547): заявителю звонят или пишут прямо из
 * сигнала, без входа в кабинет. Решение принято с названным риском: серверы
 * Telegram за пределами России, и имя с контактом в сигнале — трансграничная
 * передача (ст. 12 152-ФЗ), о которой нужно уведомить Роскомнадзор и сказать
 * в Политике.
 *
 * Уходят ровно имя и контакт. Организация, тема, специальность, срок и
 * текст сообщения остаются на почте и в карточке заявки: для первого звонка
 * они не нужны, а за рубеж уходило бы больше, чем требует цель. Отзыв
 * контакта не собирает (Р-110): в сигнале — только подпись автора.
 *
 * Заголовок — «Новая заявка № 17» (П-3, решение Р-763): тот же номер
 * заявитель видит в письме «Заявка получена» и называет при звонке. Номер
 * выдаёт база и о человеке ничего не говорит — это отсылка к записи, как
 * прежний идентификатор (Р-187). Идентификатор остаётся в ссылке на
 * карточку, отдельной строкой не дублируется. Отзыв номера не показывает:
 * он не заявка, в перечне заявок его нет.
 *
 * Сомнительная заявка (решение Р-1085) несёт строку «Проверьте» с причиной:
 * ответственный видит её до звонка или письма.
 */
export function telegramSignal(lead: Lead, id: string, number: number, doubt: string | null = null): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') ?? '';
  const where = leadSourceName(lead.source);
  const review = lead.form === 'review';
  const at = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Moscow',
  }).format(new Date());
  const name = lead.name?.trim() ?? '';
  const contact = lead.contact.trim();
  return [
    review ? '<b>Новый отзыв</b>' : `<b>Новая заявка ${leadNumberLabel(number)}</b>`,
    '',
    `<b>${review ? 'Автор' : 'Имя'}:</b> ${name === '' ? 'не указано' : escapeHtml(name)}`,
    // Почту и телефон Telegram сам делает ссылками: нажатие — письмо или звонок.
    ...(contact === '' ? [] : [`<b>${lead.contactKind === 'phone' ? 'Телефон' : 'Почта'}:</b> ${escapeHtml(contact)}`]),
    '',
    `<b>Страница:</b> ${escapeHtml(where)}`,
    `<b>Форма:</b> ${escapeHtml(lead.form ?? 'request')}`,
    `<b>Время:</b> ${escapeHtml(at)} МСК`,
    ...(doubt === null ? [] : [`<b>Проверьте:</b> возможно, робот — ${escapeHtml(doubt)}`]),
    '',
    // Тема, организация и сообщение — в карточке заявки.
    review ? 'Отзыв — в карточке:' : 'Тема и подробности — в карточке заявки:',
    `${base}/cabinet/manage/leads/${encodeURIComponent(id)}`,
  ].join('\n');
}

async function sendTelegram(lead: Lead, id: string, number: number, doubt: string | null): Promise<DeliveryResult> {
  return postTelegram(telegramSignal(lead, id, number, doubt));
}

/**
 * Сигнал о новой анкете эксперта (решение Р-580) — без имени и контакта:
 * решение о данных в Telegram (Р-547) принято для заявок, а не для
 * кандидатов. Согласие кандидата трансграничной передачи не называет.
 */
export function expertSignal(id: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') ?? '';
  const at = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Moscow',
  }).format(new Date());
  return [
    '<b>Новая анкета кандидата</b>',
    '',
    `<b>Время:</b> ${escapeHtml(at)} МСК`,
    '',
    'Анкета и файлы — в кабинете:',
    `${base}/cabinet/manage/experts/${encodeURIComponent(id)}`,
  ].join('\n');
}

/** Отправить сигнал об анкете эксперта; канал не настроен — молча. */
export async function sendExpertSignal(id: string): Promise<DeliveryResult> {
  return postTelegram(expertSignal(id));
}

async function postTelegram(body: string): Promise<DeliveryResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return { channel: 'telegram', ok: false, error: 'канал не настроен' };

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chat,
        text: body,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { channel: 'telegram', ok: false, error: hideSecrets(`${res.status} ${await res.text()}`).slice(0, 500) };
    }
    return { channel: 'telegram', ok: true };
  } catch (e) {
    return { channel: 'telegram', ok: false, error: hideSecrets(String(e)).slice(0, 500) };
  }
}

// ---------------------------------------------------------------------- Почта

/** Отметки журнала согласий словами — для подписи письма */
const yesNo = (v: boolean | undefined) => (v ? 'да' : 'нет');

/**
 * Письмо о заявке: тема, HTML и текстовая версия.
 *
 * Текстовая версия обязательна: письмо только в HTML почтовые фильтры
 * штрафуют, и заявка рискует лечь в спам ящика, который её ждёт. Отзыв
 * называется отзывом — прежде он приходил с темой «Заявка», а роль автора
 * стояла в строке «Имя». Подпись несёт весь журнал отметок, а не одно
 * согласие: менеджеру до ответа нужно знать, принята ли оферта и можно ли
 * писать о рассылке. Ссылка ведёт на карточку заявки в кабинете. Заявка
 * названа номером — тем же, что у заявителя в письме «Заявка получена»
 * (П-3, решение Р-763); у отзыва номера нет.
 */
export function leadMail(lead: Lead, id: string, number: number, doubt: string | null = null): { subject: string; html: string; text: string } {
  const review = lead.form === 'review';
  const where = leadSourceName(lead.source);
  const base = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') ?? '';
  const link = `${base}/cabinet/manage/leads/${encodeURIComponent(id)}`;
  const marks = review
    ? [['публикация', yesNo(lead.publish)]]
    : [
        ['согласие', yesNo(lead.consent)],
        ['оферта', yesNo(lead.terms)],
        ['рассылка', yesNo(lead.marketing)],
      ];
  const footer = `${review ? 'Отзыв' : 'Заявка'} ${id} · ${marks.map(([k, v]) => `${k}: ${v}`).join(' · ')}`;
  const no = leadNumberLabel(number);
  const title = review ? 'Новый отзыв с сайта' : `Новая заявка ${no} с сайта`;

  const rows = [...(doubt === null ? [] : [['Проверьте', `возможно, робот — ${doubt}`] as [string, string]]), ...fields(lead)]
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 16px 6px 0;color:#5C6474;white-space:nowrap;vertical-align:top">${escapeHtml(k)}</td>` +
        `<td style="padding:6px 0;color:#14161C">${escapeHtml(v).replace(/\n/g, '<br>')}</td></tr>`,
    )
    .join('');

  const html =
    `<div style="font:15px/1.6 -apple-system,Segoe UI,Arial,sans-serif;color:#14161C">` +
    `<p style="margin:0 0 16px;font-size:17px;font-weight:600">${title}</p>` +
    `<table style="border-collapse:collapse">${rows}</table>` +
    (base ? `<p style="margin:20px 0 0"><a href="${escapeHtml(link)}" style="color:#14417A">Открыть в кабинете</a></p>` : '') +
    `<p style="margin:20px 0 0;font:12px/1.5 ui-monospace,monospace;color:#5C6474">${escapeHtml(footer)}</p></div>`;

  const text = [
    title,
    '',
    ...(doubt === null ? [] : [`Проверьте: возможно, робот — ${doubt}`]),
    ...fields(lead).map(([k, v]) => `${k}: ${v}`),
    '',
    ...(base ? [`Открыть в кабинете: ${link}`, ''] : []),
    footer,
  ].join('\n');

  const subject = header(`${doubt === null ? '' : 'Возможно, робот · '}${review ? 'Отзыв' : `Заявка ${no}`} · ${where}${lead.name ? ` · ${lead.name}` : ''}`);
  return { subject, html, text };
}

async function sendMail(lead: Lead, id: string, number: number, doubt: string | null): Promise<DeliveryResult> {
  const host = process.env.SMTP_HOST;
  const to = process.env.LEAD_MAIL_TO;
  // `||`, а не `??`: пустая переменная из описания сервиса оставляла поле
  // From пустым (решение Р-278).
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  if (!host || !to || !from) return { channel: 'email', ok: false, error: 'канал не настроен' };

  const { subject, html, text } = leadMail(lead, id, number, doubt);

  try {
    const transport = nodemailer.createTransport({
      host,
      // Без ограничения времени зависший SMTP держал бы открытым и запрос
      // заявителя: доставка идёт до ответа страницы. Срок тот же, что у
      // Telegram, — восемь секунд.
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 8000,
      port: Number(process.env.SMTP_PORT ?? 465),
      secure: process.env.SMTP_SECURE !== 'false',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? '' }
        : undefined,
    });
    await transport.sendMail({
      from,
      to,
      replyTo: lead.contactKind === 'email' && lead.contact ? header(lead.contact) : undefined,
      subject,
      html,
      text,
    });
    return { channel: 'email', ok: true };
  } catch (e) {
    return { channel: 'email', ok: false, error: hideSecrets(String(e)).slice(0, 500) };
  }
}

// ------------------------------------------------------------------ Диспетчер

/** Оба канала параллельно; отказ одного не влияет на другой */
export async function deliver(lead: Lead, id: string, number: number, doubt: string | null = null): Promise<DeliveryResult[]> {
  return Promise.all([sendTelegram(lead, id, number, doubt), sendMail(lead, id, number, doubt)]);
}
