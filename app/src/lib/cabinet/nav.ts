/**
 * Разделы кабинета по ролям и подсветка текущего.
 *
 * Модуль вынесен из каркаса: каркас — клиентская разметка с расширением
 * `.tsx`, а проверки идут встроенным `node --test`, который такого
 * расширения не понимает. Здесь только данные и правило выбора, разметки
 * нет (решение Р-183).
 */

import type { Actor } from './access.ts';

export interface NavItem {
  readonly href: string;
  readonly label: string;
}

/** Сколько пунктов помещается в нижнюю строку телефона вместе с «Ещё». */
const TABS = 5;

/**
 * Нижняя строка меню на телефоне (решение Р-1078): до пяти пунктов — все,
 * больше — первые четыре, остальные под «Ещё». Состав, порядок и подписи —
 * из `navFor`, второго перечня меню нет.
 */
export function phoneTabs(items: readonly NavItem[]): { readonly main: readonly NavItem[]; readonly more: readonly NavItem[] } {
  return items.length <= TABS
    ? { main: items, more: [] }
    : { main: items.slice(0, TABS - 1), more: items.slice(TABS - 1) };
}

/** Начальный экран штатных ролей — «Сводка» руководителя, «Сегодня» менеджера. */
export const SUMMARY_HREF = '/cabinet/manage';

/** «Аналитика» руководителя; «Рекомендации» — её вкладка (решение Р-913). */
export const ANALYTICS_HREF = '/cabinet/manage/analytics';

/** Раздел «Рекомендации» руководителя (требование РК-17, решение Р-350). */
export const RECOMMENDATIONS_HREF = '/cabinet/manage/recommendations';

/** Раздел «Реклама» руководителя: продвижение, предложения, MCP (решение Р-550). */
export const ADS_HREF = '/cabinet/manage/ads';

/**
 * «Заказы» — книга заказов в кабинете: руководителю и менеджеру, где
 * править заказ и записывать деньги (запрос владельца 13.11.2026, решение
 * Р-874).
 */
export const ORDERS_HREF = '/cabinet/manage/orders';

/** «Внести из Excel»: новые заказы вставкой строк или файлом (решение Р-1088). */
export const ORDERS_EXCEL_HREF = '/cabinet/manage/orders/excel';

/** Промежуточный экран служебных разделов — пункт «Управление». */
export const TOOLS_HREF = '/cabinet/manage/tools';

/** «Материалы» клиента: шаблоны и памятка (решение Р-559). */
export const MATERIALS_HREF = '/cabinet/materials';

/**
 * Разделы роли.
 *
 * Первый ряд навигации занят работой: у клиента — его работы, у штатных
 * ролей — то, что требует вмешательства, работы, деньги и аналитика.
 * Служебный контур в этот ряд не выносится (решение Р-140) и собран за
 * одним пунктом «Управление» (решение Р-158): перенос книги заказов,
 * журналы, очередь уведомлений, учётные записи, справочники, реестры,
 * удаление данных субъекта.
 */
export function navFor(actor: Actor): NavItem[] {
  // «Настройки», а не «Уведомления»: на экране и способы связи, и каналы,
  // и согласие (требование Т-08, решение Р-314). Состав меню не меняется.
  const settings: NavItem = { href: '/cabinet/settings', label: 'Настройки' };
  // Материалы — у всех ролей (указание владельца 12.10.2026, решение
  // Р-559): у сотрудников — «Управление» с чек-листами и шаблонами, у
  // клиента — «Материалы» с его шаблонами и памяткой.
  if (actor.role === 'CLIENT') {
    return [
      { href: '/cabinet/projects', label: 'Мои работы' },
      { href: '/cabinet/request', label: 'Новая заявка' },
      { href: MATERIALS_HREF, label: 'Материалы' },
      settings,
    ];
  }
  if (actor.role === 'EXPERT') {
    return [
      { href: '/cabinet/projects', label: 'Назначенные работы' },
      { href: '/cabinet/payout', label: 'Вознаграждение' },
      { href: TOOLS_HREF, label: 'Управление' },
      settings,
    ];
  }
  // Менеджеру — то, с чем он работает каждый день: дела на сегодня, свои
  // работы, заявки и реестры (требование М-05, решение Р-305), и
  // «Управление» с чек-листами и материалами (решение владельца, Р-559):
  // заявки и реестры остаются в меню сами.
  if (actor.role === 'MANAGER') {
    return [
      { href: '/cabinet/manage', label: 'Сегодня' },
      { href: '/cabinet/projects', label: 'Мои работы' },
      // Свои заказы таблицей книги: править и записывать деньги (Р-874).
      { href: ORDERS_HREF, label: 'Заказы' },
      { href: '/cabinet/manage/leads', label: 'Заявки' },
      { href: '/cabinet/manage/registry', label: 'Реестры' },
      { href: TOOLS_HREF, label: 'Управление' },
      settings,
    ];
  }
  // Главный экран руководителя — сводка практики с деньгами (решения Р-149,
  // Р-172).
  const staff: NavItem[] = [
    { href: '/cabinet/manage', label: 'Сводка' },
    { href: '/cabinet/projects', label: 'Работы' },
    // Все заказы таблицей книги заказов (Р-874).
    { href: ORDERS_HREF, label: 'Заказы' },
  ];
  staff.push({ href: '/cabinet/manage/finance', label: 'Деньги' });
  // Семь пунктов, а не девять (аудит 15.11.2026, Н-2; решение Р-913):
  // девять не помещались в строку — на 1440 px роль и «Выйти» уходили на
  // вторую строку, на 390 px меню занимало три. «Рекомендации» (Р-350) —
  // вкладка «Аналитики»: это её выводы, по которым принимают решение.
  // «Реклама» (Р-550) — плитка «Управления»: раздел открывают раз в
  // неделю. Экраны и адреса прежние.
  staff.push({ href: ANALYTICS_HREF, label: 'Аналитика' });
  // Служебный контур — реестры, учётные записи, справочники, перенос книги,
  // журналы, очередь уведомлений, удаление данных — собран за одним пунктом
  // (решение Р-158). В первый ряд эти разделы не выносятся по Р-140: они
  // нужны изредка. Но и доступными только по набранному вручную адресу они
  // быть не должны — о них тогда знает лишь тот, кто писал код.
  staff.push({ href: TOOLS_HREF, label: 'Управление' });
  return [...staff, settings];
}

/**
 * Начальный экран роли: куда ведёт вход, адрес `/cabinet` при открытой
 * сессии и экран, на который у человека нет права.
 *
 * Прежде все три вели на перечень работ, хотя первым экраном служебных
 * ролей решение Р-172 называет сводку: менеджер после входа видел перечень,
 * а дела на сегодня искал в меню (требование М-05, решение Р-305).
 */
export function homeFor(actor: Actor): string {
  return actor.role === 'MANAGER' || actor.role === 'HEAD' ? '/cabinet/manage' : '/cabinet/projects';
}

/**
 * Название экрана по пункту меню роли — подпись ссылки «назад» на экранах,
 * общих для менеджера и руководителя (Р-703): `/cabinet/manage` — «Сегодня»
 * менеджеру и «Сводка» руководителю, `/cabinet/projects` — «Мои работы» и
 * «Работы». Прежде заявки и новый заказ вели менеджера «к сводке» и «к
 * работам» — таких экранов в его меню нет (задача ВК-М08, решение Р-756).
 * `null` — пункта у роли нет.
 */
export function menuLabel(actor: Actor, href: string): string | null {
  return navFor(actor).find((item) => item.href === href)?.label ?? null;
}

/** Есть ли в меню роли промежуточный экран служебных разделов. */
export function hasToolsScreen(actor: Actor): boolean {
  return navFor(actor).some((item) => item.href === TOOLS_HREF);
}

/**
 * Какой пункт меню подсвечен.
 *
 * Сверка строгим равенством оставляла без подсветки шесть служебных
 * экранов: их адресов в меню нет, и ни один пункт не получал пометки
 * текущего. Теперь подходит пункт, с которого начинается адрес экрана, а
 * из подошедших берётся самый длинный — иначе «Сводка» (`/cabinet/manage`)
 * перебивала бы «Деньги» (`/cabinet/manage/finance`). Служебные экраны
 * подсвечивают «Управление» по тому же правилу — через `/cabinet/manage/`
 * (решение Р-183).
 */
export function activeItem(items: readonly NavItem[], current: string): string | null {
  const tools = TOOLS_HREF;
  let best: string | null = null;
  for (const item of items) {
    const hit =
      current === item.href ||
      current.startsWith(`${item.href}/`) ||
      // «Рекомендации» — вкладка «Аналитики» (Р-913): адрес у них свой.
      (item.href === ANALYTICS_HREF && current.startsWith(RECOMMENDATIONS_HREF)) ||
      // Служебный контур собран за одним пунктом: все его экраны лежат
      // внутри `/cabinet/manage/`, но пунктами меню не являются.
      (item.href === tools &&
        current.startsWith('/cabinet/manage/') &&
        !current.startsWith('/cabinet/manage/finance') &&
        !current.startsWith(ORDERS_HREF) &&
        !current.startsWith(RECOMMENDATIONS_HREF) &&
        !current.startsWith(ANALYTICS_HREF));
    if (hit && (best === null || item.href.length > best.length)) best = item.href;
  }
  return best;
}


/**
 * Карточка, на которую «Мои работы» ведут сразу (требование Т-09, решение
 * Р-311): клиент, ровно одна работа, она действует или приостановлена
 * (О-11), блок первого входа закрыт (О-3), отбора в адресе нет. Иначе —
 * перечень (`null`).
 */
export function soleWorkTarget(input: {
  readonly role: Actor['role'];
  readonly welcomeOpen: boolean;
  readonly asked: boolean;
  readonly all: number;
  readonly rows: readonly { readonly code: string; readonly status: string }[];
}): string | null {
  if (input.role !== 'CLIENT' || input.welcomeOpen || input.asked) return null;
  if (input.all !== 1 || input.rows.length !== 1) return null;
  const only = input.rows[0]!;
  return only.status === 'ACTIVE' || only.status === 'PAUSED' ? `/cabinet/projects/${only.code}` : null;
}
