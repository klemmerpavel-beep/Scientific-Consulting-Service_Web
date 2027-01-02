/**
 * Демо-кабинет для посетителей сайта (решение Р-1033; аудит конверсии
 * 29.11.2026, предложение 3.6; ответ владельца на В-7 30.11.2026 «Только
 * экраны клиента»).
 *
 * `app/public/demo-cabinet/` — производное снимка `design/cabinet-demo/`
 * (роль клиента на вымышленном наполнении, Р-1044): только экраны
 * роли клиента, без переключателя ролей и ссылки «Артборды», с подписью
 * «Демонстрация на вымышленных данных», закрытое от поиска; «Оставить
 * заявку» ведёт на форму сайта. Состав каталога проверяется здесь: в копию
 * не должен попасть ни экран менеджера, куратора и руководителя, ни файл с
 * данными реестра рекламы. Прежняя копия `/cabinet-preview/` не меняется —
 * её проверяет `cabinet-preview.test.ts`.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { ADS_REGISTRY } from '../content/ads-registry.generated.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const DEMO = path.join(ROOT, 'app', 'public', 'demo-cabinet');
// Снимок демо — свой, с отдельного вымышленного наполнения (Р-1044).
const CLIENT = path.join(ROOT, 'design', 'cabinet-demo', 'client');
const ENTRY = 'projects/index.html';

function files(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
}

const pages = () => files(DEMO).filter((name) => name.endsWith('.html'));
const text = (name: string) => readFileSync(path.join(DEMO, name), 'utf8');

describe('демо-кабинет: состав каталога (Р-1033)', () => {
  it('собран; вход — «Мои работы» клиента', () => {
    assert.ok(existsSync(path.join(DEMO, ENTRY)), 'нет app/public/demo-cabinet — пересоберите: node tools/cabinet-prototype.mjs');
    assert.match(text(ENTRY), /<h1[^>]*>Мои работы<\/h1>/u);
  });

  it('экраны — ровно экраны клиента из снимка, ничего сверх них', () => {
    // «Настройки» в снимке есть, в копии — нет (Р-1110).
    const client = files(CLIENT).filter((name) => name.endsWith('.html') && name !== 'settings/index.html');
    assert.deepEqual(pages(), client);
    const other = files(DEMO).filter(
      (name) => !name.endsWith('.html') && name !== 'prototype.css' && !/^fonts\/[^/]+\.(?:woff2|txt)$/u.test(name) && !/^downloads\/[a-z0-9-]+\.(?:docx|xlsx)$/u.test(name),
    );
    assert.deepEqual(other, [], 'посторонний файл в копии');
  });

  it('нет экранов и путей других ролей, артбордов и раздела «Реклама»', () => {
    for (const name of files(DEMO)) {
      assert.doesNotMatch(name, /^(?:client|expert|manager|head|artboards)\/|(?:^|\/)(?:manage|ads|analytics|assignments|payout)(?:\/|$)/u, name);
      // Шаблоны «Материалов» (Р-1110): их состав проверяет `demo-cabinet-r1110.test.ts`.
      if (name.startsWith('downloads/')) continue;
      assert.doesNotMatch(name, /\.(?:json|js|ts|mjs|md|csv|xlsx)$/u, `файл данных: ${name}`);
    }
  });

  it('у каждого экрана меню клиента; меню и пометок сотрудников нет', () => {
    for (const name of pages()) {
      const html = text(name);
      for (const item of ['Мои работы', 'Новая заявка', 'Материалы']) assert.ok(html.includes(`>${item}<`), `${name}: нет «${item}»`);
      for (const item of ['>Сводка<', '>Управление<', '>Сегодня<', '>Заказы<', '>Реестры<', '>Выплаты<', 'Внутренняя переписка']) {
        assert.ok(!html.includes(item), `${name}: ${item}`);
      }
    }
  });

  it('ни строки реестра рекламы: кампании, выводы, предложения, документы', () => {
    const needles = [
      ...ADS_REGISTRY.campaigns.map((campaign) => campaign.name),
      ...ADS_REGISTRY.conclusions.map((item) => item.text.slice(0, 60)),
      ...ADS_REGISTRY.works.map((item) => item.title),
      ...ADS_REGISTRY.proposals.map((item) => item.title),
      ...ADS_REGISTRY.docs.map((doc) => doc.title),
      'Бюджет теста',
      'Заявки с посадочных',
    ].filter((needle) => needle.trim().length >= 20);
    assert.ok(needles.length > 10, 'перечень образцов реестра пуст — проверка ничего не ловит');
    for (const name of [...pages(), 'prototype.css']) {
      const html = text(name);
      for (const needle of needles) assert.ok(!html.includes(needle), `${name}: «${needle}»`);
    }
  });
});

describe('демо-кабинет: полоса, ссылки, индексация (Р-1033)', () => {
  it('вместо полосы прототипа — подпись и «Оставить заявку» на форму сайта', () => {
    for (const name of pages()) {
      const html = text(name);
      assert.ok(html.includes('<strong>Демонстрация на вымышленных данных.</strong>'), name);
      assert.ok(html.includes('<a class="pt-demo-cta" href="https://prodisser.ru/#request">Оставить заявку</a>'), name);
      // Переключатель ролей прототипа: «Куратор» здесь не ищется — клиент
      // видит куратора своей работы на её карточке.
      for (const trace of ['pt-bar', 'pt-role', 'Артборды', 'вход как', 'Прототип кабинета', '>Руководитель<', 'pd-fb']) {
        assert.ok(!html.includes(trace), `${name}: ${trace}`);
      }
    }
  });

  it('каждая внутренняя ссылка ведёт на файл копии; внешние — только на сайт', () => {
    const broken: string[] = [];
    for (const name of pages()) {
      const file = path.join(DEMO, name);
      for (const [, target] of text(name).matchAll(/href="([^"]*)"/gu)) {
        if (target!.startsWith('#') || target!.startsWith('mailto:')) continue;
        if (/^[a-z]+:/u.test(target!)) {
          if (!target!.startsWith('https://prodisser.ru/')) broken.push(`${name} → ${target}`);
          continue;
        }
        const full = path.resolve(path.dirname(file), target!.split('#')[0]!);
        if (target!.endsWith('/') || !existsSync(full) || !full.startsWith(DEMO + path.sep)) broken.push(`${name} → ${target}`);
      }
    }
    assert.deepEqual(broken, []);
  });

  it('закрыт от поиска: noindex на каждом экране и строка в robots.txt', async () => {
    for (const name of pages()) assert.ok(text(name).includes('<meta name="robots" content="noindex, nofollow">'), name);
    const { robotsTxt } = await import('../src/app/robots.txt/body.ts');
    const lines = robotsTxt({ demoStand: false, base: 'https://prodisser.ru' }).split('\n');
    assert.ok(lines.includes('Disallow: /demo-cabinet/'));
    assert.ok(lines.includes('Disallow: /cabinet-preview/'), 'приёмочная копия закрыта, как прежде');
  });

  it('копия совпадает с выводом сборщика: руками её не правят', async () => {
    const tool = pathToFileURL(path.join(ROOT, 'tools', 'cabinet-portable.mjs')).href;
    const { buildDemo } = (await import(tool)) as { buildDemo: (out: string) => unknown };
    const out = mkdtempSync(path.join(os.tmpdir(), 'demo-cabinet-'));
    try {
      const log = console.log;
      console.log = () => {};
      try {
        buildDemo(out);
      } finally {
        console.log = log;
      }
      assert.deepEqual(files(out), files(DEMO));
      for (const name of files(out)) {
        if (name.startsWith('fonts/')) continue;
        if (name.startsWith('downloads/')) {
          assert.ok(readFileSync(path.join(DEMO, name)).equals(readFileSync(path.join(out, name))), name);
          continue;
        }
        assert.equal(readFileSync(path.join(DEMO, name), 'utf8'), readFileSync(path.join(out, name), 'utf8'), name);
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
