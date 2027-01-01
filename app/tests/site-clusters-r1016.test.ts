/**
 * Посадочные под кластеры запросов (решения Р-1016, Р-1017; ответ владельца
 * на квиз 25.11.2026: «Посадочные под кластеры», ядро — «помощь и
 * сопровождение»).
 *
 * - Одна страница — один кластер: слово кластера стоит в title, H1 и адресе.
 * - Новых фактов страницы не вводят: числа и обозначения норм совпадают с
 *   разводящей страницей, откуда они взяты.
 * - Формулировки — сопровождение, а не выполнение работы за автора
 *   (п. 10 ст. 7 закона «О рекламе», правило проекта о словах).
 * - Своей формы нет: состав полей форм заморожен, заявка ведёт на форму
 *   разводящей страницы. Р-1046 отменяет это правило: у посадочной своя
 *   форма — копия формы разводящей страницы (site-landing-request-r1046);
 *   страницы, на которые форма уже перенесена, — FORM_PAGES.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LOOSE } from './helpers/short-words.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const { FAQ } = await import('../content/faq.generated.ts');

/** Видимый текст макета: без стилей, сценария и комментариев; набор Р-1005 снят. */
const body = (html: string) => html.slice(html.indexOf('</helmet>'), html.indexOf('<script type="text/x-dc"'))
  .replace(/<!--[\s\S]*?-->/gu, ' ').replace(/<[^>]+>/gu, ' ');
const plain = (text: string) => text.replace(/\u2060/gu, '').replace(/\u00a0/gu, ' ').replace(/\s+/gu, ' ');

const CLUSTERS = [
  {
    decision: 'Р-1016', design: 'CandidatePage', route: 'kandidatskaya-dissertaciya', parent: 'MainPage', parentRoute: 'main',
    term: /кандидатской диссертации/iu, h1: 'Сопровождение кандидатской диссертации от плана до защиты',
    linkText: 'сопровождение кандидатской диссертации',
  },
  {
    decision: 'Р-1016', design: 'NiokrPage', route: 'niokr', parent: 'BusinessPage', parentRoute: 'business',
    term: /НИОКР/u, h1: 'НИОКР по договору: от технического задания до акта приёмки',
    linkText: 'НИОКР по договору',
  },
  // Пять кластеров по тому же образцу (Р-1017).
  {
    decision: 'Р-1017', design: 'MasterPage', route: 'magisterskaya-dissertaciya', parent: 'StudentsPage', parentRoute: 'students',
    term: /магистерской диссертации/iu, h1: 'Магистерская диссертация под контролем куратора со степенью',
    linkText: 'сопровождение магистерской диссертации',
  },
  {
    decision: 'Р-1017', design: 'ArticlePage', route: 'statya-vak', parent: 'MainPage', parentRoute: 'main',
    term: /ВАК/u, h1: 'Научная экспертиза статьи до подачи в журнал из перечня ВАК',
    linkText: 'статья в журнал ВАК',
  },
  {
    decision: 'Р-1017', design: 'NormPage', route: 'normokontrol', parent: 'MainPage', parentRoute: 'main',
    term: /нормоконтроль диссертации/iu, h1: 'Нормоконтроль диссертации по ГОСТ Р 7.0.11-2011 и требованиям совета',
    linkText: 'нормоконтроль диссертации',
  },
  {
    decision: 'Р-1017', design: 'PatentPage', route: 'patent', parent: 'BusinessPage', parentRoute: 'business',
    term: /патентный поиск/iu, h1: 'Патентный поиск и заявка на изобретение или полезную модель',
    linkText: 'патентный поиск и заявка',
  },
  {
    decision: 'Р-1017', design: 'GrantPage', route: 'grant', parent: 'BusinessPage', parentRoute: 'business',
    term: /заявка на грант/iu, h1: 'Заявка на грант: от условий конкурса до комплекта документов',
    linkText: 'заявка на грант',
  },
  // Четыре кластера второй очереди (Р-1023; ответ владельца на квиз 28.11.2026: «Четыре посадочные»).
  {
    decision: 'Р-1023', design: 'PredefensePage', route: 'predzashchita-dissertacii', parent: 'MainPage', parentRoute: 'main',
    term: /предзащите диссертации/iu, h1: 'Подготовка к предзащите диссертации: доклад, вопросы совета, замечания оппонентов',
    linkText: 'подготовка к предзащите',
  },
  {
    decision: 'Р-1023', design: 'ExpertisePage', route: 'ekspertiza-dissertacii', parent: 'MainPage', parentRoute: 'main',
    term: /экспертиза диссертации/iu, h1: 'Научная экспертиза диссертации перед предзащитой',
    linkText: 'экспертиза диссертации',
  },
  {
    decision: 'Р-1023', design: 'DefensePage', route: 'zashchita-diploma', parent: 'StudentsPage', parentRoute: 'students',
    term: /защите диплома/iu, h1: 'Подготовка к защите диплома: доклад, презентация, вопросы комиссии',
    linkText: 'подготовка к защите диплома',
  },
  {
    decision: 'Р-1023', design: 'RemarksPage', route: 'zamechaniya-k-diplomu', parent: 'StudentsPage', parentRoute: 'students',
    term: /замечани[йя]/iu, h1: 'Диплом вернули на доработку: разбор замечаний по пунктам',
    linkText: 'разбор замечаний к диплому',
  },
] as const;

/** Посадочные со своей формой (Р-1046): все одиннадцать. */
const FORM_PAGES: ReadonlySet<string> = new Set(['CandidatePage', 'NiokrPage', 'MasterPage', 'ArticlePage', 'NormPage', 'PatentPage', 'GrantPage', 'PredefensePage', 'ExpertisePage', 'DefensePage', 'RemarksPage']);

/** Видимый текст без формы: форма — дословная копия формы разводящей страницы, тексты её отметок заморожены (152-ФЗ). */
const withoutForm = (html: string) => html.replace(/<form[\s\S]*?<\/form>/gu, ' ');

/** Макет страницы по имени файла в ссылке: `./main.html` → `MainPage`. */
const LAYOUT_OF: Record<string, string> = {
  index: 'StartPage', main: 'MainPage', students: 'StudentsPage', business: 'BusinessPage', tools: 'ToolsPage', 'proverka-oformleniya': 'CheckPage',
  ...Object.fromEntries(CLUSTERS.map((c) => [c.route, c.design])),
};

for (const c of CLUSTERS) {
  const design = read('design', `${c.design}.dc.html`);
  const tsx = read('app', 'src', 'components', 'pages', `${c.design}.tsx`);
  const text = plain(body(design));
  const parent = read('design', `${c.parent}.dc.html`);

  describe(`/${c.route}: посадочная кластера (${c.decision})`, () => {
    it('слово кластера — в title, описании и H1; title до 60 знаков, описание до 160', () => {
      const title = /<title>([^<]*)<\/title>/u.exec(design)![1]!;
      const description = /<meta name="description" content="([^"]*)">/u.exec(design)![1]!;
      assert.ok(title.length <= 60 && description.length <= 160, `${title.length} / ${description.length}`);
      assert.match(title, c.term);
      assert.match(description, c.term);
      const h1 = [...design.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gu)].map((m) => plain(m[1]!.replace(/<[^>]+>/gu, '')));
      assert.deepEqual(h1, [c.h1]);
      const meta = read('app', 'src', 'components', 'pages', `${c.design}.meta.ts`);
      assert.ok(meta.includes(JSON.stringify(title)) && meta.includes(JSON.stringify(description)));
    });

    it('подсветка — в h1 и только в нём; у h2 её нет', () => {
      assert.equal((design.match(/<h1[^>]*>[\s\S]*?background:var\(--pd-accent-mark\)[\s\S]*?<\/h1>/gu) ?? []).length, 1);
      for (const m of design.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gu)) assert.doesNotMatch(m[1]!, /pd-accent-mark/u);
    });

    it('формулировки — сопровождение: нет «заказать», «купить», «под ключ», обещаний результата', () => {
      for (const source of [design.replace(/<!--[\s\S]*?-->/gu, '').replace(/\/\*[\s\S]*?\*\//gu, ''), tsx]) {
        assert.doesNotMatch(source, /заказ(?!чик)|купи|под[\s\u00a0]+ключ|написани[еяю]|вычитк|гаранти|успешн\w+ защит|уникальност|антиплагиат/iu);
      }
    });

    it('предлоги и союзы в одну-две буквы связаны неразрывным пробелом (Р-1005)', () => {
      const loose = body(withoutForm(design)).match(LOOSE);
      assert.equal(loose, null, `обычный пробел после: ${loose?.slice(0, 8).join('|')}`);
    });

    it(FORM_PAGES.has(c.design) ? 'своя форма (Р-1046): кнопка первого экрана ведёт к ней' : 'своей формы нет: кнопки ведут на форму разводящей страницы', () => {
      if (FORM_PAGES.has(c.design)) {
        const cta = [...design.matchAll(/<a href="([^"]+)"([^>]*)>Оставить заявку</gu)].map((m) => [m[1], /^ data-pd-rq /u.test(m[2]!)]);
        assert.deepEqual(cta, [['#request', true]]);
        assert.equal((design.match(/<form /gu) ?? []).length, 1);
        assert.doesNotMatch(design, new RegExp(`\\./${c.parentRoute}\\.html#request`, 'u'));
        assert.ok(tsx.includes('href="#request" data-pd-rq={true}'));
        return;
      }
      assert.doesNotMatch(design, /<form|<input|<textarea|<select/u);
      const cta = [...design.matchAll(/<a href="([^"]+)"[^>]*>Оставить заявку</gu)].map((m) => m[1]);
      assert.deepEqual(cta, [`./${c.parentRoute}.html#request`, `./${c.parentRoute}.html#request`]);
      assert.ok(parent.includes('id="request"'), 'у разводящей страницы нет раздела заявки');
      assert.ok(tsx.includes(`href="/${c.parentRoute}#request"`));
    });

    it('каждая ссылка страницы ведёт на существующую страницу и существующий раздел', () => {
      const links = [...design.slice(design.indexOf('<main')).matchAll(/href="\.\/([a-z-]+)\.html(?:#([a-z-]+))?"/gu)];
      assert.ok(links.length >= 5);
      for (const [, file, anchor] of links) {
        if (['offer', 'privacy', 'consent', 'contacts', 'cabinet'].includes(file!)) continue;
        const layout = LAYOUT_OF[file!];
        assert.ok(layout, `ссылка на неизвестную страницу ./${file}.html`);
        if (anchor) assert.ok(read('design', `${layout}.dc.html`).includes(`id="${anchor}"`), `на ${layout} нет раздела #${anchor}`);
      }
    });

    it('вопросов пять, ответы видны сразу и совпадают с разметкой FAQPage', () => {
      const items = FAQ[`/${c.route}`]!;
      assert.equal(items.length, 5);
      for (const { q, a } of items) {
        assert.match(q, /\?$/u);
        assert.ok(design.includes(q) && design.includes(a), `нет в макете: ${q}`);
      }
      // Ответ отрисован абзацем без условия: раскрывать нечего.
      assert.match(design, /<sc-for list="\{\{ faq \}\}" as="f"[^>]*>\n<div [^>]*>\n<h3 [^>]*>\{\{ f\.q \}\}<\/h3>\n<p [^>]*>\{\{ f\.a \}\}<\/p>\n<\/div>\n<\/sc-for>/u);
      assert.ok(read('app', 'src', 'app', c.route, 'page.tsx').includes(`<FaqSchema page="/${c.route}" />`));
    });

    it('страница встроена: маршрут, canonical, карта сайта, таблицы переноса, конвертер, витрина', () => {
      const route = read('app', 'src', 'app', c.route, 'page.tsx');
      assert.ok(route.includes(`alternates: { canonical: '/${c.route}' },`) && route.includes('<OrgSchema />'));
      assert.ok(read('app', 'src', 'app', 'sitemap.ts').includes(`{ path: '/${c.route}', priority: 0.8 },`));
      assert.ok(read('app', 'scripts', 'seo-sync.mjs').includes(`['/${c.route}', '${c.design}'],`));
      for (const file of [['.github', 'workflows', 'ci.yml'], ['CONTRIBUTING.md'], ['.claude', 'skills', 'prodisser-visual-style', 'scripts', 'sync-check.sh']]) {
        // Четвёртый аргумент конвертера — источник заявки: у страницы со своей формой — её адрес (Р-1046).
        const source = FORM_PAGES.has(c.design) ? c.route : 'landing';
        assert.ok(read(...file).includes(`${c.design}:${c.design}:${source}`), file.join('/'));
      }
      assert.ok(read('tools', 'dc-to-tsx.mjs').includes(`'./${c.route}.html': '/${c.route}'`));
      assert.ok(read('app', 'scripts', 'build-preview.mjs').includes(`'${c.route}'`));
    });

    it('на разводящей странице — одна ссылка на посадочную, в строке под разделом', () => {
      const links = [...parent.matchAll(new RegExp(`<a href="\\./${c.route}\\.html"[^>]*>([^<]*)</a>`, 'gu'))].map((m) => plain(m[1]!));
      assert.deepEqual(links, [c.linkText]);
      const line = /<p class="pd-cluster"[^>]*>(Отдельн(?:ая страница направления|ые страницы направлений)): ([\s\S]*?)\.<\/p>/u.exec(parent);
      assert.ok(line, 'нет строки со ссылками на посадочные');
      assert.ok(line[2]!.includes(`<a href="./${c.route}.html" style="`) && /text-decoration:underline/u.test(line[2]!));
      // Строка одна; единственное или множественное число — по числу ссылок.
      assert.equal((parent.match(/class="pd-cluster"/gu) ?? []).length, 1);
      assert.equal(line[1] === 'Отдельная страница направления', (line[2]!.match(/<a /gu) ?? []).length === 1);
    });

    it('реквизитов общества на странице нет (Р-404)', () => {
      assert.doesNotMatch(design, /1257700248860|9723254250|772301001|ОГРН|КПП|Перервинский/u);
    });
  });
}

describe('цены «от» на трёх посадочных — нижняя граница договоров по виду работ (Р-1021)', () => {
  // Источник чисел — свод книги заказов: marketing/research/01-экономика-и-сезонность.md,
  // таблица «Виды работ», столбец «Диапазон». Ответ владельца на квиз
  // 25.11.2026: «Взять из книги заказов».
  const economy = read('marketing', 'research', '01-экономика-и-сезонность.md');
  const lower = (row: string): number => {
    const m = new RegExp(`^\\| ${row} \\|[^\\n]*\\| ([\\d\\u00a0 ]+)–[\\d\\u00a0 ]+ \\|`, 'mu').exec(economy);
    assert.ok(m, `в своде нет строки «${row}»`);
    return Number(m[1]!.replace(/\D/gu, ''));
  };
  const PRICED = [
    { design: 'CandidatePage', row: 'Сопровождение диссертации', amount: 125000, what: 'сопровождение кандидатской диссертации' },
    { design: 'MasterPage', row: 'Сопровождение ВКР', amount: 25000, what: 'сопровождение ВКР и магистерской диссертации' },
    { design: 'ArticlePage', row: 'Научные публикации', amount: 20000, what: 'сопровождение научной статьи' },
  ] as const;
  const rub = (n: number) => `${String(n).replace(/\B(?=(\d{3})+$)/gu, ' ')} ₽`;

  for (const c of PRICED) {
    const design = read('design', `${c.design}.dc.html`);

    it(`${c.design}: «от ${rub(c.amount)}» — нижняя граница диапазона «${c.row}»`, () => {
      assert.equal(lower(c.row), c.amount);
      const line = /<p class="sv-price"[^>]*><span[^>]*>([^<]+)<\/span><span[^>]*>([^<]+)<\/span><\/p>/u.exec(design);
      assert.ok(line, 'нет строки цены');
      assert.equal(plain(line[1]!), `от ${rub(c.amount)}`);
      assert.equal(plain(line[2]!), `${c.what}. Смета фиксируется в Задании после разбора материала.`);
      // Сумма не рвётся по разрядам и не отрывается от знака рубля.
      assert.ok(line[1]!.includes(`от ${rub(c.amount).replace(/ /gu, ' ')}`));
    });

    it(`${c.design}: цена стоит на первом экране перед кнопкой и повторена в ответе о стоимости`, () => {
      assert.ok(design.indexOf('class="sv-price"') > design.indexOf('<h1'));
      // Кнопка первого экрана — первая в <main>: кнопка шапки (Р-1030) стоит выше цены и в счёт не идёт.
      assert.ok(design.indexOf('class="sv-price"') < design.indexOf('>Оставить заявку<', design.indexOf('<main')));
      const faq = FAQ[`/${CLUSTERS.find((x) => x.design === c.design)!.route}`]!;
      const about = faq.filter(({ a }) => plain(a).includes(rub(c.amount)));
      assert.equal(about.length, 1, 'цена в ответах — ровно один раз');
      // Других сумм на странице нет.
      const sums = [...plain(design.replace(/<!--[\s\S]*?-->/gu, '')).matchAll(/([\d ]+) ₽/gu)].map((m) => Number(m[1]!.replace(/\D/gu, '')));
      assert.deepEqual([...new Set(sums)], [c.amount]);
    });
  }

  it('у посадочных без данных о договорах цены нет: НИОКР, нормоконтроль, патент, грант и четыре кластера Р-1023', () => {
    for (const design of ['NiokrPage', 'NormPage', 'PatentPage', 'GrantPage', 'PredefensePage', 'ExpertisePage', 'DefensePage', 'RemarksPage']) {
      assert.doesNotMatch(read('design', `${design}.dc.html`), /₽|class="sv-price"/u, design);
    }
  });

  it('разводящие страницы и главная цен не показывают: ориентир Р-1022 снят решением Р-1025, разделы «без цен» прежние (Р-886)', () => {
    for (const design of ['StartPage', 'MainPage', 'StudentsPage', 'BusinessPage']) {
      assert.doesNotMatch(read('design', `${design}.dc.html`).replace(/<!--[\s\S]*?-->/gu, ''), /\d[\d  ]*₽/u, design);
    }
  });

  it('фраза «цен на сайте нет» снята с «Компаниям»: она перестала быть верной', () => {
    for (const source of [read('design', 'BusinessPage.dc.html'), read('app', 'src', 'components', 'pages', 'BusinessPage.tsx'), read('app', 'content', 'faq.generated.ts')]) {
      assert.doesNotMatch(plain(source), /цен на сайте нет/u);
    }
    assert.match(plain(read('design', 'BusinessPage.dc.html')), /поэтому считается после разбора материалов\. Оплата идёт по этапам/u);
  });
});

describe('главная ведёт на каждую посадочную одним переходом (Р-1020)', () => {
  const start = read('design', 'StartPage.dc.html');
  const section = start.slice(start.lastIndexOf('<section', start.indexOf('Три направления работы')), start.indexOf('</section>', start.indexOf('Три направления работы')));
  const line = /<p class="pd-cluster"[^>]*>(Отдельные страницы направлений): ([\s\S]*?)\.<\/p>/u.exec(section);

  it('строка стоит в разделе «Три направления работы», после карточек, и она на главной одна', () => {
    assert.ok(line, 'нет строки со ссылками на посадочные');
    assert.ok(section.indexOf('class="pd-routes"') < section.indexOf('class="pd-cluster"'));
    assert.equal((start.match(/class="pd-cluster"/gu) ?? []).length, 1);
  });

  it('в строке — все посадочные, каждая один раз, подчёркнутой ссылкой', () => {
    const links = [...line![2]!.matchAll(/<a href="\.\/([a-z-]+)\.html" style="([^"]*)">([^<]+)<\/a>/gu)];
    assert.deepEqual(links.map((m) => m[1]).sort(), CLUSTERS.map((c) => c.route).sort());
    for (const m of links) assert.match(m[2]!, /text-decoration:underline/u);
    assert.doesNotMatch(plain(line![2]!.replace(/<[^>]+>/gu, '')), /заказ|под ключ|написани/iu);
  });

  it('карточки трёх направлений прежние: ссылки на «Аспирантам», «Студентам», «Компаниям»', () => {
    const cards = [...section.matchAll(/<a class="pd-lift" href="\.\/(students|main|business)\.html"/gu)].map((m) => m[1]);
    assert.deepEqual([...new Set(cards)].sort(), ['business', 'main', 'students']);
  });

  it('в компоненте ссылки ведут на маршруты посадочных', () => {
    const tsx = read('app', 'src', 'components', 'pages', 'StartPage.tsx');
    for (const c of CLUSTERS) assert.ok(tsx.includes(`href="/${c.route}"`), c.route);
  });
});

describe('навигационная цепочка посадочных и разметка BreadcrumbList (Р-1018)', async () => {
  const sync = await import('../scripts/seo-sync.mjs');
  const { BREADCRUMBS } = await import('../content/breadcrumbs.generated.ts');
  const PARENT_NAME: Record<string, string> = { main: 'Аспирантам', students: 'Студентам', business: 'Компаниям' };

  it('порождённый файл совпадает с цепочками макетов; запись есть у каждой посадочной и у «Разборов» (Р-1100)', () => {
    assert.equal(read('app', 'content', 'breadcrumbs.generated.ts'), sync.renderCrumbs(sync.collectCrumbs()));
    assert.deepEqual(Object.keys(BREADCRUMBS).sort(), [...CLUSTERS.map((c) => `/${c.route}`), '/razbory'].sort());
  });

  for (const c of CLUSTERS) {
    it(`/${c.route}: Главная → ${PARENT_NAME[c.parentRoute]} → страница; последнее звено — не ссылка`, () => {
      const design = read('design', `${c.design}.dc.html`);
      const nav = /<nav aria-label="Навигационная цепочка"[^>]*>([\s\S]*?)<\/nav>/u.exec(design)?.[1];
      assert.ok(nav, 'нет цепочки');
      // Цепочка стоит до заголовка страницы.
      assert.ok(design.indexOf('Навигационная цепочка') < design.indexOf('<h1'));
      const links = [...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/gu)].map((m) => [m[1], m[2]]);
      assert.deepEqual(links, [['./index.html', 'Главная'], [`./${c.parentRoute}.html`, PARENT_NAME[c.parentRoute]]]);
      assert.match(nav, /<li aria-current="page"[^>]*>[^<]+<\/li>/u);
      // Ссылки цепочки — цели не ниже 44 px (Р-57).
      for (const m of nav.matchAll(/<a href="[^"]+" style="([^"]*)"/gu)) assert.match(m[1]!, /min-height:44px/u);

      const trail = BREADCRUMBS[`/${c.route}`]!;
      assert.deepEqual(trail.map((t) => t.path), ['/', `/${c.parentRoute}`, `/${c.route}`]);
      assert.deepEqual(trail.slice(0, 2).map((t) => t.name), ['Главная', PARENT_NAME[c.parentRoute]]);
      assert.ok(plain(body(design)).includes(`Главная / ${PARENT_NAME[c.parentRoute]} / ${trail[2]!.name}`));
      assert.ok(read('app', 'src', 'app', c.route, 'page.tsx').includes(`<BreadcrumbSchema page="/${c.route}" />`));
    });
  }

  it('название разводящей страницы в цепочке — её имя в метке первого экрана или в навигации сайта', () => {
    // «Аспирантам», «Студентам», «Компаниям» — имена страниц в документах проекта и на главной.
    const start = plain(read('design', 'StartPage.dc.html'));
    for (const name of ['Аспирантам', 'Студентам']) assert.ok(start.includes(name), name);
  });

  it('разметка: BreadcrumbList, звенья с позицией и абсолютным адресом; витрина и сборка без адреса её не выводят', () => {
    const component = read('app', 'src', 'components', 'BreadcrumbSchema.tsx');
    assert.match(component, /'@type': 'BreadcrumbList',/u);
    assert.match(component, /'@type': 'ListItem',\n\s+position: i \+ 1,\n\s+name,\n\s+item: `\$\{url\}\$\{path === '\/' \? '\/' : path\}`,/u);
    assert.match(component, /if \(!trail\?\.length \|\| !url \|\| process\.env\.NEXT_PUBLIC_PREVIEW === '1'\) return null;/u);
  });

  it('у разводящих страниц, главной и документных страниц цепочки и разметки нет', () => {
    for (const dir of ['main', 'students', 'business', 'tools', 'contacts', 'offer']) {
      assert.doesNotMatch(read('app', 'src', 'app', dir, 'page.tsx'), /BreadcrumbSchema/u);
    }
    assert.doesNotMatch(read('app', 'src', 'app', 'page.tsx'), /BreadcrumbSchema/u);
  });
});

describe('посадочные не вводят новых фактов: числа и нормы — те же, что на разводящих страницах', () => {
  const candidate = plain(body(read('design', 'CandidatePage.dc.html')));
  const main = read('design', 'MainPage.dc.html');
  const niokr = plain(body(read('design', 'NiokrPage.dc.html')));
  const business = plain(read('design', 'BusinessPage.dc.html'));

  it('кандидатская: «не менее 3» и «не менее 2» — числа таблицы «Публикации к защите» (п. 13 Положения, Р-808)', () => {
    const rows = [...main.matchAll(/\['([^']+)', (\d+), (\d+)\]/gu)].filter((m) => /отрасли науки|науки;/u.test(m[1]!));
    assert.deepEqual(rows.map((m) => Number(m[2])), [3, 2]);
    assert.match(candidate, /культурология, теология не менее 3 Остальные отрасли науки не менее 2/u);
    assert.match(candidate, /по п\. 13 Положения о присуждении учёных степеней/u);
  });

  it('кандидатская: ГОСТ Р 7.0.11-2011 и «О публикации решает редакция журнала» — как на «Аспирантам»', () => {
    for (const part of ['ГОСТ Р 7.0.11-2011', 'О публикации решает редакция журнала.']) {
      assert.ok(candidate.includes(part) && plain(main).includes(part), part);
    }
  });

  it('НИОКР: ГОСТ 7.32-2017, карта НИОКТР, п. 7 ст. 262 НК РФ и решение налогового органа — как на «Компаниям»', () => {
    for (const part of ['ГОСТ 7.32-2017', 'НИОКТР', 'п. 7 ст. 262 НК РФ', 'принимает налоговый орган']) {
      assert.ok(niokr.includes(part) && business.includes(part), part);
    }
  });

  it('часы ответа менеджера — те же, что в формах: Пн—Пт 10:00—19:00', () => {
    for (const c of CLUSTERS) assert.match(plain(body(read('design', `${c.design}.dc.html`))), /Пн—Пт 10:00—19:00/u, c.design);
  });

  it('статья ВАК: четыре числа публикаций — числа таблицы «Аспирантам»; отраслей в первой строке двенадцать (Р-1017)', () => {
    const article = plain(body(read('design', 'ArticlePage.dc.html')));
    const rows = [...main.matchAll(/\['([^']+)', (\d+), (\d+)\]/gu)].filter((m) => /отрасли науки|науки;/u.test(m[1]!));
    assert.deepEqual(rows.map((m) => [Number(m[2]), Number(m[3])]), [[3, 15], [2, 10]]);
    assert.match(article, /теология не менее 3 Кандидатская: остальные отрасли науки не менее 2 Докторская: те же двенадцать отраслей науки не менее 15 Докторская: остальные отрасли науки не менее 10/u);
    assert.equal(plain(rows[0]![1]!).split(/[,;] /u).length, 12);
    for (const part of ['из перечня ВАК или индексируемый в Scopus и Web of Science', 'О публикации решает редакция журнала.']) {
      assert.ok(article.includes(part) && plain(main).includes(part), part);
    }
  });

  it('нормоконтроль: три стандарта — те же, что на «Аспирантам», «Студентам» и «Инструментах» (Р-1017)', () => {
    const norm = plain(body(read('design', 'NormPage.dc.html')));
    const sources = { 'ГОСТ Р 7.0.11-2011': 'MainPage', 'ГОСТ 7.32': 'StudentsPage', 'ГОСТ Р 7.0.100-2018': 'ToolsPage' };
    for (const [gost, layout] of Object.entries(sources)) {
      assert.ok(norm.includes(gost) && plain(read('design', `${layout}.dc.html`)).includes(gost), gost);
    }
    // Шесть участков проверки — из перечня «Семь причин возврата с нормоконтроля».
    const students = plain(read('design', 'StudentsPage.dc.html'));
    for (const fix of ['Проверяем сквозную нумерацию и ссылки на приложения в тексте.', 'Сверяем описания с ГОСТ, отмечаем дубли и битые ссылки.', 'Сверяем оглавление с заголовками и нумерацию страниц.']) {
      assert.ok(norm.includes(fix) && students.includes(fix), fix);
    }
  });

  it('магистерская: ГОСТ 7.32, перечень «Что прислать» и ответ о научном руководителе — как на «Студентам» (Р-1017)', () => {
    // Макет целиком: ответы «Вопросов» стоят в данных сценария.
    const master = plain(read('design', 'MasterPage.dc.html'));
    const students = plain(read('design', 'StudentsPage.dc.html'));
    for (const part of ['ГОСТ 7.32', 'Тему работы и требования кафедры к оформлению.', 'Дату защиты или дату сдачи на кафедру.', 'Мы не связываемся с кафедрой и вузом без вашей просьбы']) {
      assert.ok(master.includes(part) && students.includes(part), part);
    }
  });

  it('патент и грант: права, решение получателя и возврат оплаты — словами «Компаниям» (Р-1017)', () => {
    const patent = plain(read('design', 'PatentPage.dc.html'));
    const grant = plain(read('design', 'GrantPage.dc.html'));
    for (const part of ['не становясь правообладателем', 'Материалы проекта не используются в других работах и не публикуются как примеры.', 'отдельный первый этап с собственным актом']) {
      assert.ok(patent.includes(part) && business.includes(part), part);
    }
    for (const part of ['соответствие документа требованиям получателя на дату подачи', 'оплата за него возвращается по вашему заявлению', 'Подбираем программу под стадию и отрасль']) {
      assert.ok(grant.includes(part) && business.includes(part), part);
    }
    // Обещания результата нет: решение — за фондом и ведомством.
    assert.match(grant, /Решение принимает фонд по итогам экспертизы, и его мы не обещаем/u);
    assert.match(patent, /решение принимает ведомство по своему усмотрению, и его мы не обещаем/u);
  });
});

describe('четыре кластера второй очереди не вводят новых фактов (Р-1023)', () => {
  // Макеты целиком: сроки и ответы стоят и в разметке, и в данных сценария.
  const main = plain(read('design', 'MainPage.dc.html'));
  const studentsRaw = read('design', 'StudentsPage.dc.html');
  const students = plain(studentsRaw);
  const page = (design: string) => plain(read('design', `${design}.dc.html`));

  it('предзащита: сроки «от 10 дней», «от 2 месяцев», «от 4 месяцев» и шаг 06 — как на «Аспирантам»', () => {
    const text = page('PredefensePage');
    for (const part of ['от 10 дней', 'от 2 месяцев', 'от 4 месяцев', 'Репетиция ответов на вопросы совета и разбор замечаний рецензентов.', 'ГОСТ Р 7.0.11-2011', 'ответы на вопросы диссовета', 'Разбор отзывов оппонентов и ведущей организации'.toLowerCase()]) {
      assert.ok(text.toLowerCase().includes(part.toLowerCase()) && main.toLowerCase().includes(part.toLowerCase()), part);
    }
    // Срок подготовки стоит у карточки «Подготовка к предзащите» разводящей страницы.
    assert.match(main, /\['Подготовка к предзащите', '[^']+', 'от 10 дней'\]/u);
  });

  it('экспертиза: итог разбора — три результата «Диагностики»; заключения и решения совета страница не обещает', () => {
    const text = page('ExpertisePage');
    for (const [title, sub] of [['Замечания куратора', 'Раздел, проблема, способ исправления'], ['Методология', 'Объект, предмет и логика доказательства'], ['План с датами', 'Сроки глав, апробации и предзащиты']] as const) {
      assert.ok(main.includes(`'${title}', '${sub}'`), title);
      assert.ok(text.includes(`${title}: ${sub.charAt(0).toLowerCase()}${sub.slice(1)}.`), title);
    }
    for (const part of ['Куратор читает текст и называет, что мешает выйти на предзащиту', 'Число правок внутри этапа не ограничено, срок ответа прописан в договоре.', 'ГОСТ Р 7.0.11-2011', 'Тема и текст не передаются третьим лицам и не используются в других работах.']) {
      assert.ok(text.includes(part) && main.includes(part), part);
    }
    // Видимый текст и ответы — без комментариев макета и сценария.
    const shown = plain(read('design', 'ExpertisePage.dc.html').replace(/<!--[\s\S]*?-->/gu, ' ').replace(/\/\*[\s\S]*?\*\//gu, ' '));
    assert.doesNotMatch(shown.slice(shown.indexOf('</helmet>')), /заключени[ея] о соответствии|допуск[а-я]* к защите обеспеч|совет примет/iu);
  });

  it('защита диплома: сроки и состав — из «Этапов» и «Состава работ» страницы «Студентам»', () => {
    const text = page('DefensePage');
    assert.match(students, /\['Разбор перед предзащитой', '[^']+', 'от 3 дней', /u);
    assert.match(students, /\['Доклад к защите', '2 дня', 2, false,/u);
    assert.match(students, /\['Замечания и защита', '1–2 недели', 10, false,/u);
    for (const part of ['от 3 дней', '2 дня', '1–2 недели', 'которые задаёт комиссия', 'Замечания к презентации ключевых результатов', 'вся работа по этапам, отдельные разделы или только нормоконтроль и доклад', 'Работа разбирается за один день']) {
      assert.ok(text.includes(part) && students.includes(part), part);
    }
  });

  it('замечания к диплому: четыре этапа и их сроки — маршрут «Работу вернули на доработку»', () => {
    const text = page('RemarksPage');
    const from = students.indexOf("['Работу вернули на доработку', 'около 3 недель',");
    const to = students.indexOf("['До защиты меньше месяца',", from);
    assert.ok(from > 0 && to > from);
    const stages = [...students.slice(from, to).matchAll(/\['([^']+)', '([^']+)', \d+, (?:true|false),/gu)].map((m) => [m[1], m[2]]);
    assert.deepEqual(stages, [['Разбор замечаний', '1 день'], ['Правки по содержанию', '1–2 недели'], ['Оформление и ссылки', '3–5 дней'], ['Повторная сдача', '3 дня']]);
    const design = read('design', 'RemarksPage.dc.html');
    const rows = [...design.matchAll(/<li style="display:grid;grid-template-columns:minmax\(0,1fr\) auto[^>]*><span[^>]*>([^<]+)<\/span><span[^>]*>([^<]+)<\/span><\/li>/gu)].map((m) => [plain(m[1]!).split(':')[0], plain(m[2]!)]);
    assert.deepEqual(rows, stages);
    for (const part of ['около 3 недель', 'пункт считается закрытым только после вашей правки по существу', 'Мы не связываемся с кафедрой и вузом без вашей просьбы', 'ГОСТ 7.32']) {
      assert.ok(text.includes(part) && students.includes(part), part);
    }
  });

  it('страницы одного кластера не дублируют соседние: нормоконтроль и магистерская — ссылкой, а не разделом', () => {
    assert.ok(read('design', 'RemarksPage.dc.html').includes('href="./normokontrol.html"'));
    assert.ok(read('design', 'DefensePage.dc.html').includes('href="./zamechaniya-k-diplomu.html"'));
    assert.ok(read('design', 'PredefensePage.dc.html').includes('href="./ekspertiza-dissertacii.html"'));
    assert.ok(read('design', 'ExpertisePage.dc.html').includes('href="./predzashchita-dissertacii.html"'));
  });
});

describe('нормоконтроль: автореферат назван на посадочной — её рекламирует объявление PG_NORM (Р-1028)', () => {
  const norm = plain(read('design', 'NormPage.dc.html'));
  const main = plain(read('design', 'MainPage.dc.html'));
  const direct = JSON.parse(read('marketing', 'campaigns', 'direct.json')) as {
    campaigns: { groups: { name: string; page?: string; phrases: string[]; ad: { headlines: string[] } }[] }[];
  };
  const group = direct.campaigns.flatMap((c) => c.groups).find((g) => g.name === 'PG_NORM')!;

  it('объявление об автореферате ведёт на /normokontrol', () => {
    assert.equal(group.page, '/normokontrol');
    assert.ok(group.ad.headlines.includes('Нормоконтроль диссертации и автореферата'));
    assert.ok(group.phrases.includes('оформление автореферата по ГОСТ'));
  });

  it('страница называет автореферат в описании, абзаце первого экрана и строке стандарта', () => {
    assert.match(norm, /<meta name="description" content="Нормоконтроль диссертации, автореферата и ВКР:/u);
    // Видимый текст без разметки: обозначение стандарта стоит в неразрывной обёртке.
    const shown = plain(body(read('design', 'NormPage.dc.html')));
    assert.match(shown, /ссылочный аппарат диссертации и автореферата проверяются по ГОСТ Р 7\.0\.11-2011/u);
    assert.match(shown, /Диссертация и автореферат диссертации: структура, оформление, библиография, ссылочный аппарат ?ГОСТ Р 7\.0\.11-2011/u);
  });

  it('позиция «Автореферат диссертации» — из перечня услуг «Аспирантам»; срока и цены у неё на посадочной нет', () => {
    assert.ok(main.includes("'Автореферат диссертации'"));
    assert.doesNotMatch(norm.slice(norm.indexOf('</helmet>')), /автореферат[^.]{0,80}(?:от \d|₽|дн[ея])/iu);
  });
});
