/**
 * «Оставить заявку» в шапке посадочных и закреплённая полоса (решение
 * Р-1030; аудит конверсии 29.11.2026, пункт 1.2; ответ владельца
 * 29.11.2026). Посадочные — цель объявлений, на телефоне 6,4—7,4 экрана при
 * двух кнопках заявки: полоса Р-609 держит кнопку на любой ширине (уточняет
 * порог «семь экранов» Р-609 и Р-948; шапка Р-1016 — только «Личный
 * кабинет» — дополнена кнопкой).
 *
 * Договор `StickyBar` прежний: `header[data-pd-stick]`, вордмарк
 * `a[aria-label]`, ровно одна кнопка `a[data-pd-stick-cta]`, первый экран —
 * первый `main > section`.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const LANDINGS = {
  CandidatePage: 'main', ArticlePage: 'main', NormPage: 'main', PredefensePage: 'main', ExpertisePage: 'main',
  MasterPage: 'students', DefensePage: 'students', RemarksPage: 'students',
  NiokrPage: 'business', PatentPage: 'business', GrantPage: 'business',
} as const;

const headerOf = (html: string) => /<header[\s\S]*?<\/header>/u.exec(html)![0];

describe('шапка посадочных: кнопка заявки и закреплённая полоса (Р-1030)', () => {
  for (const [design, parent] of Object.entries(LANDINGS)) {
    const html = read('design', `${design}.dc.html`);
    const tsx = read('app', 'src', 'components', 'pages', `${design}.tsx`);

    it(`${design}: шапка с меткой полосы; вордмарк, «Личный кабинет» и одна отмеченная кнопка «Оставить заявку»`, () => {
      const header = headerOf(html);
      assert.match(header, /^<header data-pd-stick class="doc-head doc-pad"/u);
      assert.equal((html.match(/data-pd-stick-cta/gu) ?? []).length, 1, 'отмеченная кнопка — одна на странице');
      assert.match(header, /<a href="\.\/index\.html" aria-label="ProDisser — на главную"/u);
      assert.match(header, /<a href="\.\/cabinet\.html" class="pd-cabinet"[^>]*>Личный кабинет<\/a>/u);
      const cta = /<a data-pd-stick-cta class="sv-headcta" href="([^"]+)"[^>]*>Оставить заявку<\/a>/u.exec(header);
      assert.ok(cta, 'нет кнопки заявки в шапке');
      // Своя форма (Р-1046) — к ней, окно заявки; до её переноса — на форму разводящей страницы.
      const own = html.includes('<section id="request"');
      assert.equal(cta[1], own ? '#request' : `./${parent}.html#request`);
      assert.ok(tsx.includes('data-pd-stick={true}') && tsx.includes('data-pd-stick-cta={true}'));
    });

    it(`${design}: кнопка шапки — исполнение кнопки шапки главной; до 560 px «Личный кабинет» второй строкой, до 430 px — 12 px и поля 16 px`, () => {
      const cta = /<a data-pd-stick-cta[^>]*>/u.exec(html)![0];
      for (const part of ['min-height:44px', 'background:var(--pd-ink)', 'color:var(--pd-ink-inverse)', 'font-size:15px', 'font-weight:600', 'border-radius:999px']) {
        assert.ok(cta.includes(part), part);
      }
      assert.match(html, /@media \(max-width:560px\)\{header\.doc-head\{display:grid!important;[^}]*\}\.sv-head\{display:contents!important\}\.sv-headcta\{grid-column:2;grid-row:1\}\.sv-head \.pd-cabinet\{grid-column:1;grid-row:2;/u);
      assert.match(html, /@media \(max-width:430px\)\{\.sv-headcta\{font-size:12px!important;padding:12px 16px!important\}\}/u);
      // «Личный кабинет» не прячется ни на какой ширине (Р-268, Р-318).
      assert.doesNotMatch(html, /\.pd-cabinet\{[^}]*display:none/u);
      assert.doesNotMatch(html, /\.sv-headcta\{[^}]*display:none/u);
    });

    it(`${design}: первый main > section — навигационная цепочка и первый экран с h1`, () => {
      const main = html.slice(html.indexOf('<main'));
      const first = /^<main[^>]*>\n(?:<!--[\s\S]*?-->\n)?<section>\n([\s\S]*?)\n<\/section>/u.exec(main);
      assert.ok(first, 'первый экран не обёрнут в <section>');
      assert.match(first[1]!, /^<nav aria-label="Навигационная цепочка"/u);
      assert.equal((first[1]!.match(/<h1\b/gu) ?? []).length, 1);
      assert.doesNotMatch(first[1]!, /<section\b/u);
    });
  }

  it('«Контакты» и «Инструменты» — без полосы: форма на странице видна без окна', () => {
    for (const design of ['ContactsPage', 'ToolsPage']) assert.doesNotMatch(read('design', `${design}.dc.html`), /data-pd-stick/u, design);
  });

  it('договор StickyBar прежний: шапка, кнопка, первый раздел', () => {
    const bar = read('app', 'src', 'components', 'StickyBar.tsx');
    assert.ok(bar.includes("header[data-pd-stick]") && bar.includes('a[data-pd-stick-cta]'));
  });
});
