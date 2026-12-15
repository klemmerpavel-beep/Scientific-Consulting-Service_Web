/**
 * Портреты ролей первого экрана под курсором крупнее (Р-947). Замечание
 * владельца с кнопки 08.11.2026: «сделать так, чтобы картинки на hero блоке
 * увеличивались при наведении на 25—30 %». Отклик на действие в пределах
 * Р-43: только transform, 220 мс, на сенсорных экранах и при уменьшенном
 * движении портрет стоит на месте; рост идёт от нижней точки круга, чтобы
 * подпись роли под портретом не закрывалась.
 *
 * Р-1057 (замечание владельца 15.12.2026, «Доработка», п. 4): круг,
 * выросший на 28 % от нижней точки, закрывал метку «Кто сопровождает
 * работу» над ним. Теперь круг растёт на 6 % — меньше промежутка до текста
 * над ним (17,8 px), — а снимок внутри круга на 20 %: лицо крупнее на 27 %
 * (1,06 × 1,2), текст над и под портретом открыт.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

/** Масштаб правила наведения `.pd-zoom:hover` — число из `scale(…)`. */
export function zoomScale(css: string): number {
  const rule = /@media \(hover:hover\)\{\.pd-zoom:hover\{transform:scale\(([\d.]+)\)/u.exec(css);
  return rule ? Number(rule[1]) : Number.NaN;
}

/** Масштаб снимка внутри круга при наведении (Р-1057). */
export function innerScale(css: string): number {
  const rule = /@media \(hover:hover\)\{\.pd-zoom:hover\{[^}]*\}\.pd-zoom:hover>\*\{transform:scale\(([\d.]+)\)\}/u.exec(css);
  return rule ? Number(rule[1]) : Number.NaN;
}

/** Круг растёт не больше чем на 6 %, лицо в итоге крупнее на 25—30 %. */
function assertZoom(css: string): void {
  const frame = zoomScale(css);
  const inner = innerScale(css);
  assert.ok(frame > 1 && frame <= 1.06, `круг ${frame}: выше 1,06 (13,4 px у портрета 224 px) он заходит на текст над портретом (Р-1057)`);
  const face = frame * inner;
  assert.ok(face >= 1.25 && face <= 1.3, `лицо ${face.toFixed(3)} вне 1,25—1,30 (Р-947)`);
  assert.match(css, /\.pd-zoom>\*\{transform-origin:50% 40%;transition:transform 220ms cubic-bezier\(\.2,0,\.2,1\)\}/u);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.pd-zoom:hover,\.pd-zoom:hover>\*\{transform:none!important/u);
}

describe('портреты первого экрана увеличиваются при наведении (Р-947)', () => {
  const design = read('design', 'StartPage.dc.html');

  it('посадочная: оба портрета ролей несут класс pd-zoom', () => {
    const hero = design.slice(design.indexOf('class="pd-hero-art"'), design.indexOf('class="pd-metrics"'));
    const circles = hero.match(/<span class="pd-zoom" style="width:\d+px;height:\d+px;border-radius:50%/gu) ?? [];
    assert.equal(circles.length, 2, 'портретов с увеличением должно быть два: куратор и менеджер');
  });

  it('лицо крупнее на 25—30 %, круг — не больше чем на 6 %, только при настоящем наведении (Р-947, Р-1057)', () => {
    assertZoom(design);
    assert.match(design, /\.pd-zoom\{position:relative;transform-origin:50% 100%;transition:transform 220ms cubic-bezier\(\.2,0,\.2,1\)/u);
    assert.ok(read('app', 'src', 'components', 'pages', 'StartPage.tsx').includes('.pd-zoom:hover{transform:scale(1.06)'), 'правило не перенесено в компонент');
  });

  it('проба: правило без условия наведения не считается', () => {
    assert.ok(Number.isNaN(zoomScale('.pd-zoom:hover{transform:scale(1.28)}')));
    assert.ok(Number.isNaN(innerScale('.pd-zoom:hover>*{transform:scale(1.2)}')));
    // Прежнее правило Р-947 (круг на 28 %) тест теперь не пропускает.
    assert.throws(() => assertZoom('@media (hover:hover){.pd-zoom:hover{transform:scale(1.28);z-index:2}}'));
  });
});

/**
 * Р-951: то же увеличение на «Аспирантам», «Студентам» и «Компаниям» —
 * замечание владельца говорит «на всех страницах, где есть такие картинки с
 * ролями людей». Тень у портретов этих страниц своя, встроенная; правило
 * меняет только масштаб.
 */
describe('портреты первого экрана профильных страниц увеличиваются при наведении (Р-951)', () => {
  const PAGES = [['MainPage', 'PostgradPage', ['mp-photo-1', 'mp-photo-2']], ['StudentsPage', 'StudentsPage', ['sp-stud-1', 'sp-stud-2']], ['BusinessPage', 'BusinessPage', ['bp-photo-1', 'bp-photo-2']]] as const;

  for (const [page, component, slots] of PAGES) {
    it(`${page}: оба портрета несут класс pd-zoom, лицо крупнее на 25—30 %, круг — до 6 %`, () => {
      const design = read('design', `${page}.dc.html`);
      for (const slot of slots) {
        const at = design.indexOf(`<image-slot id="${slot}"`);
        assert.ok(at > 0, `нет слота ${slot}`);
        const wrapper = design.slice(design.lastIndexOf('<span', at), at);
        assert.match(wrapper, /^<span class="(?:[\w-]+ )?pd-zoom" style="[^"]*border-radius:50%/u, `портрет ${slot} без увеличения`);
      }
      assertZoom(design);
      assert.match(design, /\.pd-zoom\{position:relative;transform-origin:50% 100%;transition:transform 220ms cubic-bezier\(\.2,0,\.2,1\)\}/u);
      assert.ok(read('app', 'src', 'components', 'pages', `${component}.tsx`).includes('.pd-zoom:hover{transform:scale(1.06)'), 'правило не перенесено в компонент');
    });
  }
});
