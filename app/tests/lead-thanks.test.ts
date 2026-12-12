/**
 * Благодарность за заявку — окном поверх страницы (решение Р-406).
 *
 * Проверка по исходникам: макеты остаются источником текста, перенос
 * связывает каждую форму заявки с её благодарностью, окно держит правила
 * дизайн-системы (одна кривая движения, уменьшенное движение, цель 44 px).
 * Окно не закрывается само — его закрывает посетитель (ответ владельца на
 * В-3 30.11.2026, Р-1035; прежде — 3–5 секунд по Р-406).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

// Компонент — TSX, его не импортировать в проверку без сборки: значения
// берутся из исходника.
const COMPONENT = read('app', 'src', 'components', 'LeadThanks.tsx');
const LEAD_SENT_EVENT = /export const LEAD_SENT_EVENT = '([^']+)';/u.exec(COMPONENT)![1]!;

const PAGES = [
  { design: 'StartPage', code: 'StartPage', forms: 2 },
  { design: 'MainPage', code: 'PostgradPage', forms: 2 },
  { design: 'StudentsPage', code: 'StudentsPage', forms: 2 },
  { design: 'BusinessPage', code: 'BusinessPage', forms: 2 },
];

function thanksMap(code: string): Record<string, string> {
  const source = read('app', 'src', 'components', 'pages', `${code}.tsx`);
  const match = /const LEAD_THANKS: Record<string, string> = (\{[\s\S]*?\});/u.exec(source);
  assert.ok(match, `${code}: нет таблицы благодарностей`);
  return JSON.parse(match[1]!) as Record<string, string>;
}

describe('перенос: каждая форма заявки знает свою благодарность', () => {
  for (const page of PAGES) {
    it(`${page.code}: тексты взяты из макета, отзыв не затронут`, () => {
      const design = read('design', `${page.design}.dc.html`);
      const map = thanksMap(page.code);
      assert.equal(Object.keys(map).length, page.forms);
      assert.equal('submitReview' in map, false);
      for (const text of Object.values(map)) {
        assert.match(text, /^Заявка принята/u);
        assert.ok(design.includes(`>${text}</span>`), `текста «${text}» нет в макете`);
      }
    });
  }

  it('правовые страницы и 404 форм заявки не имеют', () => {
    for (const code of ['OfferPage', 'PrivacyPage', 'ConsentPage', 'NotFoundPage']) {
      assert.deepEqual(thanksMap(code), {});
    }
  });

  it('успешная заявка поднимает окно, прочие формы ведут себя по макету', () => {
    const page = read('app', 'src', 'components', 'pages', 'StartPage.tsx');
    assert.ok(page.includes(`new CustomEvent('${LEAD_SENT_EVENT}', { detail: { text: thanks, form } })`));
    assert.match(page, /if \(thanks && typeof window !== 'undefined'\) \{[\s\S]*?return;\s*\}\s*if \(typeof original === 'function'\) original/u);
  });
});

describe('окно благодарности', () => {
  const source = COMPONENT;

  it('не закрывается само: закрывает посетитель кнопкой, Esc или нажатием мимо (Р-1035, В-3)', () => {
    assert.doesNotMatch(source, /LEAD_THANKS_MS|setTimeout\(close|onMouseEnter|onMouseLeave/u);
    assert.match(source, /className="pd-lt-close" onClick=\{close\}/u);
    assert.match(source, /if \(event\.target === event\.currentTarget\) close\(\);/u);
  });

  it('состав: «Спасибо!», текст формы, срок ответа, «Что подготовить к разговору», Telegram и «Закрыть» (Р-1035)', () => {
    const order = ['pd-lt-mark', 'pd-lt-title', 'pd-lt-text', 'pd-lt-when', 'pd-lt-prep', 'pd-lt-tg', 'pd-lt-close'].map((cls) => {
      const at = source.indexOf(`className="${cls}"`);
      assert.ok(at > 0, `нет блока ${cls}`);
      return at;
    });
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'порядок блоков окна');
    assert.match(source, /when: replyLine\(new Date\(\)\), prepare: prepareItems\(window\.location\.pathname\)/u);
    assert.match(source, /Что подготовить к\{'\\u00a0'\}разговору/u);
    assert.match(source, /Написать в\{'\\u00a0'\}Telegram, если срочно/u);
    // Ссылка — та же, что в подвале; новая вкладка; страница в мессенджер не передаётся.
    assert.match(source, /href=\{PRACTICE_TELEGRAM\} target="_blank" rel="noopener noreferrer"/u);
    const contacts = read('app', 'src', 'lib', 'practice-contacts.ts');
    assert.match(contacts, /export const PRACTICE_TELEGRAM = 'https:\/\/t\.me\/prodisser';/u);
    assert.doesNotMatch(source, /t\.me\/prodisser\?|[?&](text|start)=/u);
    assert.match(source, /aria-describedby=\{`\$\{textId\} \$\{whenId\}`\}/u);
  });

  it('плашка до 440 px, прокрутка внутри при нехватке высоты; Tab ходит по двум кнопкам', () => {
    assert.match(source, /\.pd-lt-card\{[^}]*width:min\(440px,100%\);max-height:calc\(100dvh - 32px\);overflow:auto/u);
    assert.match(source, /querySelectorAll<HTMLElement>\('\.pd-lt-tg, \.pd-lt-close'\)/u);
    assert.match(source, /\.pd-lt-close,\.pd-lt-tg\{[^}]*min-height:44px/u);
  });

  it('модальное: диалог с заголовком и текстом, Esc, ловушка Tab, возврат фокуса', () => {
    assert.match(source, /role="dialog"/u);
    assert.match(source, /aria-modal="true"/u);
    assert.match(source, /aria-labelledby=\{titleId\}/u);
    assert.match(source, /aria-describedby=\{`\$\{textId\} /u);
    assert.match(source, /event\.key === 'Escape'/u);
    assert.match(source, /event\.key !== 'Tab'/u);
    assert.match(source, /querySelector<HTMLElement>\('\[type="submit"\]'\)/u);
  });

  it('размытая страница, одна кривая движения, уменьшенное движение, цель 44 px', () => {
    assert.match(source, /backdrop-filter:blur\(6px\)/u);
    assert.match(source, /-webkit-backdrop-filter:blur\(6px\)/u);
    assert.match(source, /--lt-ease:cubic-bezier\(\.2,0,\.2,1\)/u);
    assert.doesNotMatch(source, /cubic-bezier\((?!\.2,0,\.2,1\))/u);
    for (const ms of source.matchAll(/(\d+)ms/gu)) {
      const value = Number(ms[1]);
      assert.ok(value >= 180 && value <= 260, `длительность ${value} мс вне 180–260`);
    }
    assert.match(source, /prefers-reduced-motion:reduce/u);
    for (const size of source.matchAll(/font-size:(\d+)px/gu)) assert.ok(Number(size[1]) >= 12);
  });

  it('стоит в общей разметке рядом с кнопкой замечаний', () => {
    const layout = read('app', 'src', 'app', 'layout.tsx');
    assert.match(layout, /import LeadThanks from '\.\.\/components\/LeadThanks';/u);
    assert.match(layout, /<FeedbackWidget \/>[\s\S]*<LeadThanks \/>/u);
  });
});

describe('страницы после выката не застревают в кэшах (Р-407)', () => {
  const nginx = read('deploy', 'nginx.conf');

  it('годовой s-maxage готовых страниц заменяется на no-cache, прочие заголовки проходят', () => {
    assert.match(nginx, /map \$upstream_http_cache_control \$prodisser_cache_control \{\s*"~s-maxage" "no-cache";\s*default\s+\$upstream_http_cache_control;\s*\}/u);
  });

  it('общий адрес подставляет заголовок из карты и сохраняет HSTS', () => {
    const root = /location \/ \{([\s\S]*?)\n {4}\}/u.exec(nginx.slice(nginx.lastIndexOf('location / {')));
    assert.ok(root);
    const block = root[1]!;
    assert.match(block, /proxy_hide_header Cache-Control;/u);
    assert.match(block, /add_header Cache-Control \$prodisser_cache_control always;/u);
    assert.match(block, /add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;/u);
  });

  it('статика с хэшем в имени по-прежнему хранится год', () => {
    assert.match(nginx, /location \/_next\/static\/ \{[\s\S]*?Cache-Control "public, max-age=31536000, immutable"/u);
  });
});
