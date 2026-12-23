/**
 * Файл в переписке (Р-1080) и короткие перечни «Сводки» на телефоне
 * (Р-1081): файл ложится материалом работы, сообщение называет его, отказ
 * по тексту случается до загрузки.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { CABINET_CSS } from '../src/components/cabinet/tokens.ts';

const SRC = path.join(import.meta.dirname, '..', 'src');
const read = (...parts: string[]) => readFileSync(path.join(SRC, ...parts), 'utf8');
process.env.DATABASE_URL ??= 'postgresql://ci:ci@127.0.0.1:5432/ci';
const { MESSAGE_MAX, bodyWithFile } = await import('../src/lib/cabinet/messages.ts');

describe('файл в переписке (Р-1080)', () => {
  it('сообщение называет файл и место, где он лежит', () => {
    assert.equal(
      bodyWithFile('  Посмотрите главу ', 'glava-2.docx'),
      'Посмотрите главу\n\nПриложен файл «glava-2.docx» — в материалах работы.',
    );
  });

  it('пустой и слишком длинный текст — отказ до загрузки', () => {
    assert.throws(() => bodyWithFile('   ', 'a.docx'), /Пустое сообщение/u);
    assert.throws(() => bodyWithFile('а'.repeat(MESSAGE_MAX), 'a.docx'), /Сообщение длиннее/u);
    const actions = read('app', 'cabinet', 'actions.ts');
    const post = actions.slice(actions.indexOf('export async function postMessage'), actions.indexOf('export async function insertMessageTemplate'));
    const order = ['bodyWithFile(', 'uploadVersion(', 'sendMessage('].map((name) => post.indexOf(name));
    assert.ok(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1]!)), String(order));
  });

  it('поле — по правам материалов и только в ветке «клиент — менеджер»', () => {
    const page = read('app', 'cabinet', 'projects', '[code]', 'messages', 'page.tsx');
    assert.match(page, /can\(actor, 'MATERIAL_UPLOAD', ref\) && contributionRefusal\(actor, project\.status, null\) === null/u);
    assert.equal((page.match(/<FileField/gu) ?? []).length, 1);
    assert.ok(page.indexOf('<FileField') > page.indexOf('action={postMessage}'));
  });
});

describe('перечни «Сводки» на телефоне (Р-1081)', () => {
  it('строки с четвёртой скрыты до отметки «Показать все», только до 480 px', () => {
    const css = CABINET_CSS.replace(/\/\*[\s\S]*?\*\//gu, '');
    assert.match(css, /\.cab-short-more\{display:none\}/u);
    assert.match(css, /@media \(max-width:480px\)\{\.cab-short-more\{display:flex[^\n]*:not\(:has\(>\.cab-short-more>input:checked\)\)>ul>li:nth-child\(n\+4\)\{display:none!important\}\}/u);
  });
});
