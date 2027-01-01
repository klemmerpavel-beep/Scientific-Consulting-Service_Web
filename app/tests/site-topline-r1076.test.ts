/**
 * Телефон и Telegram над шапкой (Р-1076, замечание владельца 23.12.2026) и
 * короткое уведомление о cookies (Р-1077).
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { DIRECT_TELEGRAM, PRACTICE_PHONE, PRACTICE_PHONE_HREF } from '../src/lib/practice-contacts.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
/** Правовые страницы не меняются (CONTRIBUTING, правило 3); у «Экспертам» нет и «Связаться». */
const WITHOUT = ['OfferPage', 'PrivacyPage', 'ConsentPage', 'ExpertsPage'];
const PAGES = readdirSync(path.join(ROOT, 'design'))
  .filter((name) => name.endsWith('.dc.html'))
  .map((name) => name.replace('.dc.html', ''))
  .filter((name) => read('design', `${name}.dc.html`).includes('<header'));

describe('строка контактов над шапкой (Р-1076)', () => {
  it('страниц со строкой — двадцать одна: девятнадцать и две «Разборов» (Р-1100)', () => {
    assert.equal(PAGES.filter((name) => !WITHOUT.includes(name)).length, 21);
  });

  for (const name of PAGES) {
    const src = read('design', `${name}.dc.html`);
    const line = src.match(/<nav class="pd-topline"[\s\S]*?<\/nav>\s*<header/u)?.[0];
    if (WITHOUT.includes(name)) {
      it(`${name}: строки нет`, () => assert.doesNotMatch(src, /pd-topline/u));
      continue;
    }
    it(`${name}: номер и Telegram — из practice-contacts, цель 44 px`, () => {
      assert.ok(line, 'строка стоит прямо перед шапкой');
      assert.ok(line.includes(`href="${PRACTICE_PHONE_HREF}"`));
      assert.ok(line.replace(/\u00a0/gu, ' ').includes(`>${PRACTICE_PHONE}</a>`));
      assert.ok(line.includes(`href="${DIRECT_TELEGRAM}"`));
      assert.match(src, /\.pd-topline a\{[^}]*min-height:44px/u);
    });
  }

  it('Метрика отличает нажатие в строке от нажатия на странице', () => {
    assert.match(read('app', 'src', 'lib', 'metrika-goals.ts'), /closest\('\.pd-topline'\) !== null\) return 'header'/u);
  });
});

describe('короткое уведомление о cookies (Р-1077)', () => {
  const metrika = read('app', 'src', 'components', 'Metrika.tsx');

  it('снаружи — одна фраза о согласии, полный текст — в свёртке', () => {
    const details = metrika.slice(metrika.indexOf('<details>'), metrika.indexOf('</details>'));
    assert.match(details, /Имя, контакты и содержание заявок ему не передаются\./u);
    const outside = metrika.slice(metrika.indexOf('data-pd-consent=""'), metrika.indexOf('<details>'));
    assert.match(outside, /С&nbsp;вашего согласия Яндекс\.Метрика сохранит cookies/u);
  });

  it('отказ и согласие — равные кнопки', () => {
    assert.equal((metrika.match(/\.\.\.btn,/gu) ?? []).length, 2);
  });
});
