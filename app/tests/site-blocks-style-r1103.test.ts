/**
 * Единый стиль блоков (Р-1104, Р-1106, Р-1107; замечания владельца 02.01.2027).
 *
 * - «Контакты»: фигуры команды без подложки, карточка роли закрывает низ
 *   фигуры; связь — плитками с объёмными изображениями; карта не растянута
 *   по вертикали (пропорции 640 × 353).
 * - Объёмные изображения карточек — декоративные: пустой alt и aria-hidden,
 *   файл лежит в обеих папках ассетов.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const section = (html: string, id: string) => {
  const at = html.indexOf(`<section id="${id}"`);
  assert.ok(at >= 0, `нет раздела #${id}`);
  return html.slice(at, html.indexOf('</section>', at)).replace(/<!--[\s\S]*?-->/gu, '');
};

describe('единый стиль блоков (Р-1104, Р-1107)', () => {
  const contacts = read('design', 'ContactsPage.dc.html');

  it('«Контакты»: четыре фигуры команды, каждая со своей ролью', () => {
    const files = [...section(contacts, 'team').matchAll(/assets\/crew\/([a-z]+)\.webp/gu)].map((m) => m[1]);
    assert.deepEqual([...new Set(files)].sort(), ['editor', 'expert', 'manager', 'method']);
  });

  it('«Контакты»: карта в собственных пропорциях — ширина на всю карточку, высота auto', () => {
    const img = /<img[^>]*st-russia\.svg[^>]*>/u.exec(contacts)?.[0] ?? '';
    assert.match(img, /width="640" height="353"/u);
    assert.match(img, /width:100%;height:auto/u);
  });

  it('объёмные изображения во всех макетах декоративные, файлы есть в обеих папках', () => {
    for (const f of readdirSync(path.join(ROOT, 'design')).filter((x) => x.endsWith('.dc.html'))) {
      const html = read('design', f);
      for (const [tag] of html.matchAll(/<img\b[^>]*assets\/art\/(?:pd|ex)-3d-[^>]*>/gu)) assert.match(tag, /\balt=""/u, `${f}: ${tag.slice(0, 120)}`);
      for (const [name] of html.matchAll(/\b(?:pd|ex)-3d-[a-z]+\b/gu)) {
        for (const dir of ['design/assets/art', 'app/public/assets/art']) assert.ok(existsSync(path.join(ROOT, dir, `${name}.webp`)), `${f}: ${dir}/${name}.webp нет`);
      }
    }
  });
});
