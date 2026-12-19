/**
 * «Экспертам»: кнопки «Заполнить анкету» под «Кураторами» и «Шагами» сняты,
 * путь куратора — шесть шагов (решение Р-1068, замечания владельца 19.12.2026,
 * п. 6—7: «убрать кнопку заполнить анкету… карточек должно быть больше… не
 * только старт работ, но и отработка по проекту»).
 *
 * Отменяет кнопки Р-981. Анкета по-прежнему открывается из шапки, первого
 * экрана, тёмной панели «Как проходит этап работы» и «Географии».
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { bind } from './helpers/short-words.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

/** Раздел по началу открывающего тега — до его конца. */
const section = (source: string, head: RegExp) => {
  const at = source.search(head);
  assert.ok(at > 0, `нет раздела ${head}`);
  return source.slice(at, source.indexOf('</section>', at));
};

describe('«Экспертам»: без кнопок анкеты в «Кураторах» и «Шагах», путь из шести шагов (Р-1068)', () => {
  for (const [where, source] of [
    ['макет', read('design', 'ExpertsPage.dc.html')],
    ['компонент', read('app', 'src', 'components', 'pages', 'ExpertsPage.tsx')],
  ] as const) {
    it(`${where}: под полосой «Автором работы…» и под шагами кнопки нет`, () => {
      const who = section(source, /<section (?:className="[^"]*" )?id="who"/u);
      const strip = bind('Писать работу за клиента куратор не берётся.</span></p>');
      const at = who.lastIndexOf(strip);
      assert.ok(at > 0, 'нет полосы «Автором работы всегда остаётся клиент…»');
      assert.doesNotMatch(who.slice(at), /href="#anketa"/u, 'под полосой снова кнопка анкеты');
      const join = section(source, /<section class(?:Name)?="[^"]*" aria-labelledby="ex-steps-title"/u);
      assert.doesNotMatch(join, /href="#anketa"/u, 'под шагами снова кнопка анкеты');
    });
  }

  it('шагов шесть: от анкеты до вознаграждения', () => {
    const html = read('design', 'ExpertsPage.dc.html');
    const join = section(html, /<section class="[^"]*" aria-labelledby="ex-steps-title"/u);
    const list = join.slice(join.indexOf('<ol class="ex-steps"'), join.indexOf('</ol>'));
    assert.equal((list.match(/<li\b/gu) ?? []).length, 6);
    for (const step of ['Назначение на', 'Этапы и', 'Вознаграждение']) assert.ok(list.includes(step) || list.includes(bind(step)), `нет шага «${step}»`);
  });

  it('кнопок к анкете четыре, все подписаны «Заполнить анкету»', () => {
    const html = read('design', 'ExpertsPage.dc.html');
    const links = [...html.matchAll(/<a [^>]*href="#anketa"[^>]*>([^<]*)</gu)].map((m) => m[1]);
    assert.equal(links.length, 4, 'кнопок к анкете не четыре: шапка, первый экран, тёмная панель, «География»');
    assert.ok(links.every((l) => l === 'Заполнить анкету'));
  });
});
