/**
 * Демо-кабинет: наполнение трёх разделов и ответ на каждое нажатие
 * (решение Р-1110; указания владельца 02.01.2027 «проверить и доработать
 * наполнение» и «настройки плашку в демо личном кабинете можно убрать»).
 *
 * Проверяется: раздела «Настройки» в копии нет, а в меню рабочего кабинета
 * он есть; у каждой работы открывается карточка и каждый её этап; форма
 * «Новой заявки» заполнена и ведёт на «Заявка принята» с оговоркой, что
 * данные не отправлены; файлы «Материалов» скачиваются и совпадают с
 * выдачей кабинета; ни одна форма и ни одна ссылка не остались немыми.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import type { Actor } from '../src/lib/cabinet/access.ts';
import { parseBrief } from '../src/lib/cabinet/brief/parse.ts';
import { readBrief } from '../src/lib/cabinet/brief/read.ts';
import { BRIEF_TEMPLATES } from '../src/lib/cabinet/brief/templates.ts';
import { CLIENT_MEMO, PREPARE_MEMO, memoDocx, prepareDocx } from '../src/lib/cabinet/memos.ts';
import { navFor } from '../src/lib/cabinet/nav.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const DEMO = path.join(ROOT, 'app', 'public', 'demo-cabinet');

const pages = readdirSync(DEMO, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
  .map((entry) => path.relative(DEMO, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .sort();
const html = (name: string) => readFileSync(path.join(DEMO, name), 'utf8');
const plain = (name: string) => html(name).replace(/<[^>]+>/gu, ' ').replace(/&nbsp;|\u00a0|\u202f/gu, ' ').replace(/\s+/gu, ' ');

describe('демо-кабинет: меню (Р-1110)', () => {
  it('«Настроек» нет ни пунктом, ни экраном, ни ссылкой', () => {
    assert.ok(!existsSync(path.join(DEMO, 'settings')));
    for (const name of pages) {
      assert.doesNotMatch(html(name), />\s*Настройки\s*</u, name);
      assert.doesNotMatch(html(name), /href="[^"]*settings/u, name);
    }
  });

  it('в рабочем кабинете «Настройки» клиента остаются', () => {
    const items = navFor({ role: 'CLIENT' } as Actor);
    assert.ok(items.some((item) => item.label === 'Настройки'));
  });
});

describe('демо-кабинет: «Мои работы» (Р-1110)', () => {
  it('четыре работы — идущие и завершённая, — заявка на рассмотрении, без блока первого входа', () => {
    const text = plain('projects/index.html');
    const codes = new Set([...html('projects/index.html').matchAll(/href="(PD-\d{4}-\d{3})\/index\.html"/gu)].map((m) => m[1]));
    assert.equal(codes.size, 4);
    assert.match(text, /Заявка на рассмотрении/u);
    assert.match(text, /Работа завершена/u);
    assert.doesNotMatch(text, /Как устроен кабинет/u);
  });

  it('каждый этап каждой работы открывается своим экраном, а не возвращает к перечню', () => {
    const cards = pages.filter((name) => /^projects\/PD-[^/]+\/index\.html$/u.test(name));
    const stages = new Set(cards.flatMap((name) => [...html(name).matchAll(/href="\.\.\/\.\.\/stages\/(id-\d+)\/index\.html/gu)].map((m) => m[1])));
    assert.equal(stages.size, 5 + 3 + 3 + 2);
    for (const id of stages) assert.ok(pages.includes(`stages/${id}/index.html`), id);
  });

  it('у начатой работы — «Что подготовить» с отмеченными пунктами', () => {
    assert.match(plain('projects/PD-2026-140/index.html'), /Что подготовить · 2 из 4/u);
  });
});

describe('демо-кабинет: «Новая заявка» (Р-1110)', () => {
  const sent = pages.find((name) => name.startsWith('request-sent-'))!;

  it('форма заполнена примером и ведёт на «Заявка принята»', () => {
    const page = html('request/index.html');
    for (const field of ['applicantName', 'supervisorName', 'topic', 'deadline', 'organization', 'speciality', 'phone']) {
      const input = [...page.matchAll(/<input[^>]*>/gu)].map((m) => m[0]).find((tag) => tag.includes(`name="${field}"`));
      assert.match(input ?? '', / value="[^"]+"/u, field);
    }
    assert.ok(page.includes(`onsubmit="location.href='../${sent}';return false"`));
  });

  it('экран «Заявка принята» говорит, что данные посетителя не отправлены', () => {
    const text = plain(sent);
    assert.match(text, /Ваши данные никуда не отправлены/u);
    assert.match(text, /Заявка принята/u);
    // Номер — тот же, что в «Моих работах».
    const number = /request-sent-(\d+)/u.exec(sent)![1]!;
    assert.ok(text.includes(`№ ${number}`) && plain('projects/index.html').includes(`№ ${number}`));
  });
});

describe('демо-кабинет: «Материалы» (Р-1110)', () => {
  const file = (name: string) => readFileSync(path.join(DEMO, 'downloads', name));

  it('каждая кнопка скачивает файл из каталога, лишних файлов нет', () => {
    const links = [...html('materials/index.html').matchAll(/href="\.\.\/downloads\/([^"]+)" download="([^"]+)"/gu)];
    assert.deepEqual(links.map((m) => m[1]!).sort(), readdirSync(path.join(DEMO, 'downloads')).sort());
    assert.doesNotMatch(html('materials/index.html'), /download=""/u);
  });

  it('шаблоны и памятки — те же, что выдаёт кабинет', () => {
    for (const template of BRIEF_TEMPLATES) assert.ok(file(template.ascii).equals(template.build()), template.ascii);
    assert.ok(file(CLIENT_MEMO.ascii).equals(memoDocx(CLIENT_MEMO)));
    assert.ok(file(PREPARE_MEMO.ascii).equals(prepareDocx()));
  });

  it('пример анкеты узнаётся разборщиком, форма заявки заполнена из него', () => {
    const brief = parseBrief(readBrief(file('primer-1.docx')).lines);
    assert.ok(brief.fields.topic !== undefined && html('request/index.html').includes(brief.fields.topic));
    assert.deepEqual(brief.issues, []);
    assert.equal(parseBrief(readBrief(file('primer-2.docx')).lines).article, true);
  });
});

describe('демо-кабинет: нажатия без ответа (Р-1110)', () => {
  it('у каждой формы есть ответ, у каждой ссылки — место назначения', () => {
    for (const name of pages) {
      const page = html(name);
      assert.ok(!page.includes('onsubmit="return false"'), name);
      for (const [tag] of page.matchAll(/<form[^>]*>/gu)) assert.match(tag, /onsubmit="location\./u, name);
      for (const [tag] of page.matchAll(/<a [^>]*href="#"[^>]*>/gu)) assert.match(tag, /aria-current/u, `${name}: ${tag}`);
      for (const id of ['pt-demo-form', 'pt-demo-file']) assert.ok(page.includes(`id="${id}"`), name);
    }
  });
});
