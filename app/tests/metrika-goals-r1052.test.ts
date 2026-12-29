/**
 * Промежуточные цели Метрики для Директа и полная политика содержимого для
 * счётчика (решение Р-1052).
 *
 * - Цели — шаги к заявке: открыто окно вопросов, нажат телефон, нажат
 *   Telegram, открыто окно заявки. По ним стратегия Директа учится, пока
 *   заявок мало; цель `lead` (Р-409) остаётся главной.
 * - Цели ставятся при том же условии, что `lead`: счётчик включён, это не
 *   кабинет, посетитель согласился. В цели — факт, адрес страницы и место
 *   ссылки; ни контактов, ни текста.
 * - Политика содержимого с номером счётчика открывает всё, что нужно
 *   сценарию Метрики (`yastatic.net`, `blob:`, `wss://mc.yandex.ru`); без
 *   номера остаётся закрытой полностью.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { STEP_GOALS, contactKind, contactPlace } from '../src/lib/metrika-goals.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

describe('промежуточные цели Метрики (Р-1052)', () => {
  const metrika = read('app', 'src', 'components', 'Metrika.tsx');

  it('цели с постоянными идентификаторами; `lead` прежний', () => {
    assert.deepEqual(
      { ...STEP_GOALS },
      {
        question: 'question_open', phone: 'contact_phone', telegram: 'contact_telegram', request: 'request_open',
        // Р-1087: почта, начало заполнения, анкета эксперта.
        email: 'contact_email', start: 'form_start', expert: 'expert_sent',
      },
    );
    assert.match(metrika, /export const LEAD_GOAL = 'lead';/u);
    assert.ok(!Object.values(STEP_GOALS).includes('lead' as never));
  });

  it('вид ссылки: телефон, почта, Telegram практики, остальное — не контакт', () => {
    assert.equal(contactKind('tel:+74951234567'), 'phone');
    assert.equal(contactKind(' TEL:+7 495 '), 'phone');
    assert.equal(contactKind('https://t.me/prodisser'), 'telegram');
    assert.equal(contactKind('https://t.me/prodisser/'), 'telegram');
    assert.equal(contactKind('mailto:info@example.ru'), 'email');
    for (const href of [
      null,
      undefined,
      '',
      '#request',
      '/contacts',
      'http://t.me/prodisser',
      'https://t.me/prodisser/123',
      'https://t.me/joinchat/abc?x=1',
      'https://t.me.example.ru/prodisser',
    ]) {
      assert.equal(contactKind(href), null, String(href));
    }
  });

  it('место ссылки без DOM — «page»; в DOM — окно вопросов, подвал или страница', () => {
    assert.equal(contactPlace(null), 'page');
    assert.equal(contactPlace({ closest: () => ({}) }), 'page');
    const source = read('app', 'src', 'lib', 'metrika-goals.ts');
    assert.match(source, /link\.closest\('\.pd-qa'\) !== null\) return 'question';/u);
    assert.match(source, /link\.closest\('footer'\) !== null\) return 'footer';/u);
  });

  it('цели ставятся только при включённом счётчике, вне кабинета и после согласия', () => {
    const block = metrika.slice(metrika.indexOf('// Промежуточные цели (Р-1052)'));
    assert.match(block, /^[^]*?if \(!METRIKA_ID \|\| cabinet \|\| choice !== 'yes'\) return;/u);
    assert.match(block, /if \(typeof ym === 'function'\) ym\(Number\(METRIKA_ID\), 'reachGoal', name, \{ page: window\.location\.pathname, \.\.\.params \}\);/u);
  });

  it('окно вопросов — одна цель за просмотр; окно заявки — по метке блокировки прокрутки', () => {
    assert.match(metrika, /import \{ QUESTION_OPEN_EVENT \} from '\.\/QuestionButton';/u);
    assert.match(metrika, /if \(asked\) return;\s+asked = true;\s+goal\(STEP_GOALS\.question, \{\}\);/u);
    assert.match(metrika, /const now = html\.classList\.contains\('pd-rq-lock'\);\s+if \(now && !locked\) goal\(STEP_GOALS\.request, \{\}\);/u);
    assert.match(read('app', 'src', 'components', 'QuestionButton.tsx'), /new CustomEvent\(QUESTION_OPEN_EVENT\)|new Event\(QUESTION_OPEN_EVENT\)/u);
    assert.match(read('app', 'src', 'components', 'RequestDialog.tsx'), /pd-rq-lock/u);
  });

  it('в параметры целей не попадает ничего из ссылки, кроме вида и места', () => {
    const block = metrika.slice(metrika.indexOf('// Промежуточные цели (Р-1052)'), metrika.indexOf('if (!METRIKA_ID || cabinet || choice === undefined)'));
    assert.match(block, /goal\(STEP_GOALS\[kind\], \{ place: contactPlace\(link\) \}\);/u);
    assert.doesNotMatch(block, /textContent|innerText|getAttribute\('href'\)\s*\}/u);
  });
});

describe('политика содержимого для счётчика (Р-1052)', () => {
  type Rule = { source: string; headers: { key: string; value: string }[] };
  const csp = async (id: string | undefined, tag: string): Promise<string> => {
    const before = process.env.NEXT_PUBLIC_METRIKA_ID;
    if (id === undefined) delete process.env.NEXT_PUBLIC_METRIKA_ID;
    else process.env.NEXT_PUBLIC_METRIKA_ID = id;
    try {
      const { default: config } = await import(`../next.config.mjs?r1052=${tag}`);
      const rules = (await config.headers()) as Rule[];
      const value = rules.find((r) => r.source === '/:path*')?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;
      assert.ok(value, 'нет заголовка политики');
      return value;
    } finally {
      if (before === undefined) delete process.env.NEXT_PUBLIC_METRIKA_ID;
      else process.env.NEXT_PUBLIC_METRIKA_ID = before;
    }
  };
  const directive = (policy: string, name: string) =>
    policy.split('; ').find((d) => d === name || d.startsWith(`${name} `)) ?? '';

  it('с номером: модули, кадры blob:, сокет и картинки Метрики разрешены', async () => {
    const policy = await csp('114837985', 'on');
    assert.equal(directive(policy, 'script-src'), "script-src 'self' 'unsafe-inline' https://mc.yandex.ru https://yastatic.net");
    assert.equal(directive(policy, 'connect-src'), "connect-src 'self' https://mc.yandex.ru wss://mc.yandex.ru");
    assert.equal(directive(policy, 'frame-src'), 'frame-src blob: https://mc.yandex.ru');
    assert.equal(directive(policy, 'child-src'), "child-src 'self' blob: https://mc.yandex.ru");
    assert.equal(directive(policy, 'img-src'), "img-src 'self' data: https://mc.yandex.ru");
    assert.equal(directive(policy, 'frame-ancestors'), "frame-ancestors 'none'");
  });

  it('без номера политика закрыта: ни одного адреса Яндекса', async () => {
    const policy = await csp(undefined, 'off');
    assert.doesNotMatch(policy, /yandex|yastatic|blob:|wss:/u);
    assert.equal(directive(policy, 'frame-src'), "frame-src 'none'");
    assert.equal(directive(policy, 'child-src'), '');
    assert.equal(directive(policy, 'script-src'), "script-src 'self' 'unsafe-inline'");
    assert.equal(directive(policy, 'connect-src'), "connect-src 'self'");
  });
});
