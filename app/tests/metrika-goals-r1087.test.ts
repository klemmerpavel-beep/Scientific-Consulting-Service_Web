/**
 * Цели «почта», «начало заполнения» и «анкета эксперта» (решение Р-1087).
 *
 * Условие то же, что у `lead`: счётчик включён, не кабинет, согласие дано.
 * Анкета эксперта — своя цель: в `lead`, по которой учится Директ, она не
 * попадает. Введённое в поля не читается.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { EXPERT_SENT_EVENT, LEAD_FORM_FIELD } from '../src/lib/metrika-goals.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

describe('цели Метрики Р-1087', () => {
  const metrika = read('app', 'src', 'components', 'Metrika.tsx');
  const block = metrika.slice(
    metrika.indexOf('// Промежуточные цели (Р-1052)'),
    metrika.indexOf('if (!METRIKA_ID || cabinet || choice === undefined)'),
  );

  it('начало заполнения — один раз за просмотр, без чтения введённого', () => {
    assert.match(block, /if \(begun\) return;/u);
    assert.match(block, /document\.addEventListener\('input', onInput, true\)/u);
    assert.match(block, /document\.removeEventListener\('input', onInput, true\)/u);
    assert.doesNotMatch(block, /\.value|FormData|\.elements/u);
  });

  it('признак формы заявки есть у каждой формы заявки и только у них', () => {
    const attr = LEAD_FORM_FIELD.slice(1, -1);
    let leads = 0;
    for (const file of readdirSync(path.join(ROOT, 'design')).filter((f) => f.endsWith('Page.dc.html'))) {
      for (const [form] of read('design', file).matchAll(/<form[\s\S]*?<\/form>/gu)) {
        const handler = /onSubmit="\{\{ (\w+)/u.exec(form)?.[1] ?? '';
        const lead = /^submit/u.test(handler) && handler !== 'submitReview';
        assert.equal(form.includes(attr), lead, `${file}: ${handler}`);
        if (lead) leads += 1;
      }
    }
    assert.ok(leads > 0);
  });

  it('анкета эксперта сообщает о себе только после ответа сервера и не как заявка', () => {
    for (const source of [read('design', 'ExpertsPage.dc.html'), read('app', 'src', 'components', 'pages', 'ExpertsPage.tsx')]) {
      const send = source.slice(source.indexOf('sendApplication: async'));
      const event = send.indexOf(`new CustomEvent('${EXPERT_SENT_EVENT}')`);
      assert.ok(event > send.indexOf('if (res.ok && out.ok)'));
      assert.ok(event < send.indexOf('sent: true'));
    }
    assert.match(block, /const onExpert = \(\) => goal\(STEP_GOALS\.expert, \{\}\);/u);
  });
});
