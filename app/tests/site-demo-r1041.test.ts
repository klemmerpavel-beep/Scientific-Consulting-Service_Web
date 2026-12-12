/**
 * Кнопка «Открыть демо-кабинет» (Р-1041; решение владельца 29.11.2026 —
 * аудит конверсии, п. 3.6; ответы 30.11.2026 на В-7 «Только экраны клиента»
 * и 02.12.2026 «Условные суммы»).
 *
 * В разделе «Как это выглядит внутри» главной, «Аспирантам», «Студентам» и
 * «Компаниям» под вкладками экранов — вторичная кнопка (Р-627), ссылка в
 * новой вкладке (`target="_blank"`, `rel="noopener"`) на вход демо-копии
 * кабинета `/demo-cabinet/projects/index.html` (Р-1033); под ней подпись
 * 14 px «Демонстрация на вымышленных данных, откроется в новой вкладке».
 * Где под вкладками стоит «Оставить заявку» (Р-616), она идёт первой.
 *
 * Адрес в макете относительный и приводит к копии и на боевом сайте
 * (страницы без косой черты в конце: `/`, `/main`), и в статической витрине
 * в подпапке GitHub Pages (`<base>/`, `<base>/main/`): абсолютный
 * `/demo-cabinet/…` в витрине ушёл бы в корень домена, мимо копии.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const ENTRY = '/demo-cabinet/projects/index.html';
const NOTE = 'Демонстрация на вымышленных данных, откроется в новой вкладке';
const PAGES = [
  { layout: 'StartPage', component: 'StartPage', route: '/', request: true },
  { layout: 'MainPage', component: 'PostgradPage', route: '/main', request: true },
  { layout: 'StudentsPage', component: 'StudentsPage', route: '/students', request: false },
  { layout: 'BusinessPage', component: 'BusinessPage', route: '/business', request: true },
] as const;

/** Часть раздела «Как это выглядит внутри» под вкладками: от панели до конца раздела. */
function underTabs(src: string): string {
  const start = src.indexOf('<section id="inside"');
  assert.ok(start >= 0, 'нет раздела #inside');
  const end = src.indexOf('</section>', start);
  const panel = src.indexOf('id="pd-in-panel"', start);
  assert.ok(panel > start && panel < end, 'нет панели вкладок в разделе');
  return src.slice(panel, end);
}

function demoLinks(part: string): string[] {
  return [...part.matchAll(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>/gu)]
    .map((m) => m[0])
    .filter((a) => a.includes('Открыть демо-кабинет'));
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'u'))?.[1];

describe('Р-1041: кнопка «Открыть демо-кабинет»', () => {
  it('вход демо-копии лежит в public и не убирается из витрины', () => {
    assert.ok(existsSync(path.join(ROOT, 'app', 'public', ENTRY)), `нет файла app/public${ENTRY}`);
    const preview = read('app', 'scripts', 'build-preview.mjs');
    assert.doesNotMatch(preview, /['"]public\/demo-cabinet['"]/u, 'сборка витрины убирает демо-копию');
  });

  for (const page of PAGES) {
    describe(page.layout, () => {
      const src = read('design', `${page.layout}.dc.html`);
      const part = underTabs(src);
      const links = demoLinks(part);

      it('под вкладками ровно одна кнопка, в новой вкладке с rel="noopener"', () => {
        assert.equal(links.length, 1, 'кнопок «Открыть демо-кабинет» под вкладками');
        const open = links[0].slice(0, links[0].indexOf('>') + 1);
        assert.equal(attr(open, 'target'), '_blank');
        assert.ok((attr(open, 'rel') ?? '').split(/\s+/u).includes('noopener'), 'rel без noopener');
        assert.equal(demoLinks(src).length, 1, 'кнопка демо вне раздела');
      });

      it('адрес ведёт на вход копии на сайте и в витрине в подпапке', () => {
        const href = attr(links[0], 'href') ?? '';
        const site = new URL(href, `https://prodisser.ru${page.route}`).pathname;
        assert.equal(site, ENTRY, `сайт: ${href}`);
        const shelf = page.route === '/' ? '/' : `${page.route}/`;
        const preview = new URL(href, `https://owner.github.io/repo${shelf}`).pathname;
        assert.equal(preview, `/repo${ENTRY}`, `витрина: ${href}`);
      });

      it('вторичная кнопка Р-627: без заливки, рамка прозрачная, при наведении — цвета текста', () => {
        const open = links[0].slice(0, links[0].indexOf('>') + 1);
        const style = attr(open, 'style') ?? '';
        assert.match(style, /background:transparent/u);
        assert.match(style, /border:1px solid transparent/u);
        assert.match(style, /border-radius:999px/u);
        assert.match(style, /min-height:44px/u);
        assert.equal(attr(open, 'style-hover'), 'border-color:var(--pd-ink)');
      });

      it('под кнопкой подпись 14 px с неразрывными пробелами', () => {
        const after = part.slice(part.indexOf(links[0]) + links[0].length);
        const note = after.match(/<p\b[^>]*>([^<]*)<\/p>/u);
        assert.ok(note, 'нет подписи после кнопки');
        assert.equal(note[1], NOTE);
        assert.match(note[0], /font-size:14px/u);
        const id = attr(note[0], 'id');
        assert.ok(id && attr(links[0], 'aria-describedby') === id, 'кнопка не связана с подписью');
      });

      if (page.request) {
        it('«Оставить заявку» под вкладками идёт первой', () => {
          const rq = part.indexOf('<a href="#request"');
          assert.ok(rq >= 0 && rq < part.indexOf(links[0]), 'главная кнопка не первая');
        });
      }

      it('кнопка перенесена в компонент', () => {
        const tsx = read('app', 'src', 'components', 'pages', `${page.component}.tsx`);
        assert.ok(tsx.includes(`href="${attr(links[0], 'href')}"`), 'компонент не перенесён');
        assert.ok(tsx.includes(NOTE), 'нет подписи в компоненте');
      });
    });
  }
});
