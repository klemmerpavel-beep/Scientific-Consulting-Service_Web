/**
 * Промежуточные цели Метрики для Директа (решение Р-1052).
 *
 * Модуль без React и без обращения к `window`: правила проверяются в
 * `npm test` без браузера (`app/tests/metrika-goals-r1052.test.ts`), как
 * выбор о cookies в `cookie-choice.ts`. Цели ставит `Metrika.tsx` — только
 * при включённом счётчике, вне кабинета и после согласия посетителя.
 */

/**
 * Промежуточные цели для Директа (Р-1052): шаги к заявке, по которым
 * стратегия учится, пока заявок мало. Идентификаторы заводятся в Метрике
 * целями «JavaScript-событие» с теми же именами. В цели — только факт,
 * адрес страницы и место ссылки; ни контактов, ни текста.
 */
export const STEP_GOALS = {
  /** Окно «Чем можем помочь?» открыто — один раз за просмотр страницы. */
  question: 'question_open',
  /** Нажат номер телефона: в окне вопросов, в подвале или на странице. */
  phone: 'contact_phone',
  /** Нажата ссылка на Telegram практики. */
  telegram: 'contact_telegram',
  /** Открыто окно заявки — кнопкой шапки, полосы, первого экрана или окна вопросов. */
  request: 'request_open',
  /** Нажат адрес почты практики (Р-1087). */
  email: 'contact_email',
  /** Начато заполнение формы заявки — один раз за просмотр страницы (Р-1087). */
  start: 'form_start',
  /** Анкета эксперта принята сервером; к заявкам клиентов не относится (Р-1087). */
  expert: 'expert_sent',
} as const;

/** Событие успешной отправки анкеты; посылает страница «Экспертам» (Р-1087). */
export const EXPERT_SENT_EVENT = 'pd:expert-sent';

/**
 * Форма заявки — та, где есть поле контакта. Отзывы, анкета эксперта и
 * оформление источников на «Инструментах» такого поля не имеют. Значение
 * поля не читается.
 */
export const LEAD_FORM_FIELD = '[name="contact"]';

/** Вид контактной ссылки по её адресу: телефон, почта, Telegram или не контакт. */
export function contactKind(href: string | null | undefined): 'phone' | 'email' | 'telegram' | null {
  if (typeof href !== 'string') return null;
  const value = href.trim().toLowerCase();
  if (value.startsWith('tel:')) return 'phone';
  if (value.startsWith('mailto:')) return 'email';
  if (/^https:\/\/t\.me\/[a-z0-9_]+\/?$/u.test(value)) return 'telegram';
  return null;
}

/** Где стоит ссылка: окно вопросов, строка над шапкой (Р-1076), подвал или сама страница. */
export function contactPlace(link: unknown): string {
  if (typeof Element === 'undefined' || !(link instanceof Element)) return 'page';
  if (link.closest('.pd-qa') !== null) return 'question';
  if (link.closest('.pd-topline') !== null) return 'header';
  if (link.closest('footer') !== null) return 'footer';
  return 'page';
}
