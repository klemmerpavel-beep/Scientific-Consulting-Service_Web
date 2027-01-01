/**
 * Поисковые признаки посадочных после SEO-аудита 02.11.2026
 * (`marketing/research/08-seo-аудит-сайта.md`). Проверка по исходникам:
 * макет — источник правды, перенесённый `.meta.ts` — то, что уходит в
 * `<title>` и `<meta name="description">`.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

/** title и description макета, как их читает конвертер. */
function head(page: string): { title: string; description: string } {
  const html = read('design', `${page}.dc.html`);
  const title = /<title>([^<]*)<\/title>/u.exec(html)?.[1] ?? '';
  const description = /<meta name="description" content="([^"]*)">/u.exec(html)?.[1] ?? '';
  return { title, description };
}

describe('«Аспирантам» отвечает запросу «сопровождение диссертации» (Р-773)', () => {
  const { title, description } = head('MainPage');

  it('слово «диссертация» — в title и в description', () => {
    assert.match(title, /сопровождение диссертации/iu);
    assert.match(description, /диссертаци/iu);
  });

  it('title помещается в выдачу: до 60 знаков', () => {
    assert.ok(title.length <= 60, `title ${title.length} знаков: «${title}»`);
  });

  it('перенесённый код совпадает с макетом', () => {
    const meta = read('app', 'src', 'components', 'pages', 'PostgradPage.meta.ts');
    assert.ok(meta.includes(JSON.stringify(title)), 'title в PostgradPage.meta.ts не совпадает с макетом');
    assert.ok(meta.includes(JSON.stringify(description)), 'description в PostgradPage.meta.ts не совпадает с макетом');
  });
});

describe('«Аспирантам»: «диссертация» и «нормоконтроль» в тексте первого экрана и раздела услуг (Р-774)', () => {
  const sources = [read('design', 'MainPage.dc.html'), read('app', 'src', 'components', 'pages', 'PostgradPage.tsx')];

  it('лид первого экрана называет диссертацию', () => {
    for (const source of sources) assert.match(source, />Разбираем методологию диссертации, проводим научную экспертизу текста/u);
  });

  it('заголовок раздела услуг — «Сопровождаем диссертацию от первой главы до защиты», подсветка на прежнем месте', () => {
    for (const source of sources) {
      // Предлоги в подсветке стоят с неразрывным пробелом (§3.4); текст
      // подсветки — во вложенном слое (Р-939).
      assert.match(source, />Сопровождаем диссертацию <span[^>]*><span[^>]*>от\u00a0первой главы до\u00a0защиты<\/span><\/span><\/h2>/u);
    }
  });

  it('карточка услуги называет нормоконтроль', () => {
    for (const source of sources) assert.match(source, /'pd-gost', 'Нормоконтроль по\u00a0ГОСТ и\u00a0требованиям ВАК'/u); // Р-1005: предлог и союз — с неразрывным пробелом
  });
});

describe('описание страницы помещается в сниппет: до 160 знаков (Р-775)', () => {
  // Правовые страницы входят в перечень: их описание тоже показывается в
  // выдаче. Текст правовых документов этим правилом не затрагивается —
  // только мета-описание.
  const pages = [
    'StartPage', 'MainPage', 'StudentsPage', 'BusinessPage', 'ExpertsPage',
    'OfferPage', 'PrivacyPage', 'ConsentPage', 'NotFoundPage',
  ];
  for (const page of pages) {
    it(page, () => {
      const { description } = head(page);
      assert.ok(description.length > 0, `у ${page} нет description`);
      assert.ok(description.length <= 160, `description ${page} — ${description.length} знаков: «${description}»`);
    });
  }

  it('на главной призыв «первичная консультация бесплатно» остаётся в описании', () => {
    assert.match(head('StartPage').description, /первичная консультация бесплатно\.$/iu);
  });

  it('на «Студентам» описание называет сопровождение диплома и ВКР', () => {
    assert.match(head('StudentsPage').description, /^Сопровождение диплома и ВКР/u);
  });
});

describe('robots.txt: метки рекламы не плодят дублей в Яндексе (Р-776)', async () => {
  const { robotsTxt, CLEAN_PARAMS } = await import('../src/app/robots.txt/body.ts');
  const prod = robotsTxt({ demoStand: false, base: 'https://prodisser.ru' });

  it('Clean-param перечисляет метки Директа и отметки перехода Яндекса', () => {
    // Р-1008: к меткам Директа добавлены метки других площадок.
    assert.match(prod, /^Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&ysclid&erid&_openstat&utm_referrer&gclid&fbclid$/mu);
    // Каждая метка из объявлений `marketing/campaigns` закрыта.
    const ads = read('marketing', 'campaigns', 'direct.json');
    for (const param of new Set([...ads.matchAll(/[?&](utm_[a-z]+)=/gu)].map((m) => m[1]!))) {
      assert.ok(CLEAN_PARAMS.includes(param), `метка ${param} из объявлений не входит в Clean-param`);
    }
  });

  it('прежние правила на месте: API и кабинет закрыты, страница входа открыта для обхода, карта указана', () => {
    for (const line of ['User-Agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /cabinet/', 'Disallow: /cabinet-preview/', 'Sitemap: https://prodisser.ru/sitemap.xml']) {
      assert.ok(prod.split('\n').includes(line), `нет строки «${line}»`);
    }
    // `Disallow: /cabinet` без косой черты спрятал бы от робота `noindex` страницы входа.
    assert.ok(!prod.split('\n').includes('Disallow: /cabinet'));
  });

  it('директива одна и укладывается в предел Яндекса — 500 знаков (Р-1008)', () => {
    const lines = prod.split('\n').filter((line) => line.startsWith('Clean-param:'));
    assert.equal(lines.length, 1);
    assert.ok(lines[0]!.length - 'Clean-param: '.length <= 500);
    // Параметр, который меняет содержимое страницы, в перечень не попадает:
    // у сайта таких нет, а `page` или `q` Яндекс счёл бы незначащими.
    for (const param of CLEAN_PARAMS) assert.match(param, /^(utm_[a-z]+|yclid|ysclid|erid|_openstat|gclid|fbclid)$/u);
  });

  it('демонстрационный стенд закрыт целиком, без карты', () => {
    assert.equal(robotsTxt({ demoStand: true, base: 'https://prodisser.ru' }), 'User-Agent: *\nDisallow: /\n');
  });

  it('без адреса сайта строки карты нет', () => {
    assert.ok(!robotsTxt({ demoStand: false, base: null }).includes('Sitemap:'));
  });
});

describe('доступное имя ссылки содержит её видимую надпись (Р-778)', () => {
  // Ссылка-значок с подписью «VK» и именем «Сообщество ProDisser во
  // ВКонтакте»: голосовое управление («нажать VK») и программа экранного
  // доступа такую ссылку не находят (axe: label-content-name-mismatch).
  const pages = [
    'StartPage', 'MainPage', 'StudentsPage', 'BusinessPage', 'ExpertsPage',
    'OfferPage', 'PrivacyPage', 'ConsentPage', 'NotFoundPage',
  ];
  for (const page of pages) {
    it(page, () => {
      const html = read('design', `${page}.dc.html`);
      for (const m of html.matchAll(/<a [^>]*aria-label="([^"]*)"[^>]*><span aria-hidden="true"[^>]*>([^<]+)<\/span><\/a>/gu)) {
        const [, name, text] = m;
        assert.ok(name!.includes(text!.trim()), `«${name}» не содержит видимую надпись «${text}»`);
      }
    });
  }
});

describe('разметка сайта WebSite — на главной (Р-779)', () => {
  const component = read('app', 'src', 'components', 'WebSiteSchema.tsx');

  it('имя сайта — ProDisser, адрес — главная, язык — русский', () => {
    assert.match(component, /'@type': 'WebSite',\n\s+name: 'ProDisser',\n\s+url: `\$\{url\}\/`,\n\s+inLanguage: 'ru',/u);
  });

  it('стоит на главной и только на ней', () => {
    assert.match(read('app', 'src', 'app', 'page.tsx'), /<WebSiteSchema \/>/u);
    for (const route of ['main', 'students', 'business', 'experts', 'offer', 'privacy', 'consent']) {
      assert.doesNotMatch(read('app', 'src', 'app', route, 'page.tsx'), /WebSiteSchema/u);
    }
  });

  it('витрина и сборка без адреса сайта разметку не выводят', () => {
    assert.match(component, /if \(!url \|\| process\.env\.NEXT_PUBLIC_PREVIEW === '1'\) return null;/u);
  });
});

describe('Open Graph страниц несёт имя сайта, язык и тип (Р-780)', () => {
  const routes = [
    ['app', 'src', 'app', 'page.tsx'],
    ['app', 'src', 'app', 'not-found.tsx'],
    ...['main', 'students', 'business', 'experts', 'offer', 'privacy', 'consent'].map((r) => ['app', 'src', 'app', r, 'page.tsx']),
  ];

  it('общие поля совпадают с layout.tsx', () => {
    assert.match(read('app', 'src', 'components', 'og-cover.ts'), /export const OG_SITE = \{ siteName: 'ProDisser', locale: 'ru_RU', type: 'website' \} as const;/u);
    assert.match(read('app', 'src', 'app', 'layout.tsx'), /openGraph: \{ siteName: 'ProDisser', locale: 'ru_RU', type: 'website' \}/u);
  });

  for (const parts of routes) {
    it(parts.slice(3).join('/'), () => {
      // Блок страницы заменяет родительский целиком: без разворота общие
      // поля до разметки не доходят.
      assert.match(read(...parts), /openGraph: \{ \.\.\.OG_SITE, /u);
    });
  }
});

describe('«Компаниям»: имена кнопок и ссылок содержат видимую надпись (Р-781)', () => {
  const sources = [read('design', 'BusinessPage.dc.html'), read('app', 'src', 'components', 'pages', 'BusinessPage.tsx')];

  it('шкала уровней готовности: «01 Идея — уровень готовности технологии», номер и название разделены пробелом', () => {
    const design = sources[0]!;
    assert.match(design, /aria: '0' \+ num \+ ' ' \+ short \+ ' — уровень готовности технологии',/u);
    // Без пробела axe читает видимую надпись как «01Идея», и имя её не содержит.
    assert.match(design, /\{\{ t\.num \}\}<\/span> <span[^>]*>\{\{ t\.short \}\}<\/span>/u);
    assert.match(sources[1]!, /\{t\.num\}<\/span> <span/u);
  });

  it('ссылка «Обсудить это направление»; «Чем закреплено» — строка-факт, не кнопка (Р-974)', () => {
    for (const source of sources) {
      assert.match(source, /cta: 'Обсудить это направление «' \+ title \+ '»',/u);
      assert.match(source, />Обсудить это направление</u);
      // Р-974 (указание владельца 22.11.2026) сняло кнопки «Чем закреплено» с
      // раскрытием: строка видна сразу, имени-подписи кнопке больше не нужно.
      assert.doesNotMatch(source, /proofAria|bp-mechbtn/u);
      assert.match(source, /<span style=(?:"font-weight:600;color:var\(--pd-ink\)"|\{\{ fontWeight: "600", color: "var\(--pd-ink\)" \}\})>Чем закреплено:<\/span>/u);
    }
  });
});

describe('изображения сайта хранятся в браузере сутки (Р-1009)', () => {
  const config = read('app', 'next.config.mjs');

  it('срок — сутки и неделя показа прежней копии с фоновой сверкой; «навсегда» файлам без свёртки в имени не ставится', () => {
    assert.match(config, /const IMAGE_CACHE = 'public, max-age=86400, stale-while-revalidate=604800';/u);
    assert.doesNotMatch(config, /IMAGE_CACHE = '[^']*immutable/u);
  });

  it('правило стоит на снимках, фотографиях и обложке ссылок', () => {
    for (const source of ['/assets/:path*', '/photos/:path*', '/og-cover-v2.png']) {
      assert.ok(config.includes(`{ source: '${source}', headers: [{ key: 'Cache-Control', value: IMAGE_CACHE }] },`), source);
    }
  });

  it('обложка в правиле — та же, что объявлена страницам', () => {
    assert.match(read('app', 'src', 'components', 'og-cover.ts'), /url: '\/og-cover-v2\.png',/u);
  });

  it('прототип кабинета и страницы под правило не попадают', () => {
    assert.doesNotMatch(config, /source: '\/cabinet-preview[^']*', headers: \[\{ key: 'Cache-Control'/u);
    assert.doesNotMatch(config, /source: '\/:path\*',\s+headers: \[\s+\{ key: 'Cache-Control'/u);
  });
});

describe('строки заголовка разделены пробелом и в разметке (Р-1011)', () => {
  // Первая строка заголовка — `span` с `display:block`, вторая — подсветка.
  // Перенос задаёт оформление, а в разметке между словами строк не было ни
  // пробела, ни `<br>`: разбор без таблицы стилей читал «защитепод»,
  // «требованиямприёмки», «техзаданиядо». Пробел после блочной строки на
  // экране не виден — он стоит в начале следующей строки и схлопывается.
  const pages = [
    ['StartPage', 'StartPage'], ['MainPage', 'PostgradPage'], ['StudentsPage', 'StudentsPage'],
    ['BusinessPage', 'BusinessPage'], ['ExpertsPage', 'ExpertsPage'], ['ToolsPage', 'ToolsPage'], ['CheckPage', 'CheckPage'],
  ] as const;

  for (const [design, component] of pages) {
    it(`${design}: после блочной строки заголовка стоит пробел`, () => {
      assert.doesNotMatch(read('design', `${design}.dc.html`), /<span style="display:block">[^<]*<\/span><span /u);
      assert.doesNotMatch(read('app', 'src', 'components', 'pages', `${component}.tsx`), /<span style=\{\{ display: "block" \}\}>[^<]*<\/span><span /u);
    });
  }

  it('три заголовка, где строки стояли вплотную, читаются по словам', () => {
    assert.match(read('design', 'StudentsPage.dc.html'), />Готовьте диплом к защите<\/span> <span /u);
    assert.match(read('design', 'BusinessPage.dc.html'), />Оформить НИОКР по требованиям<\/span> <span /u);
    assert.match(read('design', 'BusinessPage.dc.html'), />Пять пакетов: от техзадания<\/span> <span /u);
  });
});

describe('значок сайта отдаётся и по адресу /favicon.ico (Р-1012)', () => {
  it('файл — контейнер ICO с тремя размерами', () => {
    const ico = readFileSync(path.join(ROOT, 'app', 'public', 'favicon.ico'));
    // Заголовок ICO: 0, тип 1 (значок), число изображений.
    assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
    assert.deepEqual([ico.readUInt8(6), ico.readUInt8(22), ico.readUInt8(38)], [16, 32, 48]);
    assert.ok(ico.length < 10_000, `значок ${ico.length} байт`);
  });

  it('значок в разметке страниц остаётся векторным: файла app/favicon.ico нет', () => {
    assert.throws(() => readFileSync(path.join(ROOT, 'app', 'src', 'app', 'favicon.ico')));
    assert.ok(readFileSync(path.join(ROOT, 'app', 'src', 'app', 'icon.svg')).length > 0);
  });
});

describe('«Компаниям»: H1 называет НИОКР (Р-1014)', () => {
  const sources = [read('design', 'BusinessPage.dc.html'), read('app', 'src', 'components', 'pages', 'BusinessPage.tsx')];

  it('H1 — «Оформить НИОКР по требованиям приёмки, гранта и патента»; подсветка на прежнем месте', () => {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/u.exec(sources[0]!)![1]!;
    assert.equal(h1.replace(/<[^>]+>/gu, '').replace(/ /gu, ' '), 'Оформить НИОКР по требованиям приёмки, гранта и патента');
    assert.match(h1, /<span style="position:relative">приёмки, гранта и патента<\/span>/u);
    for (const source of sources) assert.doesNotMatch(source, /Оформить разработку по/u);
  });

  it('title и H1 называют НИОКР: страница отвечает запросу и в выдаче, и на экране', () => {
    assert.match(/<title>([^<]*)<\/title>/u.exec(sources[0]!)![1]!, /^НИОКР/u);
  });
});
