import { LEAD_SOURCES } from '../lead-sources.ts';

/**
 * Человеческие названия страницы-источника и состояния обращения.
 *
 * Перечни стояли в четырёх местах — на сводке, в перечне заявок, в выгрузке
 * и в доставке — и уже разошлись: одна и та же страница называлась
 * «Бизнесу» и «Компаниям», одно и то же состояние — «Консультация» и
 * «Консультация проведена». Руководитель читает эти экраны подряд, и
 * расхождение он принимает за разные вещи.
 *
 * Названия сверены с сайтом: раздел обращается к компаниям, а не к бизнесу.
 *
 * Страницы сайта — из общего перечня `lib/lead-sources.ts` (Р-1046, Р-1032):
 * с посадочными услуг страниц с формой семнадцать, и вторая таблица в
 * кабинете разошлась бы с приёмом и доставкой при первой новой странице.
 * Кабинет — не страница сайта, его название остаётся здесь. Прежнее
 * «Посадочная» у кода `landing` (главная) стало «Главная»: посадочных теперь
 * одиннадцать, и старое название читалось бы как любая из них. Старые
 * заявки получают новое название без миграции — код в базе прежний.
 */
export const LEAD_SOURCE_LABEL: Record<string, string> = {
  ...Object.fromEntries(LEAD_SOURCES.map((source) => [source.code, source.label])),
  cabinet: 'Из кабинета',
};

export const LEAD_STATUS_LABEL: Record<string, string> = {
  NEW: 'Новая',
  IN_PROGRESS: 'В работе',
  AWAITING_REPLY: 'Отработана, ждёт ответа',
  CONSULTED: 'Консультация проведена',
  CONTRACTED: 'Договор заключён',
  DECLINED: 'Отказ',
  SPAM: 'Спам',
};

/**
 * Форма на странице, из которой пришла заявка (поле `form`, К-3, Р-593).
 * Сайт пишет её по месту формы: первый экран, основная форма, форма внизу
 * страницы; кабинет и форма без своего имени пишут `request`. Заявка,
 * отправленная из окна заявки, пишется с `dialog` (Р-1046, Р-1032): форма
 * та же, что на странице, но открыта кнопкой шапки, полосы или первого
 * экрана.
 */
export const LEAD_FORM_LABEL: Record<string, string> = {
  top: 'Первый экран',
  main: 'Основная форма',
  bottom: 'Внизу страницы',
  request: 'Основная форма',
  dialog: 'Окно заявки',
};

/**
 * Название из таблицы; ключ — только собственный. Прежде код `toString`
 * или `constructor` из базы или из адреса отбора находил функцию прототипа
 * объекта вместо строки (Р-1032).
 */
function labelFrom(table: Readonly<Record<string, string>>, value: string): string {
  return Object.hasOwn(table, value) ? table[value]! : value;
}

/**
 * Неизвестное значение возвращается как есть, а не заменяется прочерком:
 * если в базе появится источник, о котором экран не знает, руководитель
 * должен увидеть его код, а не пустое место.
 */
export function leadSourceLabel(value: string): string {
  return labelFrom(LEAD_SOURCE_LABEL, value);
}

export function leadStatusLabel(value: string): string {
  return labelFrom(LEAD_STATUS_LABEL, value);
}

export function leadFormLabel(value: string): string {
  return labelFrom(LEAD_FORM_LABEL, value);
}

/**
 * Номер заявки словами — «№ 17» (П-3, решение Р-763). Одна запись на
 * письма, сигнал Telegram, перечень, карточку и кабинет заявителя: номер
 * должен читаться везде одинаково, иначе по нему не найти обращение.
 */
export function leadNumberLabel(number: number): string {
  return `№ ${number}`;
}

/**
 * Номер заявки из строки поиска «Всех заявок»: «17», «№ 17», «№17», «N 17»,
 * «#17» (решение Р-763). Иначе — `null`, и поиск идёт только по тексту.
 * Девять цифр — потолок: больше в целое поле базы не помещается, и запрос
 * упал бы ошибкой вместо «ничего не найдено».
 */
export function leadNumberQuery(query: string): number | null {
  const digits = query.trim().replace(/^(?:№|N|#)\s*/iu, '');
  return /^\d{1,9}$/u.test(digits) ? Number(digits) : null;
}

/**
 * Состояния, которые руководитель и менеджер переключают плашками на экране
 * заявки (решение Р-270). «Договор заключён» ставит одобрение — вместе с
 * работой, «Отказ» — форма отказа с причиной и письмом заявителю: у этих
 * двух исходов есть последствия, и одной плашкой их не выставить.
 */
export const LEAD_SWITCH_STATUSES = ['NEW', 'IN_PROGRESS', 'AWAITING_REPLY', 'CONSULTED', 'SPAM'] as const;
export type LeadSwitchStatus = (typeof LEAD_SWITCH_STATUSES)[number];

export function isLeadSwitchStatus(value: string): value is LeadSwitchStatus {
  return (LEAD_SWITCH_STATUSES as readonly string[]).includes(value);
}

/**
 * Тип сопровождения, выбранный заявителем, — для значения по умолчанию в
 * форме одобрения (решение Р-718). Заявка из кабинета хранит название
 * типа (поле `need`); совпадение ищется по названию без учёта регистра и
 * лишних пробелов. Без выбора («уточню при разговоре»), при названии, которого
 * в справочнике нет, и при «что нужно» с сайта — `null`: форма открывается
 * без типа, и одобрить её без явного выбора нельзя. Прежде форма стояла на
 * первом типе справочника, и одобрение без проверки заводило работу чужого
 * вида с чужим шаблоном этапов.
 */
export function chosenServiceType<T extends { readonly name: string }>(
  types: readonly T[],
  need: string | null | undefined,
): T | null {
  const key = (value: string) => value.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru-RU');
  if (need == null || key(need) === '') return null;
  return types.find((type) => key(type.name) === key(need)) ?? null;
}

/** Цвет плашки состояния: фон, текст и кромка из токенов кабинета. */
export const LEAD_STATUS_TONE: Record<string, { bg: string; ink: string; edge: string }> = {
  NEW: { bg: 'var(--pd-accent-tint)', ink: 'var(--pd-accent)', edge: 'var(--pd-accent-edge)' },
  IN_PROGRESS: { bg: 'var(--pd-lead-work-bg)', ink: 'var(--pd-lead-work-ink)', edge: 'var(--pd-lead-work-edge)' },
  AWAITING_REPLY: { bg: 'var(--pd-lead-wait-bg)', ink: 'var(--pd-lead-wait-ink)', edge: 'var(--pd-lead-wait-edge)' },
  CONSULTED: { bg: 'var(--pd-lead-talk-bg)', ink: 'var(--pd-lead-talk-ink)', edge: 'var(--pd-lead-talk-edge)' },
  CONTRACTED: { bg: 'var(--pd-ok-bg)', ink: 'var(--pd-ok-ink)', edge: 'var(--pd-ok-border)' },
  DECLINED: { bg: 'var(--pd-lead-no-bg)', ink: 'var(--pd-lead-no-ink)', edge: 'var(--pd-lead-no-edge)' },
  SPAM: { bg: 'var(--pd-surface-quiet)', ink: 'var(--pd-ink-muted)', edge: 'var(--pd-border)' },
};

export function leadStatusTone(value: string) {
  return LEAD_STATUS_TONE[value] ?? LEAD_STATUS_TONE.SPAM!;
}

/**
 * Ссылка для связи с заявителем: `tel:` или `mailto:`. На телефоне звонок
 * из карточки заявки — одно нажатие (решение Р-276). Российский номер,
 * записанный с восьмёрки, приводится к +7. Нечитаемое значение ссылки не
 * получает: кнопка, открывающая пустой звонок, хуже её отсутствия.
 */
export function contactHref(kind: string, value: string): string | null {
  const text = value.trim();
  if (kind === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(text)) return null;
    // Части адреса кодируются (RFC 6068): адрес с «?body=…» или «&cc=…»,
    // присланный с открытой формы, иначе подставлял бы в письмо менеджера
    // чужой текст и получателей (решение Р-433).
    const at = text.lastIndexOf('@');
    return `mailto:${encodeURIComponent(text.slice(0, at))}@${encodeURIComponent(text.slice(at + 1))}`;
  }
  const digits = text.replace(/[^\d+]/gu, '');
  const number = /^8\d{10}$/u.test(digits)
    ? `+7${digits.slice(1)}`
    : /^7\d{10}$/u.test(digits)
      ? `+${digits}`
      : digits;
  return /^\+?\d{7,15}$/u.test(number) ? `tel:${number}` : null;
}
