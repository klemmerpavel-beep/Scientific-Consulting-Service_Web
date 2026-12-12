/**
 * Открытые копии прототипа кабинета — без раздела «Реклама» (решение
 * Р-1043; ответ владельца 02.12.2026 «Убрать «Рекламу» из копии»).
 *
 * Снимок `design/cabinet-prototype/` снят со всех экранов четырёх ролей и
 * хранит раздел руководителя «Реклама» — по нему работают правила облика и
 * axe. Наружу по ссылке без входа он уходит копиями: `prodisser.ru/
 * cabinet-preview/` (`app/public/cabinet-preview`, `buildPortable`),
 * статическая витрина GitHub Pages `…/cabinet/` (`writeCabinetPrototype`
 * в `build:preview`), переносимая копия второй площадки (тот же
 * `buildPortable`) и демо-кабинет `app/public/demo-cabinet`. Здесь
 * проверяется состав каждой: ни одного пути раздела, ни одной строки
 * реестра рекламы, ни одной ссылки на раздел; остальные экраны на месте.
 */

import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { ADS_REGISTRY } from '../content/ads-registry.generated.ts';
import { PUBLIC_EXCLUDED, isExcluded, scrubExcluded } from '../scripts/cabinet-public.mjs';
import { writeCabinetPrototype } from '../scripts/preview-artboards.mjs';

const ROOT = path.join(import.meta.dirname, '..', '..');
const PROTOTYPE = path.join(ROOT, 'design', 'cabinet-prototype');
const PREVIEW = path.join(ROOT, 'app', 'public', 'cabinet-preview');
const DEMO = path.join(ROOT, 'app', 'public', 'demo-cabinet');
const TOOLS = 'head/manage/tools/index.html';

function files(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
}

/** Строки реестра рекламы: кампании, выводы, работы, предложения, документы. */
// Короткие названия реестра совпадают с обычными словами кабинета
// («Постановка задачи» — и документ реестра, и этап работы), поэтому из
// реестра берутся строки от 20 знаков, как в `demo-cabinet-r1033.test.ts`.
const NEEDLES = [
  ...[
    ...ADS_REGISTRY.campaigns.map((campaign) => campaign.name),
    ...ADS_REGISTRY.conclusions.map((item) => item.text.slice(0, 60)),
    ...ADS_REGISTRY.works.map((item) => item.title),
    ...ADS_REGISTRY.proposals.map((item) => item.title),
    ...ADS_REGISTRY.docs.map((doc) => doc.title),
  ].filter((needle) => needle.trim().length >= 20),
  'Бюджет теста',
  'Заявки с посадочных',
  // Документ «Экономика заявки»: строки, которых нет нигде, кроме него.
  'Экономика заявки',
  'Допустимая цена заявки',
];

/** Что в каталоге копии выдаёт раздел «Реклама»: пути, ссылки, строки. */
function leaks(root: string): string[] {
  const found: string[] = [];
  for (const name of files(root)) {
    if (isExcluded(name) || /(?:^|\/)ads(?:\/|$)/u.test(name)) found.push(`путь: ${name}`);
    if (!/\.(?:html|json|css)$/u.test(name)) continue;
    const text = readFileSync(path.join(root, name), 'utf8');
    if (/manage\/ads\b/u.test(text)) found.push(`ссылка на раздел: ${name}`);
    if (/>Реклама</u.test(text)) found.push(`пункт «Реклама»: ${name}`);
    for (const needle of NEEDLES) if (text.includes(needle)) found.push(`${name}: «${needle}»`);
  }
  return found;
}

/** Копия витрины GitHub Pages — тем же кодом, что в `build:preview`. */
function pagesCopy(): string {
  const out = mkdtempSync(path.join(os.tmpdir(), 'cabinet-pages-'));
  const log = console.log;
  console.log = () => {};
  try {
    writeCabinetPrototype(path.join(out, 'cabinet'), PROTOTYPE);
  } finally {
    console.log = log;
  }
  return path.join(out, 'cabinet');
}

describe('перечень исключённого (Р-1043)', () => {
  it('раздел «Реклама» руководителя — в перечне; в рабочем снимке он остаётся', () => {
    assert.deepEqual(PUBLIC_EXCLUDED, ['head/manage/ads']);
    assert.ok(isExcluded('head/manage/ads/doc/economics/index.html'));
    assert.ok(!isExcluded('head/manage/analytics/index.html'));
    assert.ok(!isExcluded('head/manage/adsx/index.html'));
    // Исключение делается при сборке копий, а не изъятием из снимка.
    assert.ok(existsSync(path.join(PROTOTYPE, 'head', 'manage', 'ads', 'doc', 'economics', 'index.html')));
    assert.ok(NEEDLES.length > 20, 'перечень строк реестра пуст — проверка ничего не ловит');
  });

  it('карточка раздела снимается; ссылка вне карточки роняет сборку', () => {
    const card = '<ul><li class="cab-card"><h3><a class="cab-stretch" href="../ads/">Реклама</a></h3></li><li><a href="../feedback/">Отзывы</a></li></ul>';
    assert.equal(scrubExcluded(card, 'head/manage/tools/index.html'), '<ul><li><a href="../feedback/">Отзывы</a></li></ul>');
    const group = '<details><summary><span>Группа</span><span>2 раздела</span></summary><ul><li><a href="../ads/">Реклама</a></li><li><a href="../x/">X</a></li></ul></details>';
    assert.equal(
      scrubExcluded(group, 'head/manage/tools/index.html'),
      '<details><summary><span>Группа</span><span>1 раздел</span></summary><ul><li><a href="../x/">X</a></li></ul></details>',
    );
    assert.throws(() => scrubExcluded('<p><a href="../../head/manage/ads/index.html">тут</a></p>', 'head/today/index.html'), /Р-1043/u);
  });
});

describe('опубликованные копии без раздела «Реклама» (Р-1043)', () => {
  it('prodisser.ru/cabinet-preview/: ни пути, ни ссылки, ни строки реестра', () => {
    assert.deepEqual(leaks(PREVIEW), []);
    const listed = JSON.parse(readFileSync(path.join(PREVIEW, 'files.json'), 'utf8')) as string[];
    assert.deepEqual(listed.filter((name) => isExcluded(name) || /(?:^|\/)ads\//u.test(name)), [], 'files.json');
  });

  it('витрина GitHub Pages …/cabinet/: ни пути, ни ссылки, ни строки реестра', () => {
    const out = pagesCopy();
    try {
      assert.deepEqual(leaks(out), []);
    } finally {
      rmSync(path.dirname(out), { recursive: true, force: true });
    }
  });

  it('демо-кабинет: ни пути, ни ссылки, ни строки реестра', () => {
    assert.deepEqual(leaks(DEMO), []);
  });

  it('остальные экраны четырёх ролей на месте — в обеих копиях', () => {
    const kept = files(PROTOTYPE).filter((name) => name.endsWith('.html') && !isExcluded(name));
    assert.ok(kept.length > 100);
    const out = pagesCopy();
    try {
      assert.deepEqual(files(out).filter((name) => name.endsWith('.html')), kept);
    } finally {
      rmSync(path.dirname(out), { recursive: true, force: true });
    }
    const preview = new Set(files(PREVIEW));
    assert.deepEqual(kept.filter((name) => !preview.has(name)), [], 'приёмочная копия потеряла экраны');
  });

  it('«Инструменты» руководителя — без карточки «Реклама», прочие карточки на месте', () => {
    const cards = (html: string) => [...html.matchAll(/class="cab-stretch" href="[^"]*">([^<]+)</gu)].map((m) => m[1]);
    const snapshot = cards(readFileSync(path.join(PROTOTYPE, TOOLS), 'utf8'));
    const copy = cards(readFileSync(path.join(PREVIEW, TOOLS), 'utf8'));
    assert.ok(snapshot.includes('Реклама'), 'в снимке карточки нет — проверка ничего не ловит');
    assert.deepEqual(copy, snapshot.filter((title) => title !== 'Реклама'));
    // Счётчик группы в заголовке свёртки считает оставшиеся карточки.
    const chips = (html: string) => [...html.matchAll(/>(\d+) раздел[а-я]*<\/span><\/summary>/gu)].map((m) => Number(m[1]));
    const before = chips(readFileSync(path.join(PROTOTYPE, TOOLS), 'utf8'));
    const after = chips(readFileSync(path.join(PREVIEW, TOOLS), 'utf8'));
    assert.equal(before.reduce((a, b) => a + b, 0) - 1, after.reduce((a, b) => a + b, 0));
  });

  it('проба: экран «Рекламы», подложенный в копию, ловится', () => {
    const out = mkdtempSync(path.join(os.tmpdir(), 'cabinet-probe-'));
    try {
      cpSync(path.join(PREVIEW, 'prototype.css'), path.join(out, 'prototype.css'));
      const planted = path.join(out, 'head', 'manage', 'reports');
      mkdirSync(planted, { recursive: true });
      cpSync(path.join(PROTOTYPE, 'head', 'manage', 'ads', 'doc', 'economics', 'index.html'), path.join(planted, 'index.html'));
      assert.ok(leaks(out).length > 0, 'подложенный экран не пойман');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
