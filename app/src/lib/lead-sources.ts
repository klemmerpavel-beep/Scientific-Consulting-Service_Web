/**
 * Страницы, с которых приходят заявки (поле `Lead.source`), — один перечень
 * на приём, доставку и кабинет (решение Р-1046, аудит конверсии 29.11.2026,
 * пункты 1.1 и 2.2).
 *
 * До Р-1046 заявка с посадочной услуги записывалась на разводящую страницу:
 * формы на посадочной не было, кнопка вела на форму «Аспирантам»,
 * «Студентам» или «Компаниям». Теперь у посадочных, «Контактов» и
 * «Инструментов» своя форма, и источником пишется сама страница. Код
 * совпадает с адресом страницы без косой черты; прежние коды `landing`
 * (главная), `postgrad`, `students`, `business` не меняются — по ним
 * хранятся заявки с первого выпуска.
 *
 * Названия прежде стояли в трёх местах и разошлись («Бизнесу» в доставке,
 * «Компаниям» в кабинете); теперь их читают отсюда схема заявки
 * (`lead-schema.ts`), доставка (`notify.ts`), выгрузки (`scripts/export-*.mjs`)
 * и кабинет (`lib/cabinet/lead-labels.ts`).
 *
 * `group` — направление, к которому относится страница: форма посадочной —
 * копия формы разводящей страницы этого направления, воронка «Рекламы»
 * считает направление суммой его страниц (Р-550). У главной, «Контактов» и
 * «Инструментов» — `landing`.
 */

export type LeadSourceGroup = 'landing' | 'postgrad' | 'students' | 'business';

export type LeadSource = {
  /** Значение `Lead.source` */
  code: string;
  /** Название страницы для менеджера */
  label: string;
  /** Адрес страницы на сайте */
  route: string;
  group: LeadSourceGroup;
};

export const LEAD_SOURCES = [
  { code: 'landing', label: 'Главная', route: '/', group: 'landing' },
  { code: 'postgrad', label: 'Аспирантам', route: '/main', group: 'postgrad' },
  { code: 'students', label: 'Студентам', route: '/students', group: 'students' },
  { code: 'business', label: 'Компаниям', route: '/business', group: 'business' },
  // Посадочные услуг (Р-1016, Р-1017, Р-1023): форма — копия формы разводящей страницы.
  { code: 'kandidatskaya-dissertaciya', label: 'Кандидатская диссертация', route: '/kandidatskaya-dissertaciya', group: 'postgrad' },
  { code: 'statya-vak', label: 'Статья ВАК', route: '/statya-vak', group: 'postgrad' },
  { code: 'normokontrol', label: 'Нормоконтроль', route: '/normokontrol', group: 'postgrad' },
  { code: 'predzashchita-dissertacii', label: 'Предзащита диссертации', route: '/predzashchita-dissertacii', group: 'postgrad' },
  { code: 'ekspertiza-dissertacii', label: 'Экспертиза диссертации', route: '/ekspertiza-dissertacii', group: 'postgrad' },
  { code: 'magisterskaya-dissertaciya', label: 'Магистерская диссертация', route: '/magisterskaya-dissertaciya', group: 'students' },
  { code: 'zashchita-diploma', label: 'Защита диплома', route: '/zashchita-diploma', group: 'students' },
  { code: 'zamechaniya-k-diplomu', label: 'Замечания к диплому', route: '/zamechaniya-k-diplomu', group: 'students' },
  { code: 'niokr', label: 'НИОКР по договору', route: '/niokr', group: 'business' },
  { code: 'patent', label: 'Патент', route: '/patent', group: 'business' },
  { code: 'grant', label: 'Грант', route: '/grant', group: 'business' },
  // Служебные страницы с формой главной (Р-1015, Р-995).
  { code: 'contacts', label: 'Контакты', route: '/contacts', group: 'landing' },
  { code: 'tools', label: 'Инструменты', route: '/tools', group: 'landing' },
  // Проверка оформления файла Word (Р-1101).
  { code: 'proverka-oformleniya', label: 'Проверка оформления', route: '/proverka-oformleniya', group: 'landing' },
] as const satisfies readonly LeadSource[];

export type LeadSourceCode = (typeof LEAD_SOURCES)[number]['code'];

/** Коды в порядке перечня — для `z.enum` схемы заявки. */
export const LEAD_SOURCE_CODES = LEAD_SOURCES.map((s) => s.code) as unknown as readonly [LeadSourceCode, ...LeadSourceCode[]];

export function leadSourceCodes(): readonly LeadSourceCode[] {
  return LEAD_SOURCE_CODES;
}

const NAMES: Record<string, string> = Object.fromEntries(LEAD_SOURCES.map((s) => [s.code, s.label]));

/**
 * Название страницы. Неизвестный код возвращается как есть, а не прочерком:
 * если в базе окажется источник, о котором перечень не знает, менеджер
 * увидит его код, а не пустое место.
 */
export function leadSourceName(code: string): string {
  return Object.hasOwn(NAMES, code) ? NAMES[code]! : code;
}

/** Направление страницы; неизвестный код — `undefined`. */
export function leadSourceGroup(code: string): LeadSourceGroup | undefined {
  return LEAD_SOURCES.find((s) => s.code === code)?.group;
}
