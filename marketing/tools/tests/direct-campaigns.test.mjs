import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { bannedIn, loadCampaigns, negativeHits, ROOT, validateCampaigns } from '../direct-campaigns.mjs';
import { campaignTable, exportFiles, landingUrl, OUTPUT } from '../direct-export.mjs';

const source = loadCampaigns();

function copy() {
  return JSON.parse(JSON.stringify(source));
}

test('источник кампаний проходит все проверки', () => {
  assert.deepEqual(validateCampaigns(source), []);
});

test('показы — рабочее время ответа Пн—Пт 10:00—19:00; даты — обе или ни одной (П-18, П-15)', () => {
  for (const campaign of source.campaigns) assert.equal(campaign.hours, 'Пн—Пт 10:00—19:00', campaign.name);
  const broken = copy();
  broken.campaigns[0].hours = '09:00-22:00';
  broken.campaigns[1].start = '2026-12-01';
  const problems = validateCampaigns(broken).join('\n');
  assert.match(problems, /PD_STU_SRCH_MSK-SPB_C_v1: показы — «Пн—Пт 10:00—19:00»/);
  assert.match(problems, /PD_PG_SRCH_MSK-SPB_AB_v1: даты — обе ГГГГ-ММ-ДД или обе null/);
  const dated = copy();
  dated.campaigns[0].start = '2026-12-01';
  dated.campaigns[0].end = '2026-12-28';
  assert.deepEqual(validateCampaigns(dated), []);
});

test('бюджет недельный, автотаргетинг — только целевые и узкие запросы', () => {
  assert.deepEqual(source.campaigns.map((c) => c.weeklyBudget), [950, 1500]);
  const broken = copy();
  broken.campaigns[0].weeklyBudget = 299;
  broken.campaigns[1].dailyBudget = 300;
  broken.campaigns[1].autotargeting.push('Широкие запросы');
  const problems = validateCampaigns(broken).join('\n');
  assert.match(problems, /PD_STU_SRCH_MSK-SPB_C_v1: недельный бюджет 299 ₽/);
  assert.match(problems, /PD_PG_SRCH_MSK-SPB_AB_v1: дневной бюджет не задаётся/);
  assert.match(problems, /PD_PG_SRCH_MSK-SPB_AB_v1: автотаргетинг — только/);
  const missing = copy();
  delete missing.campaigns[0].weeklyBudget;
  assert.match(validateCampaigns(missing).join('\n'), /недельный бюджет undefined/);
  assert.match(exportFiles(source)['тексты-объявлений.md'], /Недельный бюджет 1500 ₽[^\n]*\nАвтотаргетинг в каждой группе: Целевые запросы, Узкие запросы;/);
});

test('минус-слова не гасят целевой спрос вне списка фраз, но гасят чужой', () => {
  const [stu, pg] = source.campaigns.map((c) => c.negative);
  for (const query of ['диссертационная работа', 'сопровождение диссертационной работы', 'помощь с научной работой аспиранту']) {
    assert.deepEqual(negativeHits(query, pg), [], query);
  }
  for (const query of ['дипломная работа консультация', 'ищу работу научным редактором', 'написать диссертационную работу']) {
    assert.notEqual(negativeHits(query, pg).length, 0, query);
  }
  assert.deepEqual(negativeHits('консультация по выпускной работе', stu), []);
});

test('минус-слово гасит свои словоформы, но не похожие слова', () => {
  assert.deepEqual(negativeHits('пример курсовой работы', ['курсовая']), ['курсовая']);
  assert.deepEqual(negativeHits('сопровождение кандидатской диссертации', ['диссертоп']), []);
  assert.deepEqual(negativeHits('нормоконтроль вкр', ['контрольная']), []);
  assert.deepEqual(negativeHits('сопровождение научной работы', ['работа']), ['работа']);
  assert.deepEqual(negativeHits('решение задач по физике', ['решение задач']), ['решение задач']);
  assert.deepEqual(negativeHits('решение по диплому', ['решение задач']), []);
});

test('запрещённые формулировки называют причину', () => {
  assert.match(bannedIn('Напишем ВКР за неделю').join(), /п\. 10 ст\. 7/);
  assert.match(bannedIn('Работаем с 2016 года').join(), /Р-01/);
  assert.match(bannedIn('Лучшие кураторы').join(), /превосходная степень/);
  assert.deepEqual(bannedIn('Научный коллектив с 2016 года'), []);
});

test('длина, минус-слово и формулировка ловятся с указанием места', () => {
  const broken = copy();
  const stu = broken.campaigns[0];
  stu.groups[0].ad.headlines[0] = 'Сопровождение выпускной квалификационной работы бакалавра';
  stu.groups[0].phrases.push('курсовая работа на заказ');
  stu.callouts[0] = 'Гарантия защиты';
  const problems = validateCampaigns(broken).join('\n');
  assert.match(problems, /STU_SUPPORT, заголовок: 57 знаков при пределе 56/);
  assert.match(problems, /фразу «курсовая работа на заказ» гасит минус-слово/);
  assert.match(problems, /уточнение: «Гарантия защиты» — гарантия результата/);
});

test('комбинаторное объявление: не больше 7 заголовков и 3 текстов, слово не длиннее 22 знаков', () => {
  const broken = copy();
  const group = broken.campaigns[1].groups[0];
  group.ad.headlines = Array.from({ length: 8 }, (_, i) => `Сопровождение диссертации ${i + 1}`);
  group.ad.texts = ['Один.', 'Два.', 'Три.', 'Четыре.'];
  broken.campaigns[1].groups[1].ad.headlines.push('Научно-консультационноесопровождение');
  const problems = validateCampaigns(broken).join('\n');
  assert.match(problems, /PG_SUPPORT: заголовков 8, нужно от 1 до 7/);
  assert.match(problems, /PG_SUPPORT: текстов 4, нужно от 1 до 3/);
  assert.match(problems, /PG_ADVISOR, заголовок: слово «Научно-консультационноесопровождение» длиннее 22/);
});

test('заголовки первых четырёх быстрых ссылок длиннее 66 знаков — отказ', () => {
  const broken = copy();
  broken.campaigns[0].sitelinks[2].title = 'Из чего складывается смета';
  assert.match(validateCampaigns(broken).join('\n'), /заголовки быстрых ссылок 1–4 — 78 знаков при пределе 66/);
});

test('якорь, которого нет на посадочной, — отказ', () => {
  const broken = copy();
  broken.campaigns[1].groups[0].anchor = 'prices';
  assert.match(validateCampaigns(broken).join('\n'), /якоря #prices нет на \/main/);
});

test('описание для чтения расходится с источником — отказ', () => {
  const broken = copy();
  broken.campaigns[0].groups[1].ad.texts[0] = 'Разбор плана и глав по этапам.';
  assert.match(validateCampaigns(broken).join('\n'), /direct-студенты\.md: нет текста «Разбор плана и глав по этапам\.»/);
});

test('объявление Авито без запрещённых формулировок', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'marketing', 'campaigns', 'avito-студенты.md'), 'utf8');
  const text = doc.slice(doc.indexOf('## 2. Текст'), doc.indexOf('## 3.'));
  assert.ok(text.length > 200, 'раздел текста найден');
  assert.deepEqual(bannedIn(text.replace(/\n/g, ' ')), []);
});

test('метки в ссылке стоят до якоря', () => {
  const url = landingUrl(source, '/students', 'norm');
  assert.ok(url.startsWith('https://prodisser.ru/students?utm_source=yandex&'));
  assert.ok(url.endsWith('#norm'));
  assert.equal(url.indexOf('#'), url.length - '#norm'.length);
});

test('таблица загрузки: строка на фразу, одно объявление на группу, ставка группы B', () => {
  const pg = source.campaigns.find((c) => c.direction === 'PG');
  const [header, ...rows] = campaignTable(source, pg).trim().split('\n').map((line) => line.split('\t'));
  assert.equal(rows.length, pg.groups.reduce((sum, g) => sum + g.phrases.length, 0));
  assert.ok(rows.every((row) => row.length === header.length));
  const bid = header.indexOf('Ставка');
  const group = header.indexOf('Название группы');
  assert.ok(rows.filter((r) => r[group] === 'PG_GRANTS').every((r) => r[bid] === '300'));
  assert.ok(rows.filter((r) => r[group] === 'PG_SUPPORT').every((r) => r[bid] === '360'));
  assert.equal(rows[0][header.indexOf('Доп. объявление группы')], '-');
});

test('файлы выгрузки совпадают с источником', () => {
  for (const [name, content] of Object.entries(exportFiles(source))) {
    const file = path.join(OUTPUT, name);
    assert.ok(fs.existsSync(file), `${name} не выгружен: node marketing/tools/direct-export.mjs`);
    assert.equal(fs.readFileSync(file, 'utf8'), content, `${name} устарел: node marketing/tools/direct-export.mjs`);
  }
});

test('страница группы: узкий запрос ведёт на посадочную своего кластера (Р-1027)', () => {
  const pages = Object.fromEntries(source.campaigns.flatMap((c) => c.groups.filter((g) => g.page).map((g) => [g.name, g.page])));
  assert.deepEqual(pages, {
    STU_DEFENSE: '/zashchita-diploma',
    STU_MASTER: '/magisterskaya-dissertaciya',
    PG_PREDEF: '/predzashchita-dissertacii',
    PG_NORM: '/normokontrol',
    PG_ARTICLES: '/statya-vak',
  });
  // Группы с общим запросом остаются на странице кампании: там форма на первом экране.
  for (const name of ['STU_SUPPORT', 'STU_NORM', 'STU_REVIEW', 'PG_SUPPORT', 'PG_ADVISOR', 'PG_DOCTORAL', 'PG_GRANTS']) {
    assert.equal(pages[name], undefined, name);
  }
});

test('страница группы попадает в ссылку выгрузки; быстрые ссылки остаются на странице кампании', () => {
  for (const campaign of source.campaigns) {
    const [header, ...rows] = campaignTable(source, campaign).trim().split('\n').map((line) => line.split('\t'));
    const at = (name) => header.indexOf(name);
    for (const row of rows) {
      const group = campaign.groups.find((g) => g.name === row[at('Название группы')]);
      assert.equal(row[at('Ссылка')], landingUrl(source, group.page ?? campaign.page, group.anchor), group.name);
      for (const link of row[at('Адреса быстрых ссылок')].split('||')) assert.ok(link.startsWith(`${source.site}${campaign.page}?`), link);
    }
  }
  const files = exportFiles(source);
  assert.match(files['тексты-объявлений.md'], /### \d+\. PG_NORM\n\nСсылка: https:\/\/prodisser\.ru\/normokontrol\?utm_source=yandex[^\n]*#main\n/);
});

test('страница группы проверяется: есть в карте сайта, якорь на ней, своя форма, направление кампании (Р-1031)', () => {
  const unknown = copy();
  unknown.campaigns[0].groups.find((g) => g.name === 'STU_DEFENSE').page = '/net-takoj-stranicy';
  assert.match(validateCampaigns(unknown).join('\n'), /STU_DEFENSE: страница группы \/net-takoj-stranicy — не посадочная из карты сайта/);

  const anchor = copy();
  anchor.campaigns[0].groups.find((g) => g.name === 'STU_DEFENSE').anchor = 'route';
  assert.match(validateCampaigns(anchor).join('\n'), /STU_DEFENSE: якоря #route нет на \/zashchita-diploma/);

  // Посадочная «Аспирантам» в студенческой кампании: цепочка называет /main.
  const foreign = copy();
  foreign.campaigns[0].groups.find((g) => g.name === 'STU_DEFENSE').page = '/predzashchita-dissertacii';
  assert.match(validateCampaigns(foreign).join('\n'), /STU_DEFENSE: \/predzashchita-dissertacii относится не к направлению \/students/);

  // Посадочная без раздела заявки: клик вёл бы на страницу без формы.
  const formless = copy();
  formless.campaigns[0].groups.find((g) => g.name === 'STU_DEFENSE').page = '/grant';
  formless.campaigns[0].groups.find((g) => g.name === 'STU_DEFENSE').anchor = 'main';
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR ?? '/tmp'), 'direct-'));
  fs.cpSync(path.join(ROOT, 'design'), path.join(tmp, 'design'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'marketing', 'campaigns'), path.join(tmp, 'marketing', 'campaigns'), { recursive: true });
  const grant = path.join(tmp, 'design', 'GrantPage.dc.html');
  fs.writeFileSync(grant, fs.readFileSync(grant, 'utf8').replace(/<section id="request"[\s\S]*?<\/section>/u, '<section id="request"></section>'));
  assert.match(validateCampaigns(formless, { root: tmp }).join('\n'), /STU_DEFENSE: на \/grant нет формы заявки/);
  fs.rmSync(tmp, { recursive: true, force: true });

  const same = copy();
  same.campaigns[1].groups.find((g) => g.name === 'PG_NORM').page = '/main';
  assert.match(validateCampaigns(same).join('\n'), /PG_NORM: страница группы \/main — не посадочная из карты сайта/);
});
