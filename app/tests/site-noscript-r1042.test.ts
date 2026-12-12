/**
 * Содержимое вкладок видно без сценариев (Р-1042; решение владельца
 * 29.11.2026 — аудит конверсии, п. 4.4; находка Н-17).
 *
 * Правило таблицы стилей макета, которое прячет содержимое до действия
 * посетителя (`opacity:0` или `visibility:hidden`), имеет парное правило под
 * `@media (scripting:none)`, возвращающее содержимое на экран: без сценариев
 * действие невозможно. Не в счёт:
 * - ключевые кадры;
 * - поля ввода, спрятанные под своим оформлением (`… input`): их видимый вид —
 *   подпись-«чип» или зона перетаскивания на «Экспертам»;
 * - состояния, которые ставит только сценарий (`[data-flow="wait"]` — метку
 *   ставит `componentDidMount`, в разметке сборки её нет).
 * Поля-ловушки `company_website` прячутся встроенным стилем и остаются
 * скрытыми.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const PAGES = ['StartPage', 'MainPage', 'StudentsPage', 'BusinessPage', 'ExpertsPage'] as const;
const HIDES = /(?:^|;)\s*(?:opacity:\s*0(?![.\d])|visibility:\s*hidden)/u;
const EXEMPT = [/\binput$/u, /\[data-flow="wait"\]/u];

/** Таблица стилей макета без комментариев. */
function styles(src: string): string {
  return [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gu)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//gu, '');
}

/** Разбор верхнего уровня: [условие @-блока или '', селектор, объявления]. */
export function rules(css: string): Array<[string, string, string]> {
  const out: Array<[string, string, string]> = [];
  const walk = (text: string, at: string) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open < 0) break;
      const head = text.slice(i, open).trim();
      let depth = 1; let j = open + 1;
      while (depth && j < text.length) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++; }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith('@keyframes')) { /* пропуск */ } else if (head.startsWith('@')) walk(body, head); else out.push([at, head, body]);
      i = j;
    }
  };
  walk(css, '');
  return out;
}

/** Селекторы, прячущие содержимое вне `scripting:none`, без которых нет парного правила. */
export function unpaired(src: string): string[] {
  const all = rules(styles(src));
  const shown = all.filter(([at, , decl]) => /scripting:\s*none/u.test(at) && /opacity:\s*1/u.test(decl) && /visibility:\s*visible/u.test(decl))
    .flatMap(([, sel]) => sel.split(',').map((s) => s.trim()));
  return all
    .filter(([at, sel, decl]) => !/scripting:\s*none/u.test(at) && !/prefers-reduced-motion/u.test(at) && HIDES.test(decl))
    .flatMap(([, sel]) => sel.split(',').map((s) => s.trim()))
    .filter((sel) => !EXEMPT.some((re) => re.test(sel)) && !shown.includes(sel));
}

describe('содержимое видно без сценариев (Р-1042)', () => {
  for (const page of PAGES) {
    it(`${page}: у каждого правила, прячущего содержимое, есть парное под scripting:none`, () => {
      assert.deepEqual(unpaired(read('design', `${page}.dc.html`)), []);
    });
  }

  it('«Аспирантам»: панели «Диагностики» без сценариев — одна под другой', () => {
    const src = read('design', 'MainPage.dc.html');
    assert.ok(src.includes('@media (scripting:none){.pd-diag-pane{position:static;grid-area:auto;opacity:1;visibility:visible;transform:none}}'));
    const tsx = read('app', 'src', 'components', 'pages', 'PostgradPage.tsx');
    assert.ok(tsx.includes('@media (scripting:none){.pd-diag-pane{position:static;grid-area:auto;opacity:1;visibility:visible;transform:none}}'), 'правило не перенесено в компонент');
  });

  it('поля-ловушки остаются скрытыми', () => {
    for (const page of ['StartPage', 'MainPage', 'StudentsPage', 'BusinessPage'] as const) {
      const traps = read('design', `${page}.dc.html`).match(/<input type="text" name="company_website"[^>]*>/gu) ?? [];
      assert.ok(traps.length >= 1, page);
      for (const t of traps) assert.match(t, /opacity:0/u, `${page}: ловушка стала видимой`);
    }
  });

  it('проба: панель без парного правила ловится', () => {
    const src = read('design', 'MainPage.dc.html').replace(/@media \(scripting:none\)\{\.pd-diag-pane\{[^}]*\}\}/u, '');
    assert.deepEqual(unpaired(src), ['.pd-diag-pane']);
  });
});
