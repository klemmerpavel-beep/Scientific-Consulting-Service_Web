/**
 * Срок ответа и «Что подготовить к разговору» в окне «Спасибо!» (Р-1035).
 *
 * Модуль чистый: ни DOM, ни часов — время и адрес страницы передаются
 * снаружи. Время — московское (UTC+3 круглый год), рабочий день — по
 * правилу кабинета: понедельник—пятница без праздников ст. 112 ТК РФ
 * (`lib/cabinet/workdays.ts`, только чтение). Переносы выходных по
 * постановлению Правительства хранятся в базе кабинета и браузеру
 * недоступны: один—три дня в году срок ошибётся на день — владелец принял
 * это в ответе на В-2 30.11.2026.
 *
 * Правило (ответ владельца на В-2 30.11.2026 «Время по часам»):
 * - рабочий день, отправка до 17:00 — «Ответим сегодня до 19:00 по Москве.»;
 * - иначе, если следующий рабочий день — завтра, — «Ответим завтра с 10:00…»;
 * - иначе, если он в пределах шести дней, — днём недели: «в понедельник»,
 *   «во вторник»…;
 * - дальше (новогодние праздники) — числом: «Ответим 11 января с 10:00…».
 *
 * Предлоги в одну-две буквы связаны неразрывным пробелом.
 */

import { PREPARE_LISTS } from './cabinet/prepare-lists.ts';
import { WORK_HOURS, isWorkday } from './cabinet/workdays.ts';

const NBSP = ' ';
const DAY_MS = 86_400_000;
const MOSCOW_OFFSET_MS = 3 * 3_600_000;
const NO_OVERRIDES: ReadonlyMap<string, boolean> = new Map();

/** До этого часа заявка рабочего дня получает ответ в тот же день. */
export const SAME_DAY_UNTIL_HOUR = 17;

const WEEKDAY_ON = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];
const MONTH_OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

const hh = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
const bind = (text: string) => text.replace(/(^|\s)(в|во|с|до|по) /gu, `$1$2${NBSP}`);

/** Строка срока ответа на заявку, отправленную в мгновение `now`. */
export function replyLine(now: Date): string {
  const moscow = now.getTime() + MOSCOW_OFFSET_MS;
  const today = new Date(Math.floor(moscow / DAY_MS) * DAY_MS);
  const hour = new Date(moscow).getUTCHours();
  if (isWorkday(today, NO_OVERRIDES) && hour < SAME_DAY_UNTIL_HOUR) {
    return bind(`Ответим сегодня до ${hh(WORK_HOURS.to)} по Москве.`);
  }
  let days = 1;
  let next = new Date(today.getTime() + DAY_MS);
  while (!isWorkday(next, NO_OVERRIDES) && days < 60) {
    days += 1;
    next = new Date(today.getTime() + days * DAY_MS);
  }
  const from = `с ${hh(WORK_HOURS.from)} по Москве.`;
  if (days === 1) return bind(`Ответим завтра ${from}`);
  if (days <= 6) return bind(`Ответим ${WEEKDAY_ON[next.getUTCDay()]} ${from}`);
  return bind(`Ответим ${next.getUTCDate()} ${MONTH_OF[next.getUTCMonth()]} ${from}`);
}

/** Перечень «Что подготовить» (Р-564) по направлению страницы. */
export type PrepareCode = 'dissertation' | 'article' | 'diploma' | 'research' | 'consulting';

/**
 * Страница → перечень. Посадочные услуг, «Контакты» и «Инструменты» —
 * по направлению своей формы (план «Конверсия-1», С-05); прочие страницы —
 * «Научное консультирование».
 */
export const PREPARE_BY_PAGE: Readonly<Record<string, PrepareCode>> = {
  main: 'dissertation',
  'kandidatskaya-dissertaciya': 'dissertation',
  normokontrol: 'dissertation',
  'predzashchita-dissertacii': 'dissertation',
  'ekspertiza-dissertacii': 'dissertation',
  'statya-vak': 'article',
  students: 'diploma',
  'magisterskaya-dissertaciya': 'diploma',
  'zashchita-diploma': 'diploma',
  'zamechaniya-k-diplomu': 'diploma',
  business: 'research',
  niokr: 'research',
  '': 'consulting',
  contacts: 'consulting',
  tools: 'consulting',
  'proverka-oformleniya': 'consulting',
  patent: 'consulting',
  grant: 'consulting',
};

/** Последний сегмент адреса: витрина живёт в подпапке и пишет косую черту в конце. */
function pageOf(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return parts.length === 0 ? '' : parts[parts.length - 1]!.toLowerCase();
}

/** Три первых пункта перечня «Что подготовить» для страницы. */
export function prepareItems(pathname: string): readonly string[] {
  const code = PREPARE_BY_PAGE[pageOf(pathname)] ?? 'consulting';
  const list = PREPARE_LISTS.find((l) => l.code === code);
  return (list?.items ?? []).slice(0, 3).map((item) => item.title);
}
