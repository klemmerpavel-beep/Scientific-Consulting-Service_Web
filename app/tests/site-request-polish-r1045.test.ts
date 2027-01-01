/**
 * Доводка раздела заявки посадочных, «Контактов» и «Инструментов» (Р-1045;
 * дополняет Р-1046; проверка выпуска «Конверсия-1» 02.12.2026).
 *
 * - Строка не начинается с тире: в текстах раздела `#request` перед «—»
 *   стоит неразрывный пробел (Р-1005). Форма и блок «Что будет дальше» при
 *   ней — копия формы-образца (тест Р-1046), их тексты правило не трогает:
 *   отметки согласия и подсказки заморожены (152-ФЗ).
 * - Подсказки полей не обрезаются сильнее, чем в образце: до 480 px боковые
 *   поля раздела 12 px и карточки формы 10 px — в сумме столько же, сколько
 *   поле карточки образца (22 px), и поле ввода равно полю образца
 *   «Студентам» и «Компаниям» (304 px на 390, 274 px на 360).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const LANDINGS = ['CandidatePage', 'ArticlePage', 'NormPage', 'PredefensePage', 'ExpertisePage', 'MasterPage', 'DefensePage', 'RemarksPage', 'NiokrPage', 'PatentPage', 'GrantPage'] as const;
const PAGES = [...LANDINGS, 'ContactsPage', 'ToolsPage', 'CheckPage'] as const;

/** Раздел `#request` без комментариев и без формы с блоком благодарности при ней (их сверяет с образцом тест Р-1046). */
function sectionText(html: string): string {
  const start = html.indexOf('<section id="request"');
  assert.ok(start >= 0, 'нет раздела id="request"');
  const section = html.slice(start, html.indexOf('</section>', start)).replace(/<!--[\s\S]*?-->/gu, '');
  const form = /<form[\s\S]*?<\/form>(?:\n<sc-if value="\{\{ sent\w* \}\}"[\s\S]*?<\/sc-if>)?/u.exec(section);
  assert.ok(form, 'нет формы в разделе заявки');
  return section.replace(form[0], '');
}

describe('раздел заявки: строка не начинается с тире (Р-1045)', () => {
  for (const page of PAGES) {
    it(page, () => {
      const text = sectionText(read('design', `${page}.dc.html`));
      const bad = [...text.matchAll(/.{0,30}[ \t\n]—.{0,12}/gu)].map((m) => m[0]);
      assert.deepEqual(bad, [], 'обычный пробел или перенос строки перед тире');
    });
  }
});

describe('раздел заявки до 480 px: поле ввода не уже, чем в образце (Р-1045)', () => {
  const RULE = '@media (max-width:480px){.sv-more{padding-left:12px!important;padding-right:12px!important}.sv-more>form:not(.pd-rq-open){padding-left:10px!important;padding-right:10px!important}}';

  for (const page of LANDINGS) {
    it(page, () => {
      const html = read('design', `${page}.dc.html`);
      assert.ok(html.includes(RULE), 'нет правила полей раздела заявки до 480 px');
      assert.match(html, /<section id="request"[^>]*class="sv-more"/u);
      assert.ok(html.includes('.doc-pad{padding-left:20px!important;padding-right:20px!important}'), 'поля страницы до 480 px — 20 px, как у образца');
    });
  }

  it('сумма полей равна полю карточки образца', () => {
    const [section, card] = [...RULE.matchAll(/padding-left:(\d+)px/gu)].map((m) => Number(m[1]));
    for (const sample of ['StudentsPage', 'BusinessPage']) {
      const html = read('design', `${sample}.dc.html`);
      const m = /<form [^>]*padding:20px (\d+)px;/u.exec(html.slice(html.indexOf('<section id="request"')));
      assert.ok(m, sample);
      assert.equal(section! + card!, Number(m[1]), sample);
    }
  });
});
