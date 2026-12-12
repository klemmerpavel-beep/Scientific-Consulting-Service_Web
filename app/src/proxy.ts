import { NextResponse, type NextRequest } from 'next/server';

import { lowercaseTarget } from './lib/lowercase-path';

/**
 * Адрес страницы с заглавными буквами — постоянный переход на тот же адрес
 * строчными, строка запроса сохраняется (Р-1037): `/Main?utm_source=x` →
 * `/main?utm_source=x`. Правило и исключения — `lib/lowercase-path.ts`.
 */
export function proxy(request: NextRequest) {
  const target = lowercaseTarget(request.nextUrl.pathname);
  if (target === null) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = target;
  return NextResponse.redirect(url, 308);
}

// Только односегментные адреса с заглавной буквой: остальные запросы
// (страницы строчными, файлы, кабинет, API) прокси не проходят.
export const config = {
  matcher: '/:segment([A-Za-z0-9-]*[A-Z][A-Za-z0-9-]*)',
};
