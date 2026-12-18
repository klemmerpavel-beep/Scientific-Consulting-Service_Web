/**
 * «Как это выглядит внутри» и «Как устроен кабинет куратора» (Р-881): снимки
 * всех вкладок лежат в разметке стопкой в одной области, виден снимок выбранной
 * вкладки, остальные прозрачны и скрыты от читалки. Прежде у единственного
 * <img> менялся src, и на медленной сети браузер показывал снимок прежней
 * вкладки, пока не загрузится новый (вкладка «Переписка с менеджером» — со
 * снимком «Согласование этапа»). Проверка по исходникам: разметка макета и
 * перенесённого компонента и данные, которые получает шаблон при каждой
 * вкладке, — значения считаются тем же кодом, что в макете.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { bind } from './helpers/short-words.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const PAGES = [
  { page: 'StartPage', component: 'StartPage', list: 'inShots', data: 'IN_TABS', state: 'inTab', count: 4 },
  { page: 'MainPage', component: 'PostgradPage', list: 'inShots', data: 'IN_TABS', state: 'inTab', count: 4 },
  { page: 'StudentsPage', component: 'StudentsPage', list: 'inShots', data: 'IN_TABS', state: 'inTab', count: 4 },
  { page: 'BusinessPage', component: 'BusinessPage', list: 'inShots', data: 'IN_TABS', state: 'inTab', count: 4 },
  { page: 'ExpertsPage', component: 'ExpertsPage', list: 'tabShots', data: 'TABS', state: 'tab', count: 5 },
] as const;

/** Раздел #inside — от открывающего тега до его конца. */
const inside = (source: string) => {
  const at = source.search(/<section (?:className="[^"]*" )?id="inside"/u);
  assert.ok(at >= 0, 'нет раздела #inside');
  return source.slice(at, source.indexOf('</section>', at));
};

interface Shot { src: string; alt: string; hidden: string | undefined; op: string; loading: string | undefined }
interface Tab { img: string; alt: string }

/** Данные вкладок и значения стопки снимков — тем же кодом, что в макете. */
function shotsFor(source: string, p: (typeof PAGES)[number]): (active: number) => { tabs: Tab[]; shots: Shot[] } {
  const head = `const ${p.data} = [`;
  const at = source.indexOf(head);
  assert.ok(at > 0, `нет данных ${p.data}`);
  const literal = source.slice(at + head.length - 1, source.indexOf('\n    ];', at) + '\n    ]'.length);
  const tabs = new Function(`return ${literal};`)() as Tab[];
  const m = source.match(new RegExp(`${p.list}: ${p.data}\\.map\\(\\(t, i\\) => \\{([\\s\\S]*?)\\n      \\}\\),`, 'u'));
  assert.ok(m, `нет значения ${p.list}`);
  const each = new Function('t', 'i', m[1]!) as (this: unknown, t: Tab, i: number) => Shot;
  return (active) => ({ tabs, shots: tabs.map((t, i) => each.call({ state: { [p.state]: active } }, t, i)) });
}

describe('Снимки вкладок кабинета — стопкой, виден снимок выбранной вкладки (Р-881)', () => {
  for (const p of PAGES) {
    const design = read('design', `${p.page}.dc.html`);
    const tsx = read('app', 'src', 'components', 'pages', `${p.component}.tsx`);

    it(`${p.page}: в разделе один шаблон снимка — цикл по ${p.list} в одной области сетки, смена прозрачностью 220 мс`, () => {
      const html = inside(design);
      const imgs = html.match(/<img [^>]*>/gu) ?? [];
      assert.equal(imgs.length, 1, 'в разделе не один шаблон снимка');
      assert.match(html, new RegExp(`<div class="pd-in-shots" style="display:grid;[^"]*">\\n<sc-for list="\\{\\{ ${p.list} \\}\\}" as="shot" hint-placeholder-count="${p.count}">\\n<img `, 'u'), 'снимки не стопкой в одной сетке');
      const img = imgs[0]!;
      assert.match(img, /^<img src="\{\{ shot\.src \}\}" alt="\{\{ shot\.alt \}\}" aria-hidden="\{\{ shot\.hidden \}\}" width="1440" height="900" loading="\{\{ shot\.loading \}\}"/u);
      assert.match(img, /grid-area:1\/1;/u, 'снимки не в одной области');
      assert.match(img, /opacity:\{\{ shot\.op \}\};transition:opacity 220ms cubic-bezier\(\.2,0,\.2,1\)/u, 'смена снимка не прозрачностью 220 мс');
      assert.doesNotMatch(design, /\b(?:inImg|inAlt|tabImg|tabAlt)\b/u, 'остался единственный снимок со сменой src');
      // Без движения при уменьшенном движении: общее правило страницы снимает переходы.
      assert.ok(design.includes('@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}'));
      // Перенесённый компонент — тот же цикл.
      const jsx = inside(tsx);
      assert.match(jsx, new RegExp(`\\(${p.list} \\?\\? \\[\\]\\)\\.map\\(\\(shot: any, \\w+: number\\) => \\(<React\\.Fragment key=\\{\\w+\\}><img src=\\{shot\\.src\\} alt=\\{shot\\.alt\\} aria-hidden=\\{shot\\.hidden\\}`, 'u'), 'в компоненте не цикл снимков');
      assert.equal((jsx.match(/<img /gu) ?? []).length, 1, 'в компоненте не один шаблон снимка');
    });

    it(`${p.page}: при каждой вкладке виден ровно один снимок — с подписью этой вкладки; все отложены (Р-1061)`, () => {
      const at = shotsFor(design, p);
      const { tabs } = at(0);
      assert.equal(tabs.length, p.count);
      for (let active = 0; active < tabs.length; active++) {
        const { shots } = at(active);
        assert.deepEqual(shots.map((s) => s.src), tabs.map((t) => t.img), 'в стопке не все снимки или не в порядке вкладок');
        const shown = shots.filter((s) => s.op === '1');
        assert.equal(shown.length, 1, `вкладка ${active}: видно снимков — ${shown.length}`);
        assert.equal(shown[0]!.src, tabs[active]!.img, `вкладка ${active}: виден чужой снимок`);
        assert.equal(shown[0]!.alt, tabs[active]!.alt, `вкладка ${active}: подпись не этой вкладки`);
        assert.equal(shown[0]!.hidden, undefined, `вкладка ${active}: видимый снимок скрыт от читалки`);
        for (const s of shots.filter((x) => x !== shown[0])) {
          assert.deepEqual([s.op, s.alt, s.hidden], ['0', '', 'true'], `вкладка ${active}: скрытый снимок ${s.src} виден или читается`);
        }
        // Р-1061: раздел стоит в нескольких экранах от первого, и сразу
        // загружаемый первый снимок отнимал 50—67 КБ у загрузки страницы.
        assert.deepEqual(shots.map((s) => s.loading), tabs.map(() => 'lazy'), 'снимок вкладки загружается не отложенно');
      }
    });
  }
});

/** Размер изображения WebP по заголовку: VP8 (с потерями), VP8L и VP8X. */
function webpSize(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  assert.equal(b.toString('ascii', 8, 12), 'WEBP', `${file}: не WebP`);
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  throw new Error(`${file}: неизвестный блок ${chunk}`);
}

describe('Снимки кабинета клиента и куратора (Р-883): одинаковы в обеих папках, 1440 × 900, подписи по экранам', () => {
  for (const p of PAGES) {
    it(`${p.page}: каждый снимок вкладки — в обеих папках ассетов, размер как в разметке`, () => {
      const { tabs } = shotsFor(read('design', `${p.page}.dc.html`), p)(0);
      for (const t of tabs) {
        const name = t.img.replace(/^\.\/assets\/art\//u, '');
        const files = [path.join(ROOT, 'design', 'assets', 'art', name), path.join(ROOT, 'app', 'public', 'assets', 'art', name)];
        assert.ok(readFileSync(files[0]!).equals(readFileSync(files[1]!)), `${name} в папках ассетов различается`);
        assert.deepEqual(webpSize(files[0]!), { width: 1440, height: 900 }, `${name}: не 1440 × 900`);
        assert.match(t.alt, /(?:Данные вымышленные|Суммы на\u00a0снимке размыты)\.$/u, `${name}: подпись без оговорки о данных`);
      }
    });
  }

  it('«Экспертам», «Назначенные работы»: поиск — по названию работы или клиенту, как в поле кабинета', () => {
    const html = read('design', 'ExpertsPage.dc.html');
    // Слова — как в поле кабинета; предлоги и союз набраны с неразрывным пробелом (Р-1005).
    assert.ok(html.includes(bind("'Поиск по названию работы или клиенту'")));
    assert.ok(!html.includes("'Поиск по названию работы']"));
  });
});

/**
 * Пересъёмка 20.11.2026 (Р-958): ближайший срок на снимках — не раньше
 * 01.03.2027 (правило владельца 20.11.2026), и день, до которого снимки не
 * устаревают, записан в DESIGN-SYSTEM.md, §8 — по нему видно, когда
 * переснимать. Версии куратора на снимках материалов — его замечания, а не
 * редакции главы: подписи говорят то же.
 */
describe('Снимки кабинета на сайте (Р-958): дата, до которой не устаревают, и подписи материалов', () => {
  it('DESIGN-SYSTEM.md, §8: записан день, до которого снимки не устаревают, — не раньше 01.03.2027', () => {
    const doc = read('docs', 'DESIGN-SYSTEM.md');
    const at = doc.indexOf('**Снимки кабинета**');
    assert.ok(at > 0, 'нет абзаца «Снимки кабинета»');
    const para = doc.slice(at, doc.indexOf('\n\n', at)).replace(/\s+/gu, ' ');
    const m = para.match(/не устаревают до (\d{2})\.(\d{2})\.(\d{4}) включительно/u);
    assert.ok(m, 'в абзаце не записан день, до которого снимки не устаревают');
    const until = `${m[3]}-${m[2]}-${m[1]}`;
    assert.ok(until >= '2027-03-01', `снимки устаревают раньше 01.03.2027: ${until}`);
  });

  for (const p of PAGES) {
    // «Компаниям» — свой набор на работе НИОКР (Р-973): там версии отчёта о НИР.
    const what = p.page === 'BusinessPage' ? 'версии отчёта о НИР' : 'редакция главы';
    it(`${p.page}: подпись снимка материалов — ${what} и замечания куратора`, () => {
      const { tabs } = shotsFor(read('design', `${p.page}.dc.html`), p)(0);
      const materials = tabs.find((t) => /-tab-materials\.webp$/u.test(t.img));
      assert.ok(materials, 'нет снимка материалов');
      assert.match(materials.alt, p.page === 'BusinessPage'
        ? /версии отчёта о\u00a0НИР, замечания куратора и\u00a0загрузка новой версии\./u
        : /редакция главы[^.]*, замечания куратора и\u00a0загрузка новой версии\./u);
      assert.doesNotMatch(materials.alt, /версии главы/u);
    });
  }
});

/**
 * «Компаниям», «Как это выглядит внутри» (Р-973, задача С-6.1, ответ владельца
 * 22.11.2026 «Пакет 02 „НИОКР под сдачу“»): свой набор снимков
 * `bp-tab-{card,stage,materials,payments}` на вымышленной работе организации
 * «НИОКР: программа и методика испытаний» вместо общих `cl-tab-*` посадочной и
 * «Аспирантам». Подписи вкладок и строки о вымышленных данных — прежние, `alt` —
 * по новому снимку, без диссертации и главы.
 */
describe('«Компаниям»: свои снимки кабинета на работе НИОКР (Р-973)', () => {
  const business = PAGES.find((p) => p.page === 'BusinessPage')!;
  const tabsOf = (page: (typeof PAGES)[number]) => shotsFor(read('design', `${page.page}.dc.html`), page)(0).tabs as Array<Tab & { label: string; caption: string }>;

  it('четыре вкладки — снимки bp-tab-* по порядку, подписи вкладок и строки о вымышленных данных прежние', () => {
    const tabs = tabsOf(business);
    assert.deepEqual(tabs.map((t) => t.img), ['card', 'stage', 'materials', 'payments'].map((n) => `./assets/art/bp-tab-${n}.webp`));
    assert.deepEqual(tabs.map((t) => t.label), ['Карточка работы', 'Согласование этапа', 'Материалы и версии', 'Оплаты и документы'].map(bind));
    assert.deepEqual(tabs.map((t) => t.caption), [
      'Карточка работы. На снимке вымышленные данные.',
      'Этап на согласовании. На снимке вымышленные данные.',
      'Материалы работы. На снимке вымышленные данные.',
      'Оплаты и документы. Суммы на снимке скрыты: смета считается для каждой работы.',
    ].map(bind));
    for (const t of tabs) assert.doesNotMatch(t.alt, /глав|диссертац/u, `${t.img}: подпись о диссертации`);
    assert.match(tabs[0]!.alt, /^Карточка работы НИОКР /u);
    assert.ok(tabs[1]!.alt.includes(bind('этапа «Программа и методика испытаний»')), tabs[1]!.alt);
  });

  it('снимки «Компаниям» — свои: не совпадают с общими cl-tab-*; посадочная и «Аспирантам» остаются на cl-tab-*', () => {
    for (const n of ['card', 'stage', 'materials', 'payments']) {
      const own = readFileSync(path.join(ROOT, 'design', 'assets', 'art', `bp-tab-${n}.webp`));
      const shared = readFileSync(path.join(ROOT, 'design', 'assets', 'art', `cl-tab-${n}.webp`));
      assert.ok(!own.equals(shared), `bp-tab-${n}.webp совпадает с cl-tab-${n}.webp`);
    }
    assert.doesNotMatch(read('design', 'BusinessPage.dc.html'), /'\.\/assets\/art\/cl-tab-/u, '«Компаниям» ссылается на общий снимок');
    assert.doesNotMatch(read('app', 'src', 'components', 'pages', 'BusinessPage.tsx'), /\/assets\/art\/cl-tab-/u, 'компонент «Компаниям» ссылается на общий снимок');
    for (const page of PAGES.filter((p) => p.page === 'StartPage' || p.page === 'MainPage')) {
      assert.ok(tabsOf(page).every((t) => /\/cl-tab-/u.test(t.img)), `${page.page}: не на общих снимках cl-tab-*`);
    }
  });
});

/**
 * «Компаниям», «Как это выглядит внутри» в исполнении «Студентам» (Р-975,
 * задача С-6.3, указание владельца 22.11.2026): текст и снимок — одна карточка
 * из двух панелей (Р-845); над заголовком — «Экран N из 4», под пунктами —
 * переход к следующей вкладке и кнопка раздела «Оставить заявку» (Р-960),
 * внизу — подпись о вымышленных данных; поля панелей — 24 px сверху и снизу,
 * как на «Студентам» (Р-856). Тексты вкладок прежние.
 */
describe('«Компаниям», «Как это выглядит внутри»: карточка из двух панелей, как на «Студентам» (Р-975)', () => {
  const html = read('design', 'BusinessPage.dc.html');
  const students = read('design', 'StudentsPage.dc.html');

  it('макет: «Экран N из 4» над заголовком, под пунктами — переход и кнопка раздела, внизу — подпись; снимок без второй рамки', () => {
    const section = inside(html);
    assert.match(section, /<div id="pd-in-panel" role="tabpanel" aria-labelledby="\{\{ inTabLabelledBy \}\}" class="bp-in-card" style="margin-top:24px;background:var\(--pd-ink-inverse\);border:1px solid var\(--pd-border\);border-radius:14px;overflow:hidden;/u);
    const text = section.slice(section.indexOf('<div class="bp-in-text"'), section.indexOf('<div class="bp-in-shot"'));
    const order = ['{{ inStep }}', '{{ inTitle }}', '{{ inText }}', '{{ inPoints }}', 'onClick="{{ inNext }}"', '>Оставить заявку<', '{{ inCaption }}'].map((x) => text.indexOf(x));
    assert.ok(order.every((x) => x > 0), `в текстовой панели нет части: ${order}`);
    assert.deepEqual([...order].sort((a, b) => a - b), order, 'порядок: экран, заголовок, текст, пункты, переход, кнопка, подпись');
    assert.match(text, /<a href="#request" style="align-self:flex-start;display:inline-flex;align-items:center;gap:12px;background:var\(--pd-ink\);color:var\(--pd-ink-inverse\);font-size:15px;font-weight:600;padding:14px 32px;border-radius:999px;/u, 'кнопка — не в исполнении кнопки раздела Р-960');
    assert.match(text, /<span style="margin-top:auto;[^"]*border-top:1px solid var\(--pd-border\);[^"]*">\{\{ inCaption \}\}<\/span>\n<\/div>\n$/u, 'подпись не прижата к низу панели');
    assert.doesNotMatch(section, /<figure|pd-in-body/u, 'у снимка снова своя рамка или прежняя раскладка');
  });

  it('поля и колонки — те же, что на «Студентам» (Р-845, Р-856)', () => {
    for (const [mine, theirs] of [
      ['.bp-in-card{display:grid;grid-template-columns:minmax(0,.78fr) minmax(0,1.22fr)}', '.sp-in-card{display:grid;grid-template-columns:minmax(0,.78fr) minmax(0,1.22fr)}'],
      ['.bp-in-text{padding:24px 28px;border-right:1px solid var(--pd-border)}', '.sp-in-text{padding:24px 28px;border-right:1px solid var(--pd-border)}'],
      ['.bp-in-shot{padding:24px}', '.sp-in-shot{padding:24px}'],
      ['@media (max-width:1024px){.bp-in-card{grid-template-columns:minmax(0,1fr)}.bp-in-text{border-right:0;border-bottom:1px solid var(--pd-border)}}', '@media (max-width:1024px){.sp-in-card{grid-template-columns:minmax(0,1fr)}.sp-in-text{border-right:0;border-bottom:1px solid var(--pd-border)}}'],
      ['@media (max-width:480px){.bp-in-text{padding:20px}.bp-in-shot{padding:12px}}', '@media (max-width:480px){.sp-in-text{padding:20px}.sp-in-shot{padding:12px}}'],
    ]) {
      assert.ok(students.includes(theirs), `на «Студентам» нет ${theirs}`);
      assert.ok(html.includes(mine), `на «Компаниям» нет ${mine}`);
    }
    assert.match(inside(html), /<div class="bp-in-shot" style="display:flex;align-items:center;min-width:0">/u);
  });

  it('логика: «Экран N из 4» и переход к следующей вкладке по кругу, как на «Студентам»', () => {
    for (const line of [
      "inStep: 'Экран ' + (this.state.inTab + 1) + ' из\u00a0' + IN_TABS.length,",
      "inNextLabel: 'Следующий: ' + IN_TABS[(this.state.inTab + 1) % IN_TABS.length].label,",
      'inNext: () => this.setState(s => ({ inTab: (s.inTab + 1) % IN_TABS.length })),',
    ]) {
      assert.ok(students.includes(line), `на «Студентам» нет ${line}`);
      assert.ok(html.includes(line), `на «Компаниям» нет ${line}`);
    }
    const tsx = inside(read('app', 'src', 'components', 'pages', 'BusinessPage.tsx'));
    assert.match(tsx, /className="bp-in-card"/u);
    assert.match(tsx, /onClick=\{inNext\}/u);
    assert.match(tsx, /\{inStep\}/u);
  });
});
