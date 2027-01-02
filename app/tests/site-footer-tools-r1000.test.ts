/**
 * Вход на «Инструменты» из подвала пяти содержательных страниц (Р-1000,
 * указание владельца 22.11.2026, С-9.2; разбор 20.11.2026, В-7, вариант 1).
 *
 * - В строке ссылок подвала `/`, `/main`, `/students`, `/business`,
 *   `/experts` первой стоит «Оформить список литературы по ГОСТ» →
 *   `/tools`, в исполнении соседних ссылок подвала (тот же `style` и
 *   `style-hover`, что у «Публичной оферты»). Шапки не меняются.
 * - На самой «Инструментах» подвал сайтовый (Р-995), ссылки на себя в нём нет.
 * - В строках подвала предлоги в одну-две буквы связаны со следующим словом
 *   неразрывным пробелом (Р-86): «в Telegram», «в рабочее время», «по всей
 *   России», «по ГОСТ»; с приёмки 22.11.2026 — и на «Инструментах», тексты
 *   подвалов шести страниц совпадают.
 * - Р-1038 (решение владельца 29.11.2026, аудит конверсии, п. 1.5): на четырёх
 *   клиентских страницах (`/`, `/main`, `/students`, `/business`) третьей в
 *   строке, после «Контактов», стоит «Стать экспертом» → `/experts`; на самой
 *   «Экспертам» и на «Инструментах» её нет. Шапки — `site-header-r1038`.
 * - Р-1103 (указание владельца 02.01.2027): «Инструменты» скрыты. Ссылок на
 *   `/tools` нет ни в подвалах, ни на страницах, первой в строке — «Контакты»;
 *   адрес переводит на «Нормоконтроль», в карте сайта его нет.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const PAGES = [
  ['StartPage', 'StartPage'], ['MainPage', 'PostgradPage'], ['StudentsPage', 'StudentsPage'],
  ['BusinessPage', 'BusinessPage'], ['ExpertsPage', 'ExpertsPage'],
] as const;
/** Р-1038: вход на «Экспертам» — в подвале четырёх клиентских страниц. */
const EXPERT = 'Стать экспертом';
const WITH_EXPERT = new Set<string>(['StartPage', 'MainPage', 'StudentsPage', 'BusinessPage']);
const LABEL = 'Оформить список литературы по ГОСТ';
/** Обычный пробел после предлога или союза в одну-две буквы. */
const LOOSE_IN_FOOTER = /(?<![\p{L}\d])(?:в|во|на|по|к|с|со|и|о|об|у|а|за|из|от|до)[ \t][\p{L}\d]/giu;

/** Подвал макета или компонента: от `<footer` до `</footer>`. */
export function footer(src: string): string {
  const at = src.indexOf('<footer');
  assert.ok(at >= 0, 'нет подвала');
  return src.slice(at, src.indexOf('</footer>', at));
}

/** Ссылки строки ссылок подвала (span с правовыми ссылками): [href, атрибуты, текст]. */
export function linkRow(foot: string): Array<[string, string, string]> {
  const row = foot.match(/<span style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;min-width:0">([\s\S]*?)<\/span>/u);
  assert.ok(row, 'нет строки ссылок подвала');
  return [...row[1].matchAll(/<a href="([^"]+)"([^>]*)>([^<]*)<\/a>/gu)].map((m) => [m[1], m[2], m[3]]);
}

describe('строка ссылок подвала без «Инструментов» (Р-1000, Р-1103)', () => {
  for (const [page, component] of PAGES) {
    const foot = footer(read('design', `${page}.dc.html`));

    it(`${page}: состав и порядок ссылок подвала, ссылки на «Инструменты» нет`, () => {
      const links = linkRow(foot);
      assert.deepEqual(links.map(([href, , text]) => [href, text]), [
        // Р-1015: вход на страницу контактов; с Р-1103 — первым в строке.
        ['./contacts.html', 'Контакты'],
        // Р-1038: следом — «Стать экспертом» на четырёх клиентских страницах.
        ...(WITH_EXPERT.has(page) ? [['./experts.html', EXPERT]] : []),
        ['./offer.html', 'Публичная оферта'],
        ['./privacy.html', 'Политика конфиденциальности'],
        ['./consent.html', 'Обработка персональных данных'],
        ['./privacy.html#cookies', 'Настройки cookies'],
      ]);
      const offer = links.find(([href]) => href === './offer.html')!;
      assert.equal(links[0]![1], offer[1], 'первая ссылка оформлена не как соседние ссылки подвала');
      assert.doesNotMatch(foot, /tools\.html/u, 'ссылка на скрытую страницу');
    });

    it(`${page}: в компоненте подвал начинается с «Контактов», ссылки на /tools нет`, () => {
      const tsx = footer(read('app', 'src', 'components', 'pages', `${component}.tsx`));
      // С Р-1038 на четырёх клиентских страницах за «Контактами» — «Стать экспертом».
      const expert = WITH_EXPERT.has(page) ? `<a className="[^"]+" href="/experts" style=\\{\\{[^}]*\\}\\}>${EXPERT}</a>` : '';
      assert.match(tsx, new RegExp(`<a className="[^"]+" href="/contacts" style=\\{\\{[^}]*\\}\\}>Контакты</a>${expert}<a className="[^"]+" href="/offer"`, 'u'));
      assert.doesNotMatch(tsx, /href="\/tools"/u);
    });

    it(`${page}: предлоги в строках подвала не отрываются от слова`, () => {
      const text = foot.replace(/<[^>]+>/gu, '\n');
      const loose = text.match(LOOSE_IN_FOOTER);
      assert.equal(loose, null, `обычный пробел после предлога: ${loose?.join(', ')}`);
      for (const part of ['в Telegram', 'в рабочее время', 'по всей России']) {
        assert.ok(text.includes(part), `нет «${part.replace(' ', '⍽')}»`);
      }
    });
  }

  it('«Инструменты»: в подвале нет ссылки на саму страницу', () => {
    const foot = footer(read('design', 'ToolsPage.dc.html'));
    assert.doesNotMatch(foot, /href="\.\/tools\.html"/u);
    assert.doesNotMatch(footer(read('app', 'src', 'components', 'pages', 'ToolsPage.tsx')), /href="\/tools"/u);
  });

  // Доработка после приёмки 22.11.2026: подвал «Инструментов» набран так же —
  // предлоги в его строках тоже связаны неразрывным пробелом.
  it('«Инструменты»: предлоги в строках подвала не отрываются от слова', () => {
    const text = footer(read('design', 'ToolsPage.dc.html')).replace(/<[^>]+>/gu, '\n');
    const loose = text.match(LOOSE_IN_FOOTER);
    assert.equal(loose, null, `обычный пробел после предлога: ${loose?.join(', ')}`);
  });

  it('тексты подвалов шести страниц совпадают (кроме ссылок на «Инструменты» и «Экспертам», Р-1038)', () => {
    const words = (page: string) => footer(read('design', `${page}.dc.html`)).replace(/<[^>]+>/gu, '\n')
      .split('\n').map((t) => t.trim()).filter((t) => t && t !== LABEL && t !== EXPERT);
    const tools = words('ToolsPage');
    for (const [page] of PAGES) assert.deepEqual(words(page), tools, `${page}: текст подвала расходится с «Инструментами»`);
  });

  it('Р-1103: ссылок на скрытую страницу нет ни в одном макете, адрес переводит на «Нормоконтроль», в карте сайта его нет', () => {
    const pages = readdirSync(path.join(ROOT, 'design')).filter((f) => f.endsWith('.dc.html'));
    assert.ok(pages.length > 15);
    for (const f of pages) {
      const src = read('design', f).replace(/<!--[\s\S]*?-->/gu, '');
      assert.doesNotMatch(src, /tools\.html|href="\/tools"/u, f);
      if (f !== 'ToolsPage.dc.html') assert.doesNotMatch(src, /оформител(?:ь|ем|ю|я)(?!\p{L})/iu, `${f}: текст обещает скрытый оформитель`);
    }
    const route = read('app', 'src', 'app', 'tools', 'page.tsx');
    assert.match(route, /const HIDDEN: boolean = true;/u);
    assert.match(route, /if \(HIDDEN\) redirect\('\/normokontrol'\);/u);
    assert.doesNotMatch(read('app', 'src', 'app', 'sitemap.ts').replace(/^\s*\/\/.*$/gmu, ''), /'\/tools'/u);
  });

  it('проба: ссылка с другим оформлением не проходит', () => {
    const probe = '<footer><span style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;min-width:0">\n<a href="./tools.html" style="font-size:13px">x</a>\n<a href="./offer.html" style="font-size:14px">y</a>\n</span></footer>';
    const [tool, offer] = linkRow(footer(probe));
    assert.notEqual(tool[1], offer[1]);
  });
});
