/**
 * Собирает статическую витрину проекта.
 *
 * Витрина — это семь страниц со всеми переходами и всей интерактивностью,
 * но без сервера: заявки не отправляются, базы нет, персональные данные
 * никуда не уходят. Нужна, чтобы показать проект по ссылке, пока рабочая
 * площадка не выбрана.
 *
 * Статический вывод Next не умеет четырёх вещей, которые есть в проекте:
 * обработчик заявки (POST), robots.txt, sitemap.xml и весь кабинет — они
 * серверные по существу. Кабинет держит сессии, базу и одноразовые ссылки
 * входа; статической витрине он не нужен и в неё не собирается. На время
 * сборки всё это убирается в сторону и возвращается обратно в любом
 * случае, включая падение сборки. Взамен убранного обработчика robots.txt
 * (`src/app/robots.txt/route.ts`, Р-776) витрине
 * дописывается статический robots.txt с Disallow: /, а взамен кабинета —
 * его прототип: связанный обход снимков настоящих экранов по ролям, и
 * артборды для приёмки облика. И то и другое выкладывает
 * `preview-artboards`; кнопка «Личный кабинет» есть на каждой странице, и
 * вести её в никуда хуже, чем показать раздел снимками.
 *
 *   PREVIEW_BASE_PATH=/имя-репозитория node scripts/build-preview.mjs
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { writeCabinetArtboards, writeCabinetPrototype } from './preview-artboards.mjs';

// Прятать внутри src/app нельзя: Next обходит всю папку и считает
// маршрутом даже каталог, начинающийся с точки. Убираем за пределы дерева.
const shelf = '.preview-aside';
const basePath = process.env.PREVIEW_BASE_PATH ?? '';

const aside = [
  ['src/app/api', `${shelf}/api`],
  // Только файл маршрута: правила в `body.ts` рядом читает тест, и
  // проверка типов сборки витрины без него падает (Р-776).
  ['src/app/robots.txt/route.ts', `${shelf}/robots-route.ts`],
  ['src/app/sitemap.ts', `${shelf}/sitemap.ts`],
  // Кабинет убирается целиком: он весь серверный — вход по одноразовой
  // ссылке, обработчики, запросы к базе. В статическом выводе такой раздел
  // не собирается вовсе, и сборка витрины падала на `/cabinet/enter/[token]`
  // с «Failed to collect page data». Раньше на этом месте лежала страница из
  // макета, и вопрос не возникал.
  ['src/app/cabinet', `${shelf}/cabinet`],
  // Копия прототипа для боевого сайта (решение Р-174). В витрине прототип
  // уже публикуется из `design/` тем же кодом, и вторая его копия добавила
  // бы к артефакту 2,6 МБ ради тех же самых снимков.
  ['public/cabinet-preview', `${shelf}/cabinet-preview`],
];

function move(pairs) {
  mkdirSync(shelf, { recursive: true });
  for (const [from, to] of pairs) {
    if (existsSync(from)) renameSync(from, to);
  }
}

move(aside);

try {
  rmSync('.next', { recursive: true, force: true });
  rmSync('out', { recursive: true, force: true });

  execFileSync('npx', ['next', 'build'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_PREVIEW: '1',
      NEXT_PUBLIC_DEMO_STAND: '1',
      PREVIEW_BASE_PATH: process.env.PREVIEW_BASE_PATH ?? '',
    },
  });

  // GitHub Pages прогоняет содержимое через Jekyll, а тот пропускает папки,
  // начинающиеся с подчёркивания, — вместе с ними исчезают все стили и
  // скрипты из _next. Пустой файл .nojekyll это отключает.
  writeFileSync(path.join('out', '.nojekyll'), '');

  // Второй рубеж защиты от индексации. Мета-тег `noindex, nofollow` на
  // страницах ставит layout по NEXT_PUBLIC_DEMO_STAND, но маршрут robots.txt
  // на время сборки убран (он серверный), и `robots.txt` иначе не появится
  // вовсе. Робот, который читает только его, увидел бы стенд открытым.
  writeFileSync(path.join('out', 'robots.txt'), 'User-agent: *\nDisallow: /\n');

  writeCabinetPrototype();
  writeCabinetArtboards();

  prefixInternalLinks();

  console.log('\nВитрина собрана в app/out');
} finally {
  move(aside.map(([from, to]) => [to, from]));
  rmSync(shelf, { recursive: true, force: true });
}


/**
 * Дописывает префикс подпапки к внутренним ссылкам.
 *
 * Next сам приставляет basePath только к своим ресурсам и к ссылкам через
 * next/link. Страницы перенесены из макетов и ходят друг к другу обычными
 * тегами `<a href="/main">`, а снимки — обычными `<img src="/photos/…">`;
 * до них basePath не доходит, и на GitHub Pages, где сайт лежит в подпапке,
 * такие ссылки уводят в корень домена.
 *
 * Правятся и страницы, и сборки: адреса зашиты и в готовую разметку,
 * и в код страниц, который оживляет её в браузере. Поправить только
 * разметку мало — после оживления адреса вернулись бы к исходным.
 */
function prefixInternalLinks() {
  if (!basePath) return;

  // Кабинета в витрине нет (см. список убираемого выше), поэтому его нет и
  // здесь: ссылка на него с посадочной ведёт в «страницу не найдена» стенда.
  const routes = ['main', 'students', 'business', 'offer', 'privacy', 'consent', 'experts', 'tools', 'proverka-oformleniya', 'contacts', 'kandidatskaya-dissertaciya', 'niokr', 'magisterskaya-dissertaciya', 'statya-vak', 'normokontrol', 'patent', 'grant', 'predzashchita-dissertacii', 'ekspertiza-dissertacii', 'zashchita-diploma', 'zamechaniya-k-diplomu',
    'razbory', ...readdirSync('public/assets/razbory').map((name) => `razbory/${name.replace(/\.webp$/u, '')}`)];
  const rules = [
    ...routes.flatMap((r) => [
      // Ссылка с якорем идёт первой: правило без якоря ищет закрывающую
      // кавычку сразу после маршрута и такую ссылку не находит, поэтому
      // «52 позиции», «6 этапов» и «с 2016» на посадочной уходили в корень
      // домена и давали 404 (решение Р-82).
      [`href="/${r}#`, `href="${basePath}/${r}/#`],
      [`"/${r}#`, `"${basePath}/${r}/#`],
      [`href="/${r}"`, `href="${basePath}/${r}/"`],
      [`"/${r}"`, `"${basePath}/${r}/"`],
    ]),
    ['href="/"', `href="${basePath}/"`],
    ['href:"/"', `href:"${basePath}/"`],
    ['"/photos/', `"${basePath}/photos/`],
    // Иконки и иллюстрации пришли из макетов относительными ссылками
    // `./assets/…`. На странице с завершающей косой чертой такая ссылка
    // отсчитывается от самой страницы, а не от корня, и файл не находится.
    ['./assets/', `${basePath}/assets/`],
    // «Разборы» (Р-1100) лежат на уровень глубже, и адреса в них от корня.
    ...['"', "'", '(', '`'].map((q) => [`${q}/assets/`, `${q}${basePath}/assets/`]),
    ['`/razbory/', `\`${basePath}/razbory/`],
  ];

  let touched = 0;

  for (const file of walk('out')) {
    if (!/\.(html|js)$/.test(file)) continue;
    const before = readFileSync(file, 'utf8');
    let after = before;
    for (const [from, to] of rules) after = after.split(from).join(to);
    if (after !== before) {
      writeFileSync(file, after);
      touched += 1;
    }
  }

  console.log(`Внутренние ссылки получили префикс ${basePath} — файлов правлено: ${touched}`);
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}
