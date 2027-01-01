/**
 * Пожелание о времени консультации в форме заявки (Р-1099).
 *
 * Модуль чистый: ни DOM, ни часов. Время — московское, рабочий день — то же
 * правило, что у срока ответа (`reply-time.ts`): понедельник—пятница без
 * праздников ст. 112 ТК РФ. Переносы выходных хранятся в базе кабинета и
 * браузеру недоступны, поэтому выбор — пожелание: время подтверждает менеджер.
 */

import { WORK_HOURS, dayKey, isWorkday } from './cabinet/workdays.ts';

const DAY_MS = 86_400_000;
const MOSCOW_OFFSET_MS = 3 * 3_600_000;
const NO_OVERRIDES: ReadonlyMap<string, boolean> = new Map();

/** Сколько ближайших рабочих дней предлагает форма: две недели. */
export const CALL_DAYS = 10;
/** Длина промежутка, часов: 10:00—19:00 делится на три. */
const SLOT_HOURS = 3;

const WEEKDAY = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTH_OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** Ближайшие рабочие дни после сегодняшнего по Москве: «понедельник, 11 января». */
export function callDays(now: Date): { key: string; label: string }[] {
  const today = Math.floor((now.getTime() + MOSCOW_OFFSET_MS) / DAY_MS) * DAY_MS;
  const days: { key: string; label: string }[] = [];
  for (let step = 1; days.length < CALL_DAYS && step < 60; step += 1) {
    const day = new Date(today + step * DAY_MS);
    if (!isWorkday(day, NO_OVERRIDES)) continue;
    days.push({
      key: dayKey(day),
      label: `${WEEKDAY[day.getUTCDay()]}, ${day.getUTCDate()} ${MONTH_OF[day.getUTCMonth()]}`,
    });
  }
  return days;
}

/** Промежутки рабочих часов практики: «10:00—13:00». */
export const CALL_SLOTS: readonly string[] = Array.from(
  { length: (WORK_HOURS.to - WORK_HOURS.from) / SLOT_HOURS },
  (_, i) => `${WORK_HOURS.from + i * SLOT_HOURS}:00—${WORK_HOURS.from + (i + 1) * SLOT_HOURS}:00`,
);

/**
 * Строка пожелания в сообщении заявки; `undefined` — ничего не выбрано.
 * Поле «Сообщение» уже есть в заявке, схема и согласие не меняются.
 */
export function callLine(day: string | undefined, slot: string | undefined): string | undefined {
  if (!day && !slot) return undefined;
  return `Удобное время консультации: ${day || 'любой рабочий день'}, ${slot ? `${slot} по Москве` : 'любое рабочее время'}.`;
}
