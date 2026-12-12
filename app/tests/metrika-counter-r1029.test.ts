/**
 * Номер счётчика Метрики включается выкатом (решение Р-1029; ответ владельца
 * на квиз 12.12.2026: «Включи через репозиторий»).
 *
 * - Номер стоит значением по умолчанию в настройках сборки: правка
 *   `deploy/.env` на сервере не нужна, а строка там по-прежнему сильнее.
 * - Сборка без номера (локальная, CI, витрина) счётчика не содержит.
 * - Счётчик грузится только после согласия посетителя; вебвизор выключен.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

describe('счётчик Метрики включается выкатом (Р-1029)', () => {
  const compose = read('deploy', 'docker-compose.yml');
  const dockerfile = read('app', 'Dockerfile');
  const metrika = read('app', 'src', 'components', 'Metrika.tsx');

  it('номер — значение по умолчанию аргумента сборки; строка в deploy/.env сильнее', () => {
    const arg = /^\s+NEXT_PUBLIC_METRIKA_ID: \$\{NEXT_PUBLIC_METRIKA_ID:-(\d*)\}$/mu.exec(compose);
    assert.ok(arg, 'аргумент сборки не найден');
    assert.equal(arg[1], '114837985');
    assert.equal((compose.match(/^\s+NEXT_PUBLIC_METRIKA_ID:\s/gmu) ?? []).length, 1);
  });

  it('образ получает номер аргументом сборки; без аргумента номера нет', () => {
    assert.match(dockerfile, /ARG NEXT_PUBLIC_METRIKA_ID=""\nENV NEXT_PUBLIC_METRIKA_ID=\$NEXT_PUBLIC_METRIKA_ID/u);
    assert.match(read('app', '.env.example'), /^NEXT_PUBLIC_METRIKA_ID=""$/mu);
  });

  it('номер записан только в настройках сборки: в коде страниц и макетах его нет', () => {
    for (const file of [['app', 'src', 'components', 'Metrika.tsx'], ['app', 'next.config.mjs'], ['design', 'PrivacyPage.dc.html'], ['app', 'src', 'app', 'layout.tsx']]) {
      assert.doesNotMatch(read(...file), /114837985/u, file.join('/'));
    }
  });

  it('счётчик ждёт согласия посетителя, вебвизор выключен, в кабинете счётчика нет', () => {
    assert.match(metrika, /if \(!METRIKA_ID \|\| cabinet \|\| choice === undefined\) return null;/u);
    assert.match(metrika, /"init",\{clickmap:true,trackLinks:true,accurateTrackBounce:true,webvisor:false\}/u);
    assert.doesNotMatch(metrika, /webvisor:true|ecommerce/u);
  });

  it('политика содержимого открывает mc.yandex.ru только при заданном номере', () => {
    assert.match(read('app', 'next.config.mjs'), /const metrika = process\.env\.NEXT_PUBLIC_METRIKA_ID \? ' https:\/\/mc\.yandex\.ru' : '';/u);
  });
});
