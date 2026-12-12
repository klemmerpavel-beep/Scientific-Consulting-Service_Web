/**
 * Переносимая копия прототипа кабинета.
 *
 * Прототип снят обходом работающих экранов и разложен каталогами: переходы
 * записаны каталожными ссылками вида `../../head/manage/`, а логотип ведёт
 * на корень домена. GitHub Pages на каталожный адрес отдаёт `index.html`,
 * и там прототип работает. Но заказчику `github.io` не открывается, а на
 * другой площадке и при открытии с диска каталожная ссылка ведёт в никуда:
 * половина переходов упёрлась бы в «страница не найдена».
 *
 * Этот инструмент делает копию, не зависящую от поведения сервера:
 * каждая ссылка указывает на файл. Копия годится и для публикации на
 * стороннем узле, и для открытия двойным щелчком с диска, и для показа
 * на боевом сайте по адресу `/cabinet-preview/` (решение Р-174) — Next
 * отдаёт файлы из `public/` только по точному пути и каталожный адрес не
 * разворачивает.
 *
 * Исходники в `design/cabinet-prototype/` не правятся: они пересобираются
 * снимком (`tools/cabinet-prototype.mjs`) и обязаны совпадать побайтно.
 * Сам снимок вызывает `buildPortable` в конце работы, поэтому копия для
 * сайта не может отстать от прототипа.
 *
 * Запуск (из корня репозитория):
 *   node tools/cabinet-portable.mjs [каталог назначения]
 */

import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { isExcluded, scrubExcluded } from '../app/scripts/cabinet-public.mjs';
import { writeCabinetArtboards } from '../app/scripts/preview-artboards.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PROTOTYPE = path.join(ROOT, 'design', 'cabinet-prototype');
/**
 * Снимок демо-кабинета: роль клиента, снятая с отдельной базы на
 * вымышленном наполнении `app/scripts/seed-demo.ts` (решение Р-1044).
 */
export const DEMO_SNAPSHOT = path.join(ROOT, 'design', 'cabinet-demo');

/** Куда пишет запуск без аргумента. */
const DEFAULT_OUT = path.join(os.tmpdir(), 'cabinet-portable');

/**
 * Страницы сайта существуют и открываются — ведём на них: правовые и
 * главная с формой заявки (ссылка «Оставить заявку» на странице входа,
 * Т-07, Р-313).
 */
const SITE = 'https://prodisser.ru';
const SITE_PAGES = new Set(['/offer', '/privacy', '/']);

/**
 * Артборды лежат рядом с прототипом и собираются тем же кодом, что и для
 * витрины (`app/scripts/preview-artboards.mjs`). Модуль пишет в `out/cabinet`
 * относительно текущего каталога, поэтому вызывается из промежуточного
 * каталога, где `../design` указывает на репозиторий.
 */
function collectArtboards(out, target) {
  const stage = path.join(out, '.stage');
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(path.join(stage, 'app'), { recursive: true });
  cpSync(path.join(ROOT, 'design', 'cabinet'), path.join(stage, 'design', 'cabinet'), {
    recursive: true,
  });

  const back = process.cwd();
  process.chdir(path.join(stage, 'app'));
  try {
    writeCabinetArtboards();
  } finally {
    process.chdir(back);
  }

  cpSync(path.join(stage, 'app', 'out', 'cabinet', 'artboards'), target, { recursive: true });
  rmSync(stage, { recursive: true, force: true });
}

/** Все файлы каталога относительными путями. */
function walk(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)));
}

/**
 * Переписывает ссылки одного файла.
 *
 * `depth` — глубина файла от корня копии: столько раз `../` нужно, чтобы
 * ссылка на корень домена стала ссылкой на начальный экран прототипа.
 */
function rewrite(html, depth) {
  const up = '../'.repeat(depth);
  return html.replace(/href="([^"]*)"/gu, (whole, target) => {
    // Шапка прототипа ссылается на себя пустым адресом.
    if (target === '') return `href="${up}index.html"`;
    if (target === '/') return `href="${up}index.html"`;
    // Правовая страница — и с якорем: карточка согласования ведёт на
    // `/offer#delivery`, п. 7.2–7.3 оферты (решение Р-290).
    if (SITE_PAGES.has(target.split('#')[0])) return `href="${SITE}${target}"`;
    if (/^(?:[a-z]+:|#|\/\/)/u.test(target)) return whole;
    // Каталожный адрес отдаётся сервером как index.html; на диске и на
    // сторонней площадке такого поведения нет — указываем файл прямо.
    if (target.endsWith('/')) return `href="${target}index.html"`;
    return whole;
  });
}

/**
 * Складывает переносимую копию в указанный каталог.
 *
 * Каталог назначения очищается целиком: копия — производное от снимка, и
 * остаток прошлой сборки в ней был бы файлом, на который ничто не ссылается.
 */
export function buildPortable(outDir) {
  const out = path.resolve(outDir);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // Копия открыта по ссылке без входа: разделы из перечня
  // `cabinet-public.mjs` — «Реклама» руководителя и её документы — в неё не
  // копируются, карточка раздела снимается с экрана (решение Р-1043).
  cpSync(PROTOTYPE, out, {
    recursive: true,
    filter: (from) => !isExcluded(path.relative(PROTOTYPE, from)),
  });
  collectArtboards(out, path.join(out, 'artboards'));

  const files = walk(out).sort();
  let touched = 0;
  for (const name of files) {
    if (!name.endsWith('.html')) continue;
    const file = path.join(out, name);
    const depth = name.split(path.sep).length - 1;
    const before = readFileSync(file, 'utf8');
    const after = rewrite(name.startsWith(`artboards${path.sep}`) ? before : scrubExcluded(before, name), depth);
    if (after !== before) touched += 1;
    writeFileSync(file, after);
  }

  // Перечень для публикации: страница прототипа отдаётся отдельно, всё
  // прочее — сопутствующими файлами.
  writeFileSync(
    path.join(out, 'files.json'),
    `${JSON.stringify(files.filter((name) => name !== 'index.html'), null, 2)}\n`,
  );

  console.log(`Переносимая копия: ${out}`);
  console.log(`Файлов: ${files.length}, из них правлено ссылок в ${touched}`);
  return { out, files, touched };
}

/**
 * Демо-кабинет для посетителей сайта (решение Р-1033; аудит конверсии
 * 29.11.2026, предложение 3.6; ответ владельца на В-7 30.11.2026 «Только
 * экраны клиента»).
 *
 * Прежняя копия `/cabinet-preview/` — приёмочная: в ней все четыре роли,
 * переключатель ролей и артборды. Посетителю сайта из неё нужен только
 * кабинет клиента, и не на её данных: работы показательного клиента
 * прототипа взяты из обезличенного свода книги заказов, суммы и сроки в
 * них настоящие. Поэтому демо-копия собирается из своего снимка
 * `design/cabinet-demo/` — роль клиента на отдельном вымышленном
 * наполнении (решение Р-1044; ответ владельца 02.12.2026 «Условные
 * суммы»). Каталог роли клиента кладётся в корень: вход —
 * `projects/index.html`, «Мои работы». Полоса прототипа
 * («вход как», роли, «Артборды») заменяется подписью «Демонстрация на
 * вымышленных данных» и ссылкой «Оставить заявку» на форму сайта. Ссылка,
 * ведущая из каталога клиента куда-либо ещё в снимке, — ошибка сборки, а не
 * тихий переход: так в копию не попадёт ни экран другой роли, ни путь к нему.
 */
export const DEMO_ENTRY = 'projects/index.html';
const DEMO_REQUEST = `${SITE}/#request`;
const DEMO_TITLE = 'Демо-кабинет ProDisser — вымышленные данные';

const DEMO_BAR = `<div class="pt-demo">
  <p class="pt-demo-text"><strong>Демонстрация на вымышленных данных.</strong> <span>Так выглядит кабинет клиента ProDisser; формы здесь ничего не отправляют.</span></p>
  <a class="pt-demo-cta" href="${DEMO_REQUEST}">Оставить заявку</a>
</div>`;

const DEMO_CSS = `
.pt-demo { display:flex; flex-wrap:wrap; align-items:center; gap:8px 20px; padding:10px 20px;
  background:#14161C; color:#E4E9F1; font-family:'Inter','Helvetica Neue',Arial,sans-serif;
  font-size:14px; line-height:1.45; }
.pt-demo-text { margin:0; flex:1 1 320px; }
.pt-demo-text strong { color:#fff; font-weight:600; }
.pt-demo-cta { display:inline-flex; align-items:center; justify-content:center; min-height:44px;
  padding:0 20px; border-radius:999px; background:#fff; color:#14161C; font-weight:600;
  font-size:15px; text-decoration:none; white-space:nowrap; }
.pt-demo-cta:hover { background:#E4E9F1; }
.pt-demo-cta:focus-visible { outline:3px solid #8FA8C8; outline-offset:2px; }
@media (max-width:560px) { .pt-demo { padding:10px 16px; } .pt-demo-text span { display:block; } }
`;

/** Путь снимка с разделителем `/`. */
const posix = (name) => name.split(path.sep).join('/');

/**
 * Переписывает ссылки одного экрана клиента для демо-копии.
 *
 * `from` — путь файла в снимке (`client/projects/index.html`), `to` — в
 * копии (`projects/index.html`). Ссылка на каталог клиента переводится в
 * файл копии, на сайт — в адрес сайта; любая другая внутренняя ссылка
 * снимка роняет сборку.
 */
function demoRewrite(html, from, to) {
  const fromDir = path.posix.dirname(from);
  const toDir = path.posix.dirname(to);
  const relative = (target) => path.posix.relative(toDir, target);
  return html.replace(/href="([^"]*)"/gu, (whole, target) => {
    // Вордмарк кабинета ведёт «на главную» — в демо-копии это главная сайта.
    if (target === '' || target === '/') return `href="${SITE}/"`;
    if (SITE_PAGES.has(target.split('#')[0])) return `href="${SITE}${target}"`;
    if (/^(?:[a-z]+:|#|\/\/)/u.test(target)) return whole;
    const [plain, hash] = target.split('#');
    const tail = hash === undefined ? '' : `#${hash}`;
    const resolved = path.posix.join(fromDir, plain);
    if (resolved === 'prototype.css') return `href="${relative('prototype.css')}"`;
    if (resolved.startsWith('client/')) {
      const inside = resolved.slice('client/'.length).replace(/\/$/u, '');
      const file = inside.endsWith('.html') ? inside : `${inside}/index.html`;
      return `href="${relative(file)}${tail}"`;
    }
    throw new Error(`Демо-копия: ${from} ссылается вне экранов клиента — ${target}`);
  });
}

/**
 * Складывает демо-кабинет в указанный каталог. Каталог очищается целиком,
 * как и у приёмочной копии.
 */
export function buildDemo(outDir, source = DEMO_SNAPSHOT) {
  const out = path.resolve(outDir);
  const client = path.join(source, 'client');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(path.join(source, 'fonts'), path.join(out, 'fonts'), { recursive: true });
  writeFileSync(
    path.join(out, 'prototype.css'),
    `${readFileSync(path.join(source, 'prototype.css'), 'utf8')}${DEMO_CSS}`,
  );

  const screens = walk(client).filter((name) => name.endsWith('.html')).map(posix).sort();
  for (const name of screens) {
    const from = `client/${name}`;
    let html = readFileSync(path.join(client, name), 'utf8');
    const bars = html.match(/<div class="pt-bar">[\s\S]*?<\/div>\n?/gu) ?? [];
    if (bars.length !== 1) throw new Error(`Демо-копия: у ${from} полос прототипа ${bars.length}, ждали одну`);
    html = html.replace(bars[0], `${DEMO_BAR}\n`);
    html = html.replace(/<title>[^<]*<\/title>/u, `<title>${DEMO_TITLE}</title>`);
    // Кнопка замечаний (Р-403) в снимке — без сценария и никуда не ведёт;
    // посетителю демо-копии её нажимать незачем.
    html = html.replace(/<div class="pd-fb[^"]*"[^>]*><button type="button" class="pd-fb-toggle"[\s\S]*?<\/button><\/div>/gu, '');
    if (!html.includes('<meta name="robots" content="noindex, nofollow">')) {
      throw new Error(`Демо-копия: у ${from} нет запрета индексации`);
    }
    html = demoRewrite(html, from, name);
    const file = path.join(out, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, html);
  }
  if (!screens.includes(DEMO_ENTRY)) throw new Error(`Демо-копия: в снимке нет экрана ${DEMO_ENTRY}`);

  console.log(`Демо-кабинет: ${out}, экранов клиента ${screens.length}, вход — ${DEMO_ENTRY}`);
  return { out, screens };
}

// Запуск из командной строки; при импорте ничего не делается.
//   node tools/cabinet-portable.mjs [каталог]          — приёмочная копия
//   node tools/cabinet-portable.mjs --demo [каталог]   — демо-кабинет (Р-1033)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--demo') buildDemo(process.argv[3] ?? path.join(os.tmpdir(), 'cabinet-demo'));
  else buildPortable(process.argv[2] ?? DEFAULT_OUT);
}
