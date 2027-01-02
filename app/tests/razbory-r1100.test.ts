/**
 * Раздел «Разборы» (Р-1100): статьи из design/razbory/*.md, карточки на
 * страницах направлений, указания владельца 01.01.2027: текст без номеров
 * ГОСТ в рассказе, без подписи автора, кнопка «Показать ещё статьи» без числа.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { RAZBOR_CARDS } from '../content/razbory-cards.generated.ts';
import { RAZBORY } from '../content/razbory.generated.ts';
import { LOOSE } from './helpers/short-words.ts';

const APP = path.join(import.meta.dirname, '..');
const ROOT = path.join(APP, '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const { ARTICLES_OUTPUT, CARDS_OUTPUT, collect, renderArticles, renderCards, toHtml } = await import('../scripts/razbory.mjs');
const words = (html: string) => html.replace(/<[^>]+>/gu, ' ').replace(/\u00a0/gu, ' ');

describe('порождённые файлы', () => {
  it('совпадают с исходниками', () => {
    const now = collect();
    assert.equal(readFileSync(ARTICLES_OUTPUT, 'utf8'), renderArticles(now));
    assert.equal(readFileSync(CARDS_OUTPUT, 'utf8'), renderCards(now));
  });
  it('угловые скобки и амперсанд экранируются, неизвестная разметка — ошибка', () => {
    assert.equal(toHtml('a <script> & b', 'x').includes('<script>'), false);
    assert.throws(() => toHtml('### лишний уровень', 'x'));
  });
  it('направления: 5, 5 и 4 статьи', () => {
    assert.deepEqual(Object.values(RAZBOR_CARDS).map((cards) => cards.length), [5, 5, 4]);
  });
});

for (const a of RAZBORY) {
  describe(`/razbory/${a.slug}`, () => {
    const text = words(a.html);
    it('title до 65 знаков, описание до 170, обложка в двух каталогах', () => {
      assert.ok(a.seo.length <= 65 && a.desc.length <= 170, `${a.seo.length} / ${a.desc.length}`);
      for (const dir of ['design/assets', 'app/public/assets']) assert.ok(existsSync(path.join(ROOT, dir, 'razbory', `${a.slug}.webp`)));
    });
    it('ссылки ведут на действующие страницы и другие статьи', () => {
      assert.ok(a.related.length === 2 && a.related.every((slug) => slug !== a.slug && RAZBORY.some((b) => b.slug === slug)));
      for (const { href } of a.services) assert.ok(existsSync(path.join(APP, 'src', 'app', href, 'page.tsx')), href);
    });
    it('в рассказе нет номеров ГОСТ и обещаний выполнить работу за автора', () => {
      assert.doesNotMatch(text, /ГОСТ\s*Р?\s*\d/u);
      assert.doesNotMatch(`${text} ${a.cta.text}`, /под ключ|гарантир|гарантия защиты|напишем за|100 ?% успе/iu);
    });
    it('после короткого предлога — неразрывный пробел (Р-1005)', () => {
      assert.doesNotMatch(a.html.replace(/<[^>]+>/gu, '|'), new RegExp(LOOSE.source, 'iu'));
    });
    it('есть таблица, разделы и призыв', () => {
      assert.match(a.html, /<table>/u);
      assert.ok((a.html.match(/<h2>/gu) ?? []).length >= 3);
      assert.ok(a.cta.title && a.cta.text && a.sources);
    });
  });
}

describe('карточки и страницы', () => {
  const source = read('app', 'src', 'components', 'RazborCards.tsx');
  it('кнопка без числа; до оживления видны все карточки', () => {
    assert.match(source, /'Свернуть' : 'Показать ещё статьи'/u);
    assert.match(source, /useState<boolean \| null>\(null\)/u);
    assert.match(source, /hidden=\{open === false && i >= SHOWN\}/u);
  });
  it('тексты статей не импортируются в модули браузера', () => {
    assert.doesNotMatch(source, /content\/razbory\.generated/u);
    assert.doesNotMatch(read('app', 'src', 'components', 'pages', 'RazborPage.tsx'), /razbory\.generated/u);
  });
  it('блок стоит на трёх страницах направлений перед «Вопросами»', () => {
    for (const [page, group] of [['MainPage', 'postgrad'], ['StudentsPage', 'students'], ['BusinessPage', 'business']]) {
      assert.match(read('design', `${page}.dc.html`), new RegExp(`<section id="razbory"[\\s\\S]*?<razbor-cards group="${group}"></razbor-cards>\\n</section>\\s*<section id="faq"`, 'u'));
    }
  });
  it('раздел назван «Статьи», слова «Разборы» посетитель не видит (Р-1102)', () => {
    const plain = (page: string) => read('design', `${page}.dc.html`).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//gu, '').replace(/\u00a0/gu, ' ');
    for (const [page, title] of [['MainPage', 'Статьи о подготовке диссертации'], ['StudentsPage', 'Статьи о подготовке диплома'], ['BusinessPage', 'Статьи о НИОКР и патентах'], ['RazboryPage', '<title>Статьи о диссертации, дипломе и НИОКР']]) {
      assert.ok(plain(page).includes(title), `${page}: нет «${title}»`);
    }
    for (const name of readdirSync(path.join(ROOT, 'design')).filter((f) => f.endsWith('Page.dc.html'))) {
      assert.doesNotMatch(plain(name.slice(0, -8)), />Разборы|Все разборы|в разборах/u, name);
    }
    assert.doesNotMatch(read('app', 'src', 'components', 'RazborArticle.tsx'), />Разборы<|Другие разборы/u);
  });
  it('ссылки посадочных называют статьи их заголовками', () => {
    for (const name of readdirSync(path.join(ROOT, 'design')).filter((f) => f.endsWith('Page.dc.html'))) {
      for (const [, slug, label] of read('design', name).matchAll(/<a href="(?:\.)?\/razbory\/([a-z-]+)(?:\.html)?"[^>]*>([^<]+)<\/a>/gu)) {
        assert.equal(label.replace(/\u00a0/gu, ' '), RAZBORY.find((a) => a.slug === slug)?.title.replace(/[\u00a0]/gu, ' '), name);
      }
    }
  });
  it('фокус на раскрытую карточку — только с клавиатуры (Р-1102)', () => {
    assert.match(source, /!open && event\.detail === 0/u);
  });
  it('имени автора на странице статьи и в разметке нет', () => {
    assert.doesNotMatch(read('app', 'src', 'components', 'RazborArticle.tsx'), /Клеммер|'Person'/u);
  });
  it('оболочка статьи: адреса рисунков — от корня', () => {
    assert.doesNotMatch(read('design', 'RazborPage.dc.html'), /\.\/assets\//u);
  });
});
