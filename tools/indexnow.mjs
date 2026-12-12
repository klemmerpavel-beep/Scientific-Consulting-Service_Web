#!/usr/bin/env node
/**
 * Сообщить Яндексу об изменённых страницах по протоколу IndexNow (Р-1024).
 *
 * Запуск из корня репозитория:
 *   node tools/indexnow.mjs             страницы, изменённые этим выпуском, и адреса
 *                                       sitemap.xml с датой за последние восемь дней
 *   node tools/indexnow.mjs --all       все адреса sitemap.xml
 *   node tools/indexnow.mjs --dry-run   показать, что ушло бы, и ничего не отправлять
 *
 * Выполняется последним шагом «Выката на боевой сервер». Отказ Яндекса или
 * сети выкат не роняет: сайт уже обновлён, а страницы робот найдёт и по
 * sitemap.xml — код выхода всегда 0, причина пишется в журнал.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { ENDPOINT, HOST, KEY, changedSince, parsePageDates, parseSitemap, payload, pickChanged, today } from '../app/scripts/indexnow.mjs';

const DATES = 'app/content/page-dates.generated.ts';

/**
 * Страницы, изменённые выпуском: свёртки макетов выкаченного коммита против
 * его первого родителя — прежнего состояния `main` (Р-1030). Нет истории
 * или файла — пустой список, остаётся окно по датам.
 */
function releaseChanges() {
  try {
    const root = path.resolve(import.meta.dirname, '..');
    const current = parsePageDates(readFileSync(path.join(root, DATES), 'utf8'));
    const previous = parsePageDates(execFileSync('git', ['show', `HEAD^1:${DATES}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    return changedSince(previous, current);
  } catch {
    return [];
  }
}

const args = new Set(process.argv.slice(2));
const base = `https://${HOST}`;

try {
  const sitemap = await fetch(`${base}/sitemap.xml`, { signal: AbortSignal.timeout(20000) });
  if (!sitemap.ok) throw new Error(`sitemap.xml отвечает ${sitemap.status}`);
  const entries = parseSitemap(await sitemap.text());
  const inMap = new Set(entries.map(({ loc }) => loc));
  // Изменённое выпуском — только то, что есть в карте сайта: закрытых от
  // индексации страниц Яндексу не сообщают.
  const released = releaseChanges().filter((url) => inMap.has(url));
  const urls = args.has('--all') ? [...inMap] : [...new Set([...released, ...pickChanged(entries, today())])];
  console.log(`IndexNow: в карте ${entries.length} адресов, изменено выпуском ${released.length}, к отправке ${urls.length}`);
  for (const url of urls) console.log(`  ${url}`);
  if (urls.length === 0 || args.has('--dry-run')) process.exit(0);

  // Яндекс проверяет право на отправку по файлу ключа: без него запрос бесполезен.
  const keyFile = await fetch(`${base}/${KEY}.txt`, { signal: AbortSignal.timeout(20000) });
  if (!keyFile.ok || (await keyFile.text()).trim() !== KEY) throw new Error(`файл ключа ${base}/${KEY}.txt недоступен или не совпадает с ключом`);

  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload(urls)),
    signal: AbortSignal.timeout(20000),
  });
  // 200 — принято; 202 — принято, ключ ещё проверяется (первые отправки).
  const note = response.status === 200 ? 'принято' : response.status === 202 ? 'принято, ключ проверяется' : `отказ: ${(await response.text()).slice(0, 300)}`;
  console.log(`IndexNow: Яндекс ответил ${response.status} — ${note}`);
} catch (error) {
  console.log(`IndexNow: не отправлено — ${error instanceof Error ? error.message : error}`);
}
