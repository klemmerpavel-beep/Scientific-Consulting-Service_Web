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
} as const;

/** Вид контактной ссылки по её адресу: телефон, Telegram или не контакт. */
export function contactKind(href: string | null | undefined): 'phone' | 'telegram' | null {
  if (typeof href !== 'string') return null;
  const value = href.trim().toLowerCase();
  if (value.startsWith('tel:')) return 'phone';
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
