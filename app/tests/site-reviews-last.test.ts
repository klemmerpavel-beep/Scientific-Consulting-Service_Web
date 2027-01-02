/**
 * С Р-1105 (указание владельца 02.01.2027) последней перед подвалом стоит
 * «География», отзывы — прямо перед ней; между ними ничего нет.
 * До этого: отзывы — последний раздел страницы, прямо перед подвалом
 * (Р-860, указание владельца 13.11.2026: «снести в самый низ всегда, перед
 * подвалом»). Правило действует на всех содержательных страницах: где есть
 * раздел отзывов (`#reviews` — «Аспирантам»), за ним до `</main>` нет ни
 * одного раздела; на посадочной и «Экспертам» отзывов нет. С Р-1090 (решение
 * владельца 29.12.2026) их нет и на «Студентам» и «Компаниям»: на
 * «Компаниям» на их месте — условия договора. Проверка — по макету и по
 * перенесённому компоненту.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const PAGES = [
  { design: 'StartPage', component: 'StartPage', reviews: false },
  { design: 'MainPage', component: 'PostgradPage', reviews: true },
  { design: 'StudentsPage', component: 'StudentsPage', reviews: false },
  { design: 'BusinessPage', component: 'BusinessPage', reviews: false },
  { design: 'ExpertsPage', component: 'ExpertsPage', reviews: false },
] as const;

/** Открывающие теги разделов внутри <main> по порядку и то, что стоит между последним разделом и </main>. */
function mainSections(source: string): { ids: string[]; afterLast: string } {
  const from = source.search(/<main\b/u);
  const to = source.indexOf('</main>', from);
  assert.ok(from >= 0 && to > from, 'нет <main>');
  const main = source.slice(from, to);
  const ids = [...main.matchAll(/<section\b([^>]*)>/gu)].map((m) => m[1]!.match(/\bid="([a-z-]+)"/u)?.[1] ?? '(без id)');
  const last = main.lastIndexOf('</section>');
  return { ids, afterLast: main.slice(last + '</section>'.length) };
}

describe('Р-1090: на «Студентам» и «Компаниям» отзывов нет, на «Компаниям» — условия договора', () => {
  for (const [name, last] of [['StudentsPage', ['faq', 'request', 'geo']], ['BusinessPage', ['faq', 'request', 'terms', 'geo']]] as const) {
    for (const file of [['design', `${name}.dc.html`], ['app', 'src', 'components', 'pages', `${name}.tsx`]]) {
      it(file.at(-1)!, () => {
        const source = read(...file);
        assert.deepEqual(mainSections(source).ids.slice(-last.length), [...last]);
        assert.doesNotMatch(source, /const REVIEWS\b|pd-revstage|submitReview|Авито · /u, 'остались тексты, карусель или форма отзыва');
      });
    }
  }

  it('условия сверены с пунктами оферты', () => {
    const plain = (s: string) => s.replace(/&nbsp;|\u00a0/gu, ' ');
    const page = plain(read('design', 'BusinessPage.dc.html'));
    const offer = plain(read('app', 'src', 'components', 'pages', 'OfferPage.tsx'));
    // Р-1106: шесть условий; у каждого номер пункта на странице и его основание в тексте оферты.
    // Номер пункта — место раздела и строки в перечне `sections` оферты: сдвиг нумерации уронит проверку.
    const clauses = new Map<string, string>();
    [...offer.matchAll(/\['[a-z-]+','[^']+',\s*\[('[\s\S]*?')\s*\]\]/gu)].forEach((m, i) => {
      [...m[1]!.matchAll(/'([^']*)'/gu)].forEach((c, j) => clauses.set(`${i + 1}.${j + 1}`, c[1]!));
    });
    const TERMS: Array<[string, string, Record<string, RegExp>]> = [
      ['5 рабочих дней на проверку', 'Пункты 7.1, 7.2 и 7.3', { '7.1': /результат и Акт/u, '7.2': /в течение пяти рабочих дней.*подписывает Акт либо направляет мотивированные замечания/u, '7.3': /Этап считается принятым/u }],
      ['Без доплаты и без лимита правок', 'Пункт 7.4', { '7.4': /без дополнительной оплаты в срок, установленный Заданием\. Количество итераций внутри согласованного объёма не ограничивается/u }],
      ['Дополнительное соглашение', 'Пункты 6.4 и 7.5', { '6.4': /сроков или стоимости оформляется дополнительным соглашением.*объём Услуг не изменяется/u, '7.5': /изменением темы, требований Получателя документа или структуры работы, признаются работой сверх объёма/u }],
      ['Весь договор и 3 года после', 'Пункты 10.2, 10.5 и 10.7', { '10.2': /треть/u, '10.5': /в течение срока действия договора и трёх лет после его прекращения/u, '10.7': /режим коммерческой тайны устанавливается отдельным соглашением/u }],
      ['Входит в стоимость этапа', 'Пункт 11.6', { '11.6': /Вознаграждение за отчуждение исключительных прав включено в стоимость соответствующего Этапа, если Задание не устанавливает иное/u }],
      ['Расчёт по принятым этапам', 'Пункт 14.4', { '14.4': /расчёты за принятые Этапы\. Оплата за Этапы, не начатые исполнением, возвращается Заказчику/u }],
    ];
    const from = page.indexOf('      terms: [');
    const rows = [...page.slice(from, page.indexOf('\n      faq: [', from)).matchAll(/^ {8}\['[^']+', '([^']+)', '[^']+', '([^']+)', '[^']+'\]/gmu)].map((m) => [m[1], m[2]]);
    assert.deepEqual(rows, TERMS.map(([value, clause]) => [value, clause]));
    for (const [value, clause, grounds] of TERMS) {
      assert.deepEqual(clause.match(/\d+\.\d+/gu), Object.keys(grounds), value);
      for (const [num, re] of Object.entries(grounds)) assert.match(clauses.get(num) ?? '', re, `пункт ${num} оферты не подтверждает условие «${value}»`);
    }
  });
});

describe('Р-1084: «Студентам» на телефоне — плотнее, перечень услуг открывается кнопкой', () => {
  it('сжатие действует только до 480 px, скрытый перечень возвращает раскрытая кнопка', () => {
    const page = read('design', 'StudentsPage.dc.html');
    const rule = /@media \(max-width:480px\)\{\.sp-orbit\{gap:10px[^\n]*/u.exec(page)?.[0] ?? '';
    assert.ok(rule.includes('.sp-offer:has(>button[aria-expanded="false"])>a{display:none!important}'));
    assert.ok(rule.includes('.sp-eststeps{display:none!important}'));
    const outside = page.replace(rule, '');
    assert.doesNotMatch(outside, /\.sp-eststeps\{display:none|\.pd-task-does\{display:none|\.sp-reqart\{display:none/u);
  });
});

describe('Р-860: отзывы — последними перед «Географией» и подвалом на содержательных страницах', () => {
  for (const page of PAGES) {
    const sources: Array<[string, string]> = [
      [`design/${page.design}.dc.html`, read('design', `${page.design}.dc.html`)],
      [`${page.component}.tsx`, read('app', 'src', 'components', 'pages', `${page.component}.tsx`)],
    ];

    it(`${page.design}: ${page.reviews ? 'раздел #reviews — прямо перед «Географией», дальше только подвал' : 'раздела отзывов нет'}`, () => {
      for (const [where, source] of sources) {
        const { ids, afterLast } = mainSections(source);
        if (!page.reviews) {
          assert.ok(!ids.includes('reviews'), `${where}: появился раздел отзывов — он должен стоять последним`);
          continue;
        }
        assert.equal(ids.filter((id) => id === 'reviews').length, 1, `${where}: раздел #reviews не один`);
        assert.deepEqual(ids.slice(ids.indexOf('reviews')), ['reviews', 'geo'], `${where}: после отзывов стоит не только «География»`);
        assert.doesNotMatch(afterLast.replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/gu, ''), /<(?:section|form|h2)\b/u, `${where}: между последним разделом и подвалом есть содержание`);
        const footer = source.search(/<footer\b/u);
        assert.ok(footer > source.indexOf('</main>'), `${where}: подвал не после <main>`);
      }
    });
  }
});
