/**
 * Посадочная, «Обязательства и документы» — снова лента отдельных карточек
 * (Р-1067, замечание владельца 19.12.2026: «вернуть этот блок как было ранее,
 * картинки svg заменить на более точные и понятные, как в блоке выше, только
 * маленькие»). Отменяет карточку-список Р-992.
 *
 * Шесть карточек лентой со стрелками и полосой прогресса, как «Что входит в
 * сопровождение»; у каждой — метка, объёмное изображение 56 px, заголовок и
 * абзац. Изображения не повторяют изображения «Что входит» (Р-633, Р-810).
 * Метки и заголовки пунктов прежние.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const plain = (s: string) => s.replace(/<[^>]+>/gu, '').replace(/\s+/gu, ' ').trim();

/** Раздел посадочной по тексту заголовка h2 (неразрывный пробел — тоже пробел). */
function sectionBy(html: string, title: string): string {
  const head = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gu)].find((m) => plain(m[1]) === title);
  assert.ok(head?.index !== undefined, `нет раздела «${title}»`);
  return html.slice(html.lastIndexOf('<section', head.index), html.indexOf('</section>', head.index));
}

const ITEMS: Array<[string, string, string]> = [
  ['ex-3d-contract', 'Договор об оказании услуг', 'Объём, сроки и порядок приёмки зафиксированы письменно'],
  ['ex-3d-envelope', 'Возврат по заявлению', 'Этап не сдан в срок — оплата за него возвращается'],
  ['ex-3d-shield', 'Соглашение о неразглашении', 'Материалы не выходят за пределы проектной команды'],
  ['pd-3d-sheets', 'Смета', 'Смета считается после разбора материала'],
  ['pd-3d-calendar', 'Оплата по этапам', 'Следующий этап оплачивается после приёмки предыдущего'],
  ['pd-3d-bubbles', 'Регламент правок', 'Правки в рамках этапа входят в стоимость'],
];

describe('посадочная: «Обязательства и документы» — лента карточек с объёмными изображениями (Р-1067)', () => {
  const html = read('design', 'StartPage.dc.html');
  const tsx = read('app', 'src', 'components', 'pages', 'StartPage.tsx');
  const obl = () => sectionBy(html, 'Обязательства и документы');

  it('лента со стрелками и полосой прогресса; карточки-списка нет', () => {
    const section = obl();
    assert.match(section, /<div data-carousel="grt" class="pd-grt" tabindex="0" role="group"/u);
    assert.match(section, /aria-label="Предыдущие карточки" onClick="\{\{ prevGrt \}\}"/u);
    assert.match(section, /aria-label="Следующие карточки" onClick="\{\{ nextGrt \}\}"/u);
    assert.match(html, /grtScale/u);
    assert.doesNotMatch(section, /<ul class="pd-obl"/u);
    assert.doesNotMatch(html, /\.pd-obl\{/u, 'правила карточки-списка остались');
    assert.match(tsx, /data-carousel="grt"/u);
  });

  it('шесть карточек: прежние метки и заголовки, объёмное изображение 56 px вместо значка', () => {
    const items = [...obl().matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gu)].map((m) => {
      const art = /assets\/art\/([\w-]+)\.webp" alt="" aria-hidden="true" width="56" height="56"/u.exec(m[1])?.[1] ?? '';
      const label = plain(/<span style="font-family:'Inter'[^"]*text-transform:uppercase;color:var\(--pd-accent\)">([\s\S]*?)<\/span>/u.exec(m[1])?.[1] ?? '');
      const title = plain(/<h3\b[^>]*>([\s\S]*?)<\/h3>/u.exec(m[1])?.[1] ?? '');
      return [art, label, title];
    });
    assert.deepEqual(items, ITEMS);
    for (const card of obl().match(/<article\b[\s\S]*?<\/article>/gu) ?? []) assert.doesNotMatch(card, /assets\/icons\//u, 'в карточках остались значки-маски');
  });

  it('изображения не повторяют «Что входит в сопровождение» (Р-633, Р-810)', () => {
    const scope = sectionBy(html, 'Что входит в сопровождение');
    for (const [art] of ITEMS) assert.ok(!scope.includes(`${art}.webp`), `${art} стоит и в «Что входит»`);
  });
});
