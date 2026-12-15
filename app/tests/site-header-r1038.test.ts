/**
 * Шапка главной на телефоне и вход на «Экспертам» из подвала (Р-1038,
 * решение владельца 29.11.2026 — аудит конверсии, п. 1.5; находки Н-06, Н-14).
 *
 * - В шапках главной, «Аспирантам», «Студентам» и «Компаниям» — пункт
 *   «Стать экспертом» перед «Личным кабинетом» (Р-588; снимался Р-1038,
 *   возвращён Р-1055 по замечанию владельца 15.12.2026); в подвале каждой
 *   из них — ещё одна ссылка, в строке ссылок (Р-1038, пересматривает Р-601).
 * - Кнопка «Оставить заявку» в шапке главной видна на любой ширине: ни одно
 *   правило `max-width` её не прячет (меняет Р-268 для главной). До 560 px
 *   шапка в две строки — вордмарк и кнопка, ниже «Личный кабинет»; до 430 px
 *   кнопка 12 px, поля 16 px.
 * - Заголовок окна заявки трёх разводящих страниц — метка `data-pd-rq-title`
 *   раздела `#request` (договорённость исполнителей выпуска «Конверсия-1»,
 *   п. 2; уточняет Р-484); на главной метки нет.
 * - Строки благодарности форм четырёх страниц — без срока ответа: срок
 *   добавляет окно «Спасибо!» (Р-1035).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const PAGES = [
  ['StartPage', 'StartPage'], ['MainPage', 'PostgradPage'],
  ['StudentsPage', 'StudentsPage'], ['BusinessPage', 'BusinessPage'],
] as const;

/** Шапка: от `<header` до `</header>`. */
export function header(src: string): string {
  const at = src.indexOf('<header');
  assert.ok(at >= 0, 'нет шапки');
  return src.slice(at, src.indexOf('</header>', at));
}
const footer = (src: string) => src.slice(src.indexOf('<footer'), src.indexOf('</footer>'));
/** Без комментариев: в них решения упоминаются по имени. */
const bare = (src: string) => src.replace(/<!--[\s\S]*?-->/gu, '');

/** Тела всех правил `@media (max-width:N)`: [N, тело]. */
export function narrowRules(src: string): Array<[number, string]> {
  const out: Array<[number, string]> = [];
  for (const m of src.matchAll(/@media \(max-width:(\d+)px\)\{/gu)) {
    let depth = 1; let i = m.index! + m[0].length; const from = i;
    while (depth && i < src.length) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; i++; }
    out.push([Number(m[1]), src.slice(from, i - 1)]);
  }
  return out;
}

/** Правила внутри медиа-блока, прячущие кнопку шапки главной. */
export function hidesHeadCta(body: string): string[] {
  return [...body.matchAll(/([^{}]*)\{([^{}]*)\}/gu)]
    .filter(([, sel, decl]) => /\.pd-headcta(?![\w-])/u.test(sel) && /display:\s*none|visibility:\s*hidden|opacity:\s*0(?![.\d])/u.test(decl))
    .map(([, sel]) => sel.trim());
}

describe('«Стать экспертом» в шапке и в подвале (Р-1055, пересматривает Р-1038)', () => {
  for (const [page, component] of PAGES) {
    const src = bare(read('design', `${page}.dc.html`));
    const tsx = read('app', 'src', 'components', 'pages', `${component}.tsx`);

    it(`${page}: в шапке одна ссылка «Стать экспертом» → /experts перед «Личным кабинетом»`, () => {
      const head = header(src);
      assert.equal((head.match(/<a href="\.\/experts\.html"[^>]*>Стать экспертом<\/a>/gu) ?? []).length, 1, 'макет');
      assert.ok(head.indexOf('experts.html') < head.indexOf('cabinet.html'), 'порядок Р-588: «Стать экспертом», затем «Личный кабинет»');
      assert.equal((header(tsx).match(/href="\/experts"/gu) ?? []).length, 1, 'компонент');
    });

    it(`${page}: в подвале одна ссылка «Стать экспертом» → /experts`, () => {
      assert.equal((footer(src).match(/<a href="\.\/experts\.html"[^>]*>Стать экспертом<\/a>/gu) ?? []).length, 1, 'макет');
      assert.equal((footer(tsx).match(/href="\/experts"/gu) ?? []).length, 1, 'компонент');
      assert.equal((src.match(/experts\.html/gu) ?? []).length, 2, 'ссылки на «Экспертам» — в шапке и в подвале, других нет');
    });

    it(`${page}: «Личный кабинет» в шапке остаётся (Р-268, Р-318)`, () => {
      assert.match(header(src), /href="\.\/cabinet\.html"[^>]*>Личный кабинет<\/a>/u);
    });
  }

  it('«Экспертам»: ссылки на саму себя в подвале нет', () => {
    assert.doesNotMatch(footer(read('design', 'ExpertsPage.dc.html')), /Стать экспертом/u);
  });
});

describe('шапка главной на телефоне (Р-1038)', () => {
  const src = read('design', 'StartPage.dc.html');
  const rules = narrowRules(src);

  it('кнопка заявки в шапке — одна, с меткой полосы', () => {
    const head = header(src);
    assert.equal((head.match(/<a data-pd-stick-cta class="pd-headcta" href="#request"[^>]*>Оставить заявку<\/a>/gu) ?? []).length, 1);
    assert.match(head, /<header data-pd-stick="narrow"/u, 'полоса narrow (Р-948) остаётся');
  });

  it('ни одно правило max-width не прячет кнопку заявки', () => {
    assert.ok(rules.length > 10, 'разбор медиа-правил не нашёл блоков');
    for (const [w, body] of rules) assert.deepEqual(hidesHeadCta(body), [], `до ${w} px кнопка шапки скрыта`);
  });

  it('до 560 px — две строки: вордмарк и кнопка, ниже «Личный кабинет»', () => {
    const body = rules.filter(([w]) => w === 560).map(([, b]) => b).join('');
    assert.match(body, /header\.pd-pad\{flex-wrap:wrap;row-gap:0!important\}/u, 'встроенный gap 24 px дал бы два промежутка вокруг разрыва');
    assert.match(body, /header\.pd-pad::after\{content:"";order:2;flex:0 0 100%;height:0\}/u, 'нет разрыва строки');
    assert.match(body, /\.pd-head\{display:contents!important\}/u);
    assert.match(body, /\.pd-headcta\{order:1\}/u);
    assert.match(body, /\.pd-cabinet\{order:3;/u);
  });

  it('до 430 px — кнопка 12 px, поля 16 px', () => {
    const body = rules.filter(([w]) => w === 430).map(([, b]) => b).join('');
    assert.match(body, /\.pd-headcta\{font-size:12px!important;padding:0 16px!important\}/u);
  });

  it('до 380 px промежуток 12 px и поля пунктов 8 px, до 340 px поля кнопки 14 px (Р-1055)', () => {
    const at380 = rules.filter(([w]) => w === 380).map(([, b]) => b).join('');
    assert.match(at380, /header\.pd-pad\{column-gap:12px!important\}/u);
    assert.match(at380, /\.pd-cabinet\{margin-left:-8px;padding:0 8px!important\}/u);
    const at340 = rules.filter(([w]) => w === 340).map(([, b]) => b).join('');
    assert.match(at340, /\.pd-headcta\{padding:0 14px!important\}/u);
  });

  it('проба: прежнее правило «до 480 px — скрыта» ловится', () => {
    const old = narrowRules('@media (max-width:480px){.pd-card{flex:0 0 86vw}.pd-headcta{display:none!important}}');
    assert.deepEqual(hidesHeadCta(old[0][1]), ['.pd-headcta']);
  });
});

describe('заголовок окна заявки и строки благодарности (Р-1038)', () => {
  const TITLES: Record<string, string | null> = {
    StartPage: null,
    MainPage: 'Заявка: сопровождение диссертации',
    StudentsPage: 'Заявка: диплом и ВКР',
    BusinessPage: 'Заявка от компании',
  };
  const SENT: Record<string, Record<string, string>> = {
    StartPage: { top: 'Заявка принята.', bottom: 'Заявка принята.' },
    MainPage: { top: 'Заявка принята\u00a0— свяжемся, чтобы согласовать разбор.', request: 'Заявка принята\u00a0— свяжемся, чтобы согласовать время консультации.' },
    StudentsPage: { top: 'Заявка принята.', main: 'Заявка принята. Предложим время консультации.' },
    BusinessPage: { top: 'Заявка принята.', main: 'Заявка принята. Менеджер пришлёт NDA.' },
  };

  for (const [page, component] of PAGES) {
    const src = read('design', `${page}.dc.html`);
    const tsx = read('app', 'src', 'components', 'pages', `${component}.tsx`);

    it(`${page}: метка заголовка окна у раздела #request`, () => {
      const section = src.match(/<section id="request"[^>]*>/u)?.[0];
      assert.ok(section, 'нет раздела #request');
      const title = section.match(/data-pd-rq-title="([^"]*)"/u)?.[1] ?? null;
      assert.equal(title, TITLES[page]);
      assert.equal((src.match(/data-pd-rq-title=/gu) ?? []).length, TITLES[page] ? 1 : 0, 'метка — одна, на разделе заявки');
      if (TITLES[page]) assert.ok(tsx.includes(`id="request" data-pd-rq-title="${TITLES[page]}"`), 'метка не перенесена в компонент');
    });

    it(`${page}: строки благодарности без срока ответа`, () => {
      for (const [key, text] of Object.entries(SENT[page])) {
        const m = src.match(new RegExp(`data-sent="${key}"[^>]*>\\s*(?:<span[^>]*></span>\\s*)?<span[^>]*>([^<]*)</span>`, 'u'));
        assert.ok(m, `нет строки data-sent="${key}"`);
        assert.equal(m[1], text, `data-sent="${key}"`);
      }
      assert.doesNotMatch(bare(src), /Заявка принята[^<]*(?:рабочее время|рабочего дня|Пн—Пт)/u);
    });
  }
});
