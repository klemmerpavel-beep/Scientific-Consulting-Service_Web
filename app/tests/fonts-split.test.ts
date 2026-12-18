/**
 * Гарнитуры — ядро и расширение (решение Р-1060). Ядро (латиница,
 * кириллица, знак рубля) предзагружается, расширенная латиница — отдельным
 * файлом без предзагрузки: браузер берёт его, только если на странице есть
 * такой знак. Прежде оба диапазона лежали в одном файле, и каждый первый
 * визит тянул 77 КБ глифов, которых на русских страницах нет.
 *
 * Проверки держат три вещи: диапазоны в `layout.tsx` совпадают с
 * диапазонами скрипта подготовки, у каждого семейства ровно одно ядро с
 * предзагрузкой и одно расширение без неё, моноширинная гарнитура объявлена
 * только в каркасе кабинета, и тексты сайта и кабинета не
 * содержат знаков расширения — иначе экономия молча пропадёт.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const layout = read('app', 'src', 'app', 'layout.tsx');
const cabinetLayout = read('app', 'src', 'app', 'cabinet', 'layout.tsx');
const script = read('tools', 'fonts-subset.py');

/** Диапазон из Python-скрипта: склейка строк в скобках после имени. */
function pythonRange(name: string): string {
  const block = new RegExp(`^${name} = \\(\\n([\\s\\S]*?)\\n\\)`, 'mu').exec(script)?.[1] ?? '';
  return [...block.matchAll(/'([^']*)'/gu)].map((m) => m[1]).join('');
}

const normalize = (range: string) => range.replace(/\s+/gu, '').split(',').filter(Boolean).join(',');

/** Вызовы localFont в каркасе: файл, диапазон и предзагрузка. */
function faces(source: string = layout + cabinetLayout) {
  return [...source.matchAll(/localFont\(\{([\s\S]*?)\n\}\);/gu)].map((m) => {
    const body = m[1]!;
    return {
      file: /src: '(?:\.\.\/)+fonts\/([^']+)'/u.exec(body)?.[1] ?? '',
      family: /prop: 'font-family', value: "'([^']+)'"/u.exec(body)?.[1] ?? '',
      range: /prop: 'unicode-range',\s*value:\s*'([^']+)'/u.exec(body)?.[1] ?? '',
      preload: !/preload: false/u.test(body),
    };
  });
}

function ranges(range: string): [number, number][] {
  return normalize(range)
    .split(',')
    .map((part) => {
      const [a, b] = part.replace(/^U\+/u, '').split('-');
      return [parseInt(a!, 16), parseInt(b ?? a!, 16)];
    });
}

describe('гарнитуры: ядро и расширение (Р-1060)', () => {
  const core = normalize(pythonRange('CORE'));
  const ext = normalize(pythonRange('EXT'));

  it('скрипт подготовки объявляет оба диапазона', () => {
    assert.ok(core.includes('U+0400-045F'), 'в ядре нет кириллицы');
    assert.ok(core.includes('U+20BD'), 'в ядре нет знака рубля');
    assert.ok(ext.includes('U+0100-0130'), 'в расширении нет расширенной латиницы');
  });

  it('диапазоны ядра и расширения не пересекаются', () => {
    const a = ranges(core);
    const b = ranges(ext);
    for (const [x1, x2] of a) for (const [y1, y2] of b) assert.ok(x2 < y1 || y2 < x1, `пересечение ${x1.toString(16)}—${y2.toString(16)}`);
  });

  for (const family of ['Literata', 'Inter', 'JetBrains Mono']) {
    it(`${family}: ядро с предзагрузкой и расширение без неё`, () => {
      const own = faces().filter((face) => face.family === family);
      assert.equal(own.length, 2);
      const [main, extra] = [own.find((f) => !f.file.endsWith('-ext.woff2')), own.find((f) => f.file.endsWith('-ext.woff2'))];
      assert.ok(main && extra);
      assert.equal(main.preload, true);
      assert.equal(extra.preload, false);
      assert.equal(normalize(main.range), core);
      assert.equal(normalize(extra.range), ext);
      for (const face of own) assert.ok(existsSync(path.join(ROOT, 'app', 'src', 'fonts', face.file)), face.file);
    });
  }

  it('страницы сайта не объявляют моноширинную гарнитуру: она только в кабинете', () => {
    assert.deepEqual(
      faces(layout).map((face) => face.family).sort(),
      ['Inter', 'Inter', 'Literata', 'Literata'],
    );
    assert.deepEqual(faces(cabinetLayout).map((face) => face.family), ['JetBrains Mono', 'JetBrains Mono']);
  });

  it('предзагрузка страниц сайта легче прежней: два ядра меньше 140 КБ', () => {
    const total = faces(layout)
      .filter((face) => face.preload)
      .reduce((sum, face) => sum + statSync(path.join(ROOT, 'app', 'src', 'fonts', face.file)).size, 0);
    assert.ok(total < 140 * 1024, `ядра весят ${total} байт`);
  });

  it('в текстах сайта и кабинета нет знаков расширения', () => {
    const extRanges = ranges(ext);
    const hit = (ch: string) => {
      const code = ch.codePointAt(0)!;
      return extRanges.some(([a, b]) => code >= a && code <= b);
    };
    const files: string[] = [];
    const walk = (dir: string, test: (name: string) => boolean) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full, test);
        else if (test(name)) files.push(full);
      }
    };
    walk(path.join(ROOT, 'design'), (name) => name.endsWith('.dc.html'));
    walk(path.join(ROOT, 'app', 'src', 'components'), (name) => name.endsWith('.tsx') || name.endsWith('.ts'));
    walk(path.join(ROOT, 'app', 'src', 'app'), (name) => name.endsWith('.tsx') || name.endsWith('.ts'));
    const guilty = files
      .map((file) => [path.relative(ROOT, file), [...new Set([...readFileSync(file, 'utf8')].filter(hit))].join('')] as const)
      .filter(([, chars]) => chars !== '');
    assert.deepEqual(guilty, []);
  });
});
