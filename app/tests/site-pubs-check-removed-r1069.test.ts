/**
 * «Проверьте свой минимум» на «Аспирантам» снят (Р-1069; замечание владельца
 * 19.12.2026, п. 8: «Проверьте свой минимум убрать из этого блока»).
 *
 * Блок расчёта появился по Р-1040 и стоял в карточке п. 13 раздела
 * `#articles` между таблицей минимумов и подвалом. Таблица `pubRows` и подвал
 * остаются; полей, состояния расчёта и живой области ответа нет.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const SRC = read('design', 'MainPage.dc.html');
const TSX = read('app', 'src', 'components', 'pages', 'PostgradPage.tsx');

describe('«Аспирантам»: расчёта «Проверьте свой минимум» нет (Р-1069)', () => {
  for (const [name, src] of [['макет', SRC], ['компонент', TSX]] as const) {
    it(`${name}: ни разметки, ни состояния расчёта`, () => {
      assert.doesNotMatch(src, /pd-pubcheck|mp-pubcheck/u);
      assert.doesNotMatch(src, /pubDeg|pubField|pubCount|pubSay|setPubCount/u);
    });
  }

  it('таблица минимумов п. 13 и подвал карточки остались', () => {
    assert.match(SRC, /pubRows/u);
    assert.match(SRC, /<div class="pd-pubpad pd-pubfoot"/u);
    assert.match(TSX, /pd-pubfoot/u);
  });
});
