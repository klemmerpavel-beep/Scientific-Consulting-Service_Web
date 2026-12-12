/**
 * Переадресация адресов (Р-1037, план «Конверсия-1», С-07, аудит 4.4).
 *
 * `/aspirantam` → `/main` — правило `redirects()` в next.config (постоянное).
 * Адрес страницы с заглавными буквами → тот же адрес строчными — прокси с
 * точным сравнением: правило `redirects()` Next сопоставляет без учёта
 * регистра и на `/Main` → `/main` зациклилось бы. Кабинет, API, файлы и
 * служебные пути не затрагиваются. Живая проверка на сборке (запросы без
 * следования переадресации) — в записи решения.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { lowercaseTarget } from '../src/lib/lowercase-path.ts';

const APP = path.join(import.meta.dirname, '..');
const PROXY = readFileSync(path.join(APP, 'src', 'proxy.ts'), 'utf8');

describe('адреса с заглавными буквами — строчными (Р-1037)', () => {
  it('страницы сайта переводятся строчными', () => {
    assert.equal(lowercaseTarget('/Main'), '/main');
    assert.equal(lowercaseTarget('/MAIN'), '/main');
    assert.equal(lowercaseTarget('/Students'), '/students');
    assert.equal(lowercaseTarget('/Kandidatskaya-Dissertaciya'), '/kandidatskaya-dissertaciya');
  });

  it('адрес строчными не переводится: цикла нет', () => {
    for (const p of ['/', '/main', '/students', '/business', '/statya-vak']) {
      assert.equal(lowercaseTarget(p), null, p);
    }
    // Перевод идемпотентен: результат перевода снова не переводится.
    assert.equal(lowercaseTarget(lowercaseTarget('/MaIn')!), null);
  });

  it('кабинет, API, служебные пути, файлы и многосегментные адреса не затрагиваются', () => {
    for (const p of [
      '/Cabinet', '/CABINET', '/cabinet/enter/AbCdEf', '/Cabinet/Leads', '/Cabinet-Preview', '/cabinet-preview/Index.html',
      '/API', '/api/lead', '/Api/Lead', '/_next/static/AbC.js', '/Assets', '/assets/Logo.svg', '/Photos', '/photos/A.webp',
      '/Og-Cover-v2.png', '/Robots.txt', '/Main/Extra', '/%D0%90',
    ]) {
      assert.equal(lowercaseTarget(p), null, p);
    }
  });

  it('прокси: постоянный переход 308 с прежней строкой запроса, только односегментные адреса с заглавной буквой', () => {
    assert.match(PROXY, /export function proxy\(request: NextRequest\)/u);
    assert.match(PROXY, /const target = lowercaseTarget\(request\.nextUrl\.pathname\);/u);
    // Клон адреса запроса: строка запроса сохраняется, меняется только путь.
    assert.match(PROXY, /const url = request\.nextUrl\.clone\(\);\s*url\.pathname = target;\s*return NextResponse\.redirect\(url, 308\);/u);
    assert.match(PROXY, /matcher: '\/:segment\(\[A-Za-z0-9-\]\*\[A-Z\]\[A-Za-z0-9-\]\*\)'/u);
  });
});

describe('прежний адрес «Аспирантам» (Р-1037)', () => {
  it('/aspirantam → /main, постоянно; правила /Main → /main в redirects() нет', async () => {
    const { default: config } = await import('../next.config.mjs');
    const rules = await config.redirects!();
    const rule = rules.find((r: { source: string }) => r.source === '/aspirantam');
    assert.ok(rule, 'нет правила /aspirantam');
    assert.equal(rule.destination, '/main');
    assert.equal(rule.permanent, true);
    // Правило с заглавной буквой в redirects() совпало бы и со строчным адресом.
    for (const r of rules) assert.equal(r.source, r.source.toLowerCase(), `правило ${r.source} с заглавной буквой`);
  });
});
