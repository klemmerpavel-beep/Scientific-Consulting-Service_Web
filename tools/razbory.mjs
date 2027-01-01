#!/usr/bin/env node
/** Статьи «Разборов» (Р-1100): design/razbory/*.md → app/content. Ключ `--check` — только сверка. */
import { readFileSync } from 'node:fs';
import { ARTICLES_OUTPUT, CARDS_OUTPUT, collect, renderArticles, renderCards, writeAll } from '../app/scripts/razbory.mjs';

if (process.argv.includes('--check')) {
  const articles = collect();
  const same = readFileSync(ARTICLES_OUTPUT, 'utf8') === renderArticles(articles)
    && readFileSync(CARDS_OUTPUT, 'utf8') === renderCards(articles);
  console.log(same ? 'Статьи «Разборов» совпадают с исходниками.' : 'Статьи «Разборов» устарели. Выполните: node tools/razbory.mjs');
  process.exit(same ? 0 : 1);
}
console.log(`Статьи «Разборов»: ${writeAll().length}`);
