/**
 * Проверка оформления файла Word (решение Р-1101): `lib/docx-check.ts` и
 * страница `/proverka-oformleniya`.
 *
 * Файлы .docx собираются здесь же: архив с настоящим сжатием и разметка
 * WordprocessingML. Требования стандартов закреплены числами: их смена —
 * решение, а не правка кода. Отдельно охраняется обещание страницы «файл не
 * покидает ваш компьютер».
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { deflateRawSync } from 'node:zlib';

import { checkModel, DocxError, mentioned, parseDocx, parseXml, reportText, sequenceIssues, STANDARDS, type Check, type StandardId } from '../src/lib/docx-check.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

// ------------------------------------------------------------- сборка .docx

function zip(files: Record<string, string>, store = false): ArrayBuffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = store ? raw : deflateRawSync(raw);
    const title = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(store ? 0 : 8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(title.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(store ? 0 : 8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(title.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, title, data);
    central.push(entry, title);
    offset += 30 + title.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...locals, dir, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}

const TW = (mm: number) => Math.round((mm * 1440) / 25.4);
const run = (text: string, rPr = '') => `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const para = (text: string, pPr = '', rPr = '') => `<w:p><w:pPr>${pPr}</w:pPr>${text ? run(text, rPr) : ''}</w:p>`;
const LONG = 'Основной текст раздела описывает постановку задачи, метод решения и полученные результаты работы';
const body = (extra = '', pPr = '', rPr = '') => para(`${LONG}. ${extra}`, pPr, rPr);
const TABLE = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
const PICTURE = '<w:p><w:r><w:drawing/></w:r></w:p>';
const CENTER = '<w:jc w:val="center"/>';
const PAGE = '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE \\* MERGEFORMAT </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';

type Options = { margins?: number[]; where?: 'header' | 'footer'; pageJc?: string; titlePg?: boolean; page?: boolean; size?: [number, number]; sect?: string; styles?: string; numbering?: string; pageXml?: string };

function docx(content: string, o: Options = {}, store = false): ArrayBuffer {
  const [l, r, t, b] = o.margins ?? [30, 15, 20, 20];
  const where = o.where ?? 'footer';
  const [w, h] = o.size ?? [210, 297];
  const ref = o.page === false ? '' : `<w:${where}Reference w:type="default" r:id="rPage"/>`;
  const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  const pageXml = o.pageXml ?? `<w:p><w:pPr><w:jc w:val="${o.pageJc ?? 'center'}"/></w:pPr>${PAGE}</w:p>`;
  return zip({
    '_rels/.rels': `<Relationships>${rel('r1', 'officeDocument', 'word/document.xml')}</Relationships>`,
    'word/_rels/document.xml.rels': `<Relationships>${rel('rS', 'styles', 'styles.xml')}${rel('rN', 'numbering', 'numbering.xml')}${rel('rT', 'theme', 'theme/theme1.xml')}${rel('rPage', where, 'page.xml')}</Relationships>`,
    'word/page.xml': `<w:hdr>${pageXml}</w:hdr>`,
    'word/theme/theme1.xml': '<a:theme><a:themeElements><a:fontScheme><a:majorFont><a:latin typeface="Cambria"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>',
    'word/numbering.xml': `<w:numbering>${o.numbering ?? ''}</w:numbering>`,
    'word/styles.xml': o.styles ?? `<w:styles><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:hAnsiTheme="minorHAnsi"/></w:rPr></w:rPrDefault></w:docDefaults>
      <w:style w:type="paragraph" w:default="1" w:styleId="a"><w:name w:val="Normal"/><w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLine="709"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="28"/></w:rPr></w:style>
      <w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/><w:basedOn w:val="a"/><w:pPr><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`,
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document><w:body>${content}<w:sectPr>${ref}<w:pgSz w:w="${TW(w)}" w:h="${TW(h)}"/><w:pgMar w:top="${TW(t!)}" w:right="${TW(r!)}" w:bottom="${TW(b!)}" w:left="${TW(l!)}"/>${o.titlePg === false ? '' : '<w:titlePg/>'}${o.sect ?? ''}</w:sectPr></w:body></w:document>`,
  }, store);
}

const HEAD = '<w:pStyle w:val="1"/>';
const NOIND = '<w:ind w:firstLine="0"/>';
const GOOD = para('Титул', CENTER) + para('Обзор', HEAD) + body('См. таблицу 1 и рисунок 1.')
  + para('Таблица 1 — Параметры', NOIND) + TABLE + PICTURE + para('Рисунок 1 — Схема', CENTER + NOIND) + body();

async function check(content: string, standard: StandardId = 'vkr', o: Options = {}): Promise<Record<string, Check>> {
  const report = checkModel(await parseDocx(docx(content, o)), standard);
  return Object.fromEntries(report.checks.map((c) => [c.id, c]));
}
const bad = (r: Record<string, Check>) => Object.values(r).filter((c) => c.status !== 'ok').map((c) => c.id);

// -------------------------------------------------------------------- тесты

describe('разбор файла', () => {
  it('файл по ГОСТ 7.32-2017 — без замечаний, сжатый и несжатый', async () => {
    assert.deepEqual(bad(await check(GOOD)), []);
    assert.deepEqual(checkModel(await parseDocx(docx(GOOD, {}, true)), 'vkr').checks.filter((c) => c.status !== 'ok'), []);
  });

  it('тот же текст по ГОСТ Р 7.0.11-2011: расходятся поля и место номера; исправленный — без замечаний', async () => {
    assert.deepEqual(bad(await check(GOOD, 'diss')), ['margins', 'pages']);
    assert.deepEqual(bad(await check(GOOD, 'diss', { margins: [25, 10, 20, 20], where: 'header' })), []);
  });

  it('не .docx: код ошибки вместо отчёта', async () => {
    const code = async (b: ArrayBuffer) => parseDocx(b).then(() => 'нет ошибки', (e: DocxError) => e.code);
    assert.equal(await code(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]).buffer), 'old');
    assert.equal(await code(new TextEncoder().encode('%PDF-1.7').buffer as ArrayBuffer), 'broken');
    assert.equal(await code(docx(GOOD).slice(0, 900)), 'broken');
    assert.equal(await code(zip({ 'a.txt': 'x' })), 'broken');
    assert.equal(await code(docx('<w:p/>')), 'empty');
  });

  it('XML: сущности, CDATA, комментарии, «>» в атрибуте; незакрытый тег — ошибка', () => {
    const root = parseXml('<?xml version="1.0"?><a x="1&gt;2" y="b>c"><!-- <z> --><b>&#1040;&amp;<![CDATA[<i>]]></b></a>');
    assert.deepEqual(root.c[0]!.a, { x: '1>2', y: 'b>c' });
    assert.equal(root.c[0]!.c[0]!.t, 'А&<i>');
    assert.throws(() => parseXml('<a><b></a>'), DocxError);
  });

  it('удалённое в правках и скрытый текст не читаются, вставленное читается', async () => {
    const r = await check(GOOD + `<w:p><w:pPr><w:pStyle w:val="1"/></w:pPr><w:del><w:r><w:delText>x</w:delText></w:r></w:del><w:ins>${run('Итоги')}</w:ins>${run('.', '<w:vanish/>')}</w:p>`);
    assert.equal(r.headings!.status, 'ok');
    assert.match(r.headings!.found, /2$/u);
  });
});

describe('требования стандартов', () => {
  it('поля: числа двух стандартов, допуск меньше миллиметра, переплёт прибавляется к левому', async () => {
    assert.equal((await check(GOOD)).margins!.required, 'левое 30, правое 15, верхнее 20, нижнее 20 мм');
    assert.equal((await check(GOOD, 'diss')).margins!.required, 'левое 25, правое 10, верхнее 20, нижнее 20 мм');
    assert.equal((await check(GOOD, 'vkr', { margins: [29, 15, 20, 20] })).margins!.status, 'fail');
    assert.equal((await check(GOOD, 'vkr', { margins: [30.4, 15, 20, 20] })).margins!.status, 'ok');
  });

  it('альбомный лист: поля повёрнуты вместе с листом', async () => {
    assert.equal((await check(GOOD, 'vkr', { size: [297, 210], margins: [20, 20, 30, 15] })).margins!.status, 'ok');
    assert.equal((await check(GOOD, 'vkr', { size: [297, 210], margins: [10, 20, 30, 15] })).margins!.status, 'fail');
  });

  it('кегль: 7.32 — не менее 12, 7.0.11 — от 12 до 14; место названо началом абзаца', async () => {
    const small = await check(GOOD + body('', '', '<w:sz w:val="22"/>'));
    assert.equal(small.size!.status, 'fail');
    assert.match(small.size!.found, /11 пт: \d+ %\. Расходится в 1 абзаце$/u);
    assert.ok(LONG.startsWith(small.size!.examples[0]!.replace('…', '')));
    const big = GOOD + body('', '', '<w:sz w:val="32"/>');
    assert.equal((await check(big)).size!.status, 'note');
    assert.equal((await check(big, 'diss')).size!.status, 'fail');
  });

  it('интервал, отступ, цвет и гарнитура', async () => {
    const r = await check(GOOD + body('', '<w:spacing w:line="240"/>') + body('', '<w:ind w:firstLine="0"/>') + body('', '', '<w:color w:val="FF0000"/><w:rFonts w:hAnsiTheme="minorHAnsi"/>'));
    assert.deepEqual(bad(r), ['font', 'color', 'spacing', 'indent']);
    assert.match(r.font!.found, /Calibri/u);
    assert.equal(r.font!.status, 'note', 'Times New Roman рекомендован, а не обязателен');
  });

  it('интервал в пунктах — «проверьте вручную»; 1,27 см за расхождение не считается; «где …» — без отступа', async () => {
    const r = await check(GOOD + body('', '<w:spacing w:line="420" w:lineRule="exact"/><w:ind w:firstLine="720"/>') + para(`где ${LONG}`, NOIND));
    assert.deepEqual(bad(r), ['spacing']);
    assert.equal(r.spacing!.status, 'note');
  });

  it('номера страниц: нет поля, не по центру, на титуле, табуляция', async () => {
    assert.match((await check(GOOD, 'vkr', { page: false })).pages!.found, /не найдено/u);
    assert.match((await check(GOOD, 'vkr', { pageJc: 'right' })).pages!.found, /не по центру/u);
    assert.equal((await check(GOOD, 'vkr', { titlePg: false })).title!.status, 'fail');
    assert.equal((await check(GOOD, 'vkr', { pageXml: `<w:p><w:r><w:tab/></w:r>${PAGE}</w:p>` })).pages!.status, 'note');
    assert.match((await check(GOOD, 'vkr', { pageXml: `<w:p>${PAGE.replace('PAGE', 'NUMPAGES')}</w:p>` })).pages!.found, /не найдено/u);
  });

  it('заголовки: точка в конце; у диссертации — ещё и по центру', async () => {
    const r = GOOD + para('Выводы.', HEAD) + para('Итоги', `${HEAD}<w:jc w:val="left"/>`);
    assert.match((await check(r)).headings!.found, /^с точкой в конце: 1\. Всего заголовков: 3$/u);
    assert.match((await check(r, 'diss')).headings!.found, /не по центру: 1/u);
  });
});

describe('таблицы и рисунки', () => {
  it('нумерация: сквозная, по разделам, приложения; повтор, пропуск, порядок, смешение', () => {
    for (const ok of [['1', '2', '3'], ['1.1', '1.2', '2.1'], ['1', '2', 'А.1', 'А.2', 'Б.1']]) assert.deepEqual(sequenceIssues(ok), [], ok.join());
    assert.deepEqual(sequenceIssues(['1', '1', '2']), ['номер 1 повторяется']);
    assert.deepEqual(sequenceIssues(['1', '3']), ['перед номером 3 пропущен 2']);
    assert.deepEqual(sequenceIssues(['1.1', '1.4']), ['перед номером 1.4 пропущены 1.2–1.3']);
    assert.deepEqual(sequenceIssues(['1', '3', '2']).at(-1), 'номер 2 стоит после 3');
    assert.match(sequenceIssues(['1', '2.1'])[0]!, /^смешаны/u);
  });

  it('ссылки: сокращения, перечисления и промежутки', () => {
    assert.deepEqual([...mentioned('в табл. 2, таблицах 3 и 4; рис. 1', 'table')], ['2', '3', '4']);
    assert.deepEqual([...mentioned('на рисунках 1–3 и 2.1, рис.5', 'figure')], ['1', '2', '3', '2.1', '5']);
    assert.deepEqual([...mentioned('каприс 7', 'figure')], []);
  });

  it('фраза «Таблица 1 показывает…» подписью не считается, ссылкой — считается', async () => {
    const r = await check(GOOD.replace('См. таблицу 1 и рисунок 1.', 'См. рисунок 1.') + para('Таблица 1 показывает результат.'));
    assert.match(r['table-order']!.found, /^подписей таблиц: 1,/u);
    assert.equal(r['table-refs']!.status, 'ok');
  });

  it('вид подписи по 7.32: место, тире, точка, «Рис.»; у диссертации вид не проверяется', async () => {
    const wrong = body('См. табл. 1 и рис. 1.') + TABLE + para('Таблица 1. Параметры.', CENTER) + para('') + PICTURE + para('Рис. 1 - Схема', CENTER);
    const r = await check(wrong);
    for (const part of ['одпись под таблицей', 'нет тире', 'точка в конце', 'не слева']) assert.ok(r['table-caption']!.found.includes(part), part);
    assert.match(r['figure-caption']!.found, /«Рис\.» вместо «Рисунок»: 1; нет тире между номером и названием: 1/u);
    assert.equal((await check(wrong, 'diss'))['table-caption'], undefined);
  });

  it('номер подписи ставит сам Word — из нумерованного списка', async () => {
    const numbering = '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:lvlText w:val="Таблица %1 —"/></w:lvl></w:abstractNum><w:num w:numId="5"><w:abstractNumId w:val="0"/></w:num>';
    const cap = (t: string) => para(t, `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="5"/></w:numPr>${NOIND}`) + TABLE;
    const r = await check(body('См. таблицы 1, 2.') + cap('Первая') + cap('Вторая'), 'vkr', { numbering });
    assert.match(r['table-order']!.found, /^подписей таблиц: 2, номера идут подряд$/u);
    assert.equal(r['table-refs']!.status, 'ok');
  });

  it('таблица есть, подписей нет — «проверьте вручную»; в отчёте текстом только замечания', async () => {
    const report = checkModel(await parseDocx(docx(body() + TABLE)), 'vkr');
    assert.deepEqual(report.checks.filter((c) => c.status === 'note').map((c) => c.id), ['headings', 'table-order']);
    const text = reportText(report);
    assert.match(text, /^Проверка оформления по ГОСТ 7\.32-2017\n\n1\. Заголовки \(проверьте вручную\)/u);
    assert.doesNotMatch(text, /Поля страницы/u);
  });
});

describe('страница /proverka-oformleniya', () => {
  const html = read('design', 'CheckPage.dc.html');
  const script = html.slice(html.indexOf('<script type="text/x-dc"'));
  const lib = read('app', 'src', 'lib', 'docx-check.ts');
  const text = html.slice(html.indexOf('</helmet>'), html.indexOf('<script type="text/x-dc"')).replace(/<!--[\s\S]*?-->/gu, ' ').replace(/<[^>]+>/gu, ' ').replace(/[\s\u00a0]+/gu, ' ');

  it('файл не покидает компьютер: нет сетевых вызовов и хранилищ, поле файла — вне формы заявки', () => {
    for (const src of [script, lib]) assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB/u);
    assert.deepEqual([...script.matchAll(/\b(submit\w*)\s*:/gu)].map((m) => m[1]), ['submit']);
    const form = /<form[\s\S]*?<\/form>/u.exec(html)![0];
    assert.doesNotMatch(form, /type="file"/u);
    assert.equal((html.match(/type="file"/gu) ?? []).length, 1);
    assert.match(text, /Файл не покидает ваш компьютер/u);
    assert.match(html, /aria-labelledby="ck-result" class="ym-hide-content"/u, 'замечания с цитатами работы скрыты от Метрики');
  });

  it('числа на странице — те же, что в проверке', async () => {
    for (const s of Object.values(STANDARDS)) assert.ok(text.includes(s.code), s.code);
    assert.match(text, /левое 30, правое 15, верхнее и нижнее 20 мм/u);
    assert.match(text, /левое 25, правое 10, верхнее и нижнее 20 мм/u);
    assert.match(text, /12–14 пт/u);
  });

  it('h1 и заголовок вкладки называют проверку, а не оформитель списка', () => {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/u.exec(html)![1]!.replace(/<[^>]+>/gu, '').replace(/\u00a0/gu, ' ');
    assert.equal(h1, 'Проверка файла Word по ГОСТ');
    assert.match(html, /<title>Проверка оформления Word по ГОСТ онлайн — ProDisser<\/title>/u);
  });

  it('границы названы: методичка сильнее стандарта, нормоконтроль не заменяется', () => {
    assert.match(text, /Если методичка расходится со стандартом, следуйте методичке\./u);
    assert.match(text, /Нормоконтроль кафедры или совета она не заменяет\./u);
  });

  it('маршрут открыт поиску, стоит в карте сайта, в переносе CI и навыка; входы — с «Инструментов» и «Нормоконтроля»', () => {
    const route = read('app', 'src', 'app', 'proverka-oformleniya', 'page.tsx');
    assert.match(route, /canonical: '\/proverka-oformleniya'/u);
    assert.doesNotMatch(route, /index: false/u);
    assert.match(read('app', 'src', 'app', 'sitemap.ts'), /path: '\/proverka-oformleniya'/u);
    for (const file of ['.github/workflows/ci.yml', '.claude/skills/prodisser-visual-style/scripts/sync-check.sh', 'CONTRIBUTING.md']) {
      assert.ok(read(file).includes('CheckPage:CheckPage:proverka-oformleniya'), file);
    }
    for (const page of ['ToolsPage', 'NormPage']) assert.ok(read('design', `${page}.dc.html`).includes('href="./proverka-oformleniya.html"'), page);
    assert.ok(existsSync(path.join(ROOT, 'app/src/components/pages/CheckPage.tsx')));
  });
});
