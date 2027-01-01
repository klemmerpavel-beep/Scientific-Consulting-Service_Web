/**
 * Статьи раздела «Разборы» (Р-1100): текст правится в `design/razbory/*.md`,
 * а `tools/razbory.mjs` переписывает из него два файла в `app/content/`:
 *
 * - `razbory.generated.ts` — статьи целиком с готовой разметкой. Его читают
 *   только серверные модули: тексты не попадают в сценарии браузера;
 * - `razbory-cards.generated.ts` — данные карточек для `RazborCards`.
 *
 * Дата статьи меняется вместе со свёрткой её файла, как у страниц (Р-1010).
 * Расхождение ловит `tests/razbory-r1100.test.ts`.
 *
 * Разметка файла: шапка `ключ: значение`, строка `---`, затем абзацы, `## `,
 * таблицы `|`, врезки `> `, списки и `**жирный**`. Иного сценарий не знает
 * и бросает ошибку, а не пропускает.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const APP = path.join(import.meta.dirname, '..');
export const SOURCE = path.join(APP, '..', 'design', 'razbory');
export const ARTICLES_OUTPUT = path.join(APP, 'content', 'razbory.generated.ts');
export const CARDS_OUTPUT = path.join(APP, 'content', 'razbory-cards.generated.ts');

const KEYS = ['group', 'order', 'h1', 'card', 'seo', 'desc', 'rel', 'svc', 'cta', 'ctat', 'src'];
const GROUPS = ['postgrad', 'students', 'business'];
const NBSP = '\u00a0';

/** Набор Р-1005: слово в одну-две буквы не остаётся в конце строки; тире в диапазоне не рвётся. */
export function bind(text) {
  const short = /(?<![\p{L}\p{N}_\-./@])(\p{L}{1,2}) (?=\S)/gu;
  return text
    .replace(short, `$1${NBSP}`)
    .replace(short, `$1${NBSP}`)
    .replace(/№ /gu, `№${NBSP}`)
    .replace(/(\d) (?=%|мкм)/gu, `$1${NBSP}`)
    .replace(/(\d)—(\d)/gu, '$1\u2060—\u2060$2');
}

const escape = (text) => text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
const inline = (text) => bind(escape(text)).replace(/\*\*(.+?)\*\*/gu, '<b>$1</b>');

export function toHtml(body, slug) {
  return body.trim().split('\n\n').map((block) => {
    const lines = block.trim().split('\n');
    if (block.startsWith('## ')) return `<h2>${inline(block.slice(3))}</h2>`;
    if (block.startsWith('|')) {
      const [head, , ...rows] = lines.map((line) => line.replace(/^\||\|$/gu, '').split('|').map((cell) => cell.trim()));
      if (rows.some((row) => row.length !== head.length)) throw new Error(`${slug}: в таблице разное число клеток`);
      return `<table><thead><tr>${head.map((h) => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((row) => `<tr>${row.map((cell, i) => `<td data-l="${head[i]}">${inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    if (block.startsWith('> ')) return `<blockquote>${lines.map((line) => `<p>${inline(line.slice(2))}</p>`).join('')}</blockquote>`;
    const list = /^(?:(\d+)\.|-) /u.exec(block);
    if (list) {
      const tag = list[1] ? 'ol' : 'ul';
      return `<${tag}>${lines.map((line) => `<li>${inline(line.replace(/^(?:\d+\.|-) /u, ''))}</li>`).join('')}</${tag}>`;
    }
    if (lines.length > 1 || /^[#`[!]/u.test(block)) throw new Error(`${slug}: неизвестная разметка: ${block.slice(0, 60)}`);
    return `<p>${inline(block)}</p>`;
  }).join('\n');
}

function readPrevious() {
  if (!existsSync(ARTICLES_OUTPUT)) return [];
  const text = readFileSync(ARTICLES_OUTPUT, 'utf8');
  return JSON.parse(text.slice(text.indexOf('= [') + 2, text.lastIndexOf(';')));
}

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date());

export function collect(date = today()) {
  const previous = Object.fromEntries(readPrevious().map((a) => [a.slug, a]));
  return readdirSync(SOURCE).filter((name) => name.endsWith('.md')).map((name) => {
    const slug = name.slice(0, -3);
    const source = readFileSync(path.join(SOURCE, name), 'utf8');
    const at = source.indexOf('\n---\n');
    const head = Object.fromEntries(source.slice(0, at).split('\n').map((line) => {
      const i = line.indexOf(': ');
      return [line.slice(0, i), line.slice(i + 2)];
    }));
    for (const key of KEYS) if (!head[key]) throw new Error(`${slug}: в шапке нет «${key}»`);
    if (!GROUPS.includes(head.group)) throw new Error(`${slug}: неизвестное направление ${head.group}`);
    const mark = /^(.*?)==(.+)==(.*)$/u.exec(bind(head.h1));
    if (!mark) throw new Error(`${slug}: в заголовке нет подсветки ==…==`);
    const body = source.slice(at + 5);
    const sha256 = createHash('sha256').update(source).digest('hex');
    const prev = previous[slug];
    return {
      slug,
      group: head.group,
      order: Number(head.order),
      title: mark.slice(1).join(''),
      h1: mark.slice(1),
      card: bind(head.card),
      seo: head.seo,
      desc: head.desc,
      minutes: Math.max(2, Math.round(body.split(/\s+/u).length / 180)),
      related: head.rel.split(' '),
      services: head.svc.split(';').map((item) => { const [label, href] = item.split('='); return { label: bind(label), href }; }),
      cta: { title: bind(head.cta), text: bind(head.ctat) },
      sources: bind(head.src),
      html: toHtml(body, slug),
      sha256,
      published: prev?.published ?? date,
      modified: prev?.sha256 === sha256 ? prev.modified : date,
    };
  }).sort((a, b) => a.order - b.order);
}

const HEAD = `// Сгенерировано tools/razbory.mjs из design/razbory/*.md. Руками не править:
// правится текст статьи, затем \`node tools/razbory.mjs\` из корня
// репозитория (его же выполняет sync-check.sh). Решение Р-1100.
`;

export const renderArticles = (articles) => `${HEAD}
export type RazborGroup = 'postgrad' | 'students' | 'business';

export type Razbor = {
  slug: string; group: RazborGroup; order: number; title: string; h1: string[]; card: string;
  seo: string; desc: string; minutes: number; related: string[];
  services: { label: string; href: string }[]; cta: { title: string; text: string };
  sources: string; html: string; sha256: string; published: string; modified: string;
};

export const RAZBORY: Razbor[] = ${JSON.stringify(articles, null, 2)};
`;

export const renderCards = (articles) => `${HEAD}
export const RAZBOR_CARDS: Record<string, { slug: string; title: string; card: string }[]> = ${JSON.stringify(
  Object.fromEntries(GROUPS.map((group) => [group, articles.filter((a) => a.group === group).map(({ slug, title, card }) => ({ slug, title, card }))])), null, 2)};
`;

export function writeAll(date) {
  const articles = collect(date);
  writeFileSync(ARTICLES_OUTPUT, renderArticles(articles));
  writeFileSync(CARDS_OUTPUT, renderCards(articles));
  return articles;
}
