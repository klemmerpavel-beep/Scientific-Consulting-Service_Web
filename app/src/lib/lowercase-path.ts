/**
 * Адрес страницы с заглавными буквами — на тот же адрес строчными (Р-1037).
 *
 * Пути маршрутов Next чувствительны к регистру: `/Main` отдавал 404, хотя
 * такой адрес набирают руками и присылают в мессенджерах. Перевод — только
 * для односегментных адресов страниц сайта из латиницы, цифр и дефиса:
 * адреса кабинета несут чувствительные к регистру части (одноразовые ссылки
 * входа), файлы и служебные пути не трогаются.
 *
 * Правило `redirects()` в next.config для этого не годится: Next сопоставляет
 * их без учёта регистра, и `/Main` → `/main` совпало бы и с `/main` — цикл.
 * Поэтому сравнение точное, в `proxy.ts`.
 */

/** Первые сегменты, которые не переводятся ни в каком написании. */
const EXCLUDED = new Set(['api', '_next', 'cabinet', 'cabinet-preview', 'assets', 'photos']);

const PAGE = /^\/[A-Za-z0-9-]+$/u;

/** Путь строчными, если его надо перевести; иначе null. */
export function lowercaseTarget(pathname: string): string | null {
  if (!PAGE.test(pathname)) return null;
  const lower = pathname.toLowerCase();
  if (lower === pathname) return null;
  if (EXCLUDED.has(lower.slice(1))) return null;
  return lower;
}
