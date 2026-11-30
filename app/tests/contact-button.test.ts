/**
 * Кнопка «Связаться» на страницах сайта вместо кнопки замечаний (Р-1036,
 * план «Конверсия-1», С-06; ответ владельца на В-4 30.11.2026 «Заявка,
 * звонок, Telegram», на В-5 — «Полоса и кнопка»). Проверка по исходникам;
 * живая проверка в браузере — в записи решения.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const APP = path.join(import.meta.dirname, '..');
const read = (...parts: string[]) => readFileSync(path.join(APP, ...parts), 'utf8');

const BUTTON = read('src', 'components', 'ContactButton.tsx');
const WIDGET = read('src', 'components', 'FeedbackWidget.tsx');
const LAYOUT = read('src', 'app', 'layout.tsx');

/** Тело CSS-правила по точному селектору. */
function rule(selector: string): string {
  const at = BUTTON.indexOf(`${selector}{`);
  assert.ok(at >= 0, `нет правила ${selector}`);
  return BUTTON.slice(at + selector.length + 1, BUTTON.indexOf('}', at));
}

/** Ссылки меню по порядку: [href, текст]. */
function menuItems(): string[] {
  const menu = BUTTON.slice(BUTTON.indexOf('role="menu"'), BUTTON.indexOf('</ul>'));
  return [...menu.matchAll(/role="menuitem"/gu)].map((m) => menu.slice(m.index!, menu.indexOf('</', m.index!)));
}

describe('кнопка «Связаться»: меню (В-4)', () => {
  it('три пункта по порядку: заявка, звонок, Telegram', () => {
    // В разметке меню: пункт заявки ({request}) первым, затем звонок и Telegram.
    const menu = BUTTON.slice(BUTTON.indexOf('role="menu"'), BUTTON.indexOf('</ul>'));
    assert.ok(menu.indexOf('{request}') > 0 && menu.indexOf('{request}') < menu.indexOf('PRACTICE_PHONE_HREF'));
    const items = ['', ...menuItems()];
    assert.equal(items.length, 3);
    // Первый пункт стоит в двух видах (форма на странице есть или нет).
    const request = BUTTON.slice(BUTTON.indexOf('const request'), BUTTON.indexOf('return (\n    <div ref={root}'));
    assert.match(request, /href="#request"\s+data-pd-rq=""/u);
    assert.match(request, /href="\/#request"/u);
    assert.equal(request.match(/Оставить заявку/gu)?.length, 2);
    assert.match(BUTTON, /setHasForm\(document\.querySelector\('#request form'\) !== null\)/u);
    assert.match(items[1]!, /href=\{PRACTICE_PHONE_HREF\}/u);
    assert.match(BUTTON, /Позвонить: \{PRACTICE_PHONE\.replace/u);
    assert.match(BUTTON, /Пн—Пт 10:00—19:00 по\{'\\u00a0'\}Москве/u);
    assert.match(items[2]!, /href=\{PRACTICE_TELEGRAM\}\s+target="_blank"\s+rel="noopener noreferrer"/u);
    assert.match(BUTTON, /Написать в\{'\\u00a0'\}Telegram/u);
  });

  it('контакты из practice-contacts; в ссылку Telegram ничего не передаётся', () => {
    const contacts = read('src', 'lib', 'practice-contacts.ts');
    assert.match(contacts, /export const PRACTICE_PHONE = '\+7 495 456 43 23';/u);
    assert.match(contacts, /export const PRACTICE_PHONE_HREF = `tel:\$\{PRACTICE_PHONE\.replace\(\/\\s\+\/gu, ''\)\}`;/u);
    assert.match(contacts, /export const PRACTICE_TELEGRAM = 'https:\/\/t\.me\/prodisser';/u);
    assert.doesNotMatch(BUTTON, /\?text=|\?start=|t\.me\/[^'"]*\?/u);
    assert.doesNotMatch(BUTTON, /document\.title|location\.pathname/u);
  });

  it('меню: role="menu", Esc с возвратом фокуса, щелчок мимо закрывает, стрелки', () => {
    assert.match(BUTTON, /role="menu" aria-label="Связаться"/u);
    assert.match(BUTTON, /aria-haspopup="menu"/u);
    assert.match(BUTTON, /aria-expanded=\{open\}/u);
    assert.match(BUTTON, /event\.key === 'Escape'\) \{\s*event\.preventDefault\(\);\s*close\(true\);/u);
    assert.match(BUTTON, /addEventListener\('pointerdown', onPointer, true\)/u);
    assert.match(BUTTON, /event\.key === 'ArrowDown'/u);
    // После окна заявки фокус возвращается на кнопку.
    assert.match(BUTTON, /attributeFilter: \['class'\]/u);
  });
});

describe('кнопка «Связаться»: вид и место', () => {
  it('от 481 px — «таблетка» 48 px --pd-ink, 15 px / 600; до 480 px — круг 52 px с доступным именем', () => {
    const toggle = rule('.pd-ct-toggle');
    assert.match(toggle, /height:48px/u);
    assert.match(toggle, /border-radius:999px/u);
    assert.match(toggle, /background:var\(--pd-ink,#14161C\)/u);
    assert.match(toggle, /color:var\(--pd-ink-inverse,#FFFFFF\)/u);
    assert.match(toggle, /font-size:15px;font-weight:600/u);
    assert.match(BUTTON, /@media \(max-width:480px\)\{\.pd-ct-toggle\{width:52px;height:52px;padding:0;border-radius:50%\}/u);
    assert.match(BUTTON, /aria-label="Связаться"/u);
    assert.match(BUTTON, /<svg width="18" height="18"/u);
    assert.match(rule('.pd-ct-item'), /min-height:44px/u);
  });

  it('слой 30, меню 31; подъём над уведомлением о cookies — общая переменная', () => {
    assert.match(rule('.pd-ct-dock'), /position:fixed;z-index:30;/u);
    assert.match(rule('.pd-ct-dock'), /var\(--fb-lift,0px\)/u);
    assert.match(rule('.pd-ct-menu'), /z-index:31;/u);
    assert.match(WIDGET, /function useConsentLift\(\): number/u);
    assert.match(WIDGET, /document\.querySelector\('\[data-pd-consent\]'\)/u);
  });

  it('без пульсации и счётчиков; уменьшенное движение; печать; движение по шкале', () => {
    assert.doesNotMatch(BUTTON, /infinite|pulse|badge|count/iu);
    assert.match(BUTTON, /@media \(prefers-reduced-motion:reduce\)\{[^}]*animation:none!important/u);
    assert.match(BUTTON, /@media print\{\.pd-ct-dock\{display:none!important\}\}/u);
    for (const ms of BUTTON.matchAll(/(\d+)ms/gu)) {
      const value = Number(ms[1]);
      assert.ok(value >= 180 && value <= 260, `длительность ${value} мс вне 180—260`);
    }
    assert.doesNotMatch(BUTTON, /cubic-bezier\((?!\.2,0,\.2,1\))/u);
  });

  it('скрыта при окне заявки, благодарности и, до 480 px, при фокусе в поле формы', () => {
    assert.match(BUTTON, /html\.pd-rq-lock \.pd-ct,body:has\(\.pd-lt\) \.pd-ct\{display:none!important\}/u);
    assert.match(BUTTON, /@media \(max-width:480px\)\{[^\n]*html:has\(main :is\(input:not\(\[type=checkbox\]\):not\(\[type=radio\]\),textarea,select\):focus\) \.pd-ct\{display:none!important\}/u);
  });
});

describe('кнопка «Связаться»: где стоит', () => {
  it('монтируется из FeedbackWidget, общий макет не меняется (Р-214)', () => {
    assert.match(WIDGET, /import ContactButton, \{ CONTACT_CSS \} from '\.\/ContactButton';/u);
    assert.doesNotMatch(LAYOUT, /ContactButton/u);
  });

  it('нет на «Экспертам», в прототипе кабинета и в кабинете; на прочих страницах сайта есть', async () => {
    const body = /export function showsContact\(pathname: string\): boolean \{([\s\S]*?)\n\}/u.exec(WIDGET);
    assert.ok(body, 'нет showsContact');
    assert.match(body[1]!, /areaOf\(pathname\) !== 'SITE'/u);
    assert.match(body[1]!, /\['\/experts', '\/cabinet-preview'\]/u);
    // Правило — отдельно от React: тот же разбор, что у кабинета.
    const { areaOf } = await import('../src/lib/feedback.ts');
    const shows = new Function('areaOf', `return function (pathname) {${body[1]!.replace(/: string/gu, '')}}`)(areaOf) as (p: string) => boolean;
    for (const p of ['/', '/main', '/students', '/business', '/contacts', '/tools', '/statya-vak', '/offer', '/privacy', '/consent', '/nope']) assert.equal(shows(p), true, p);
    for (const p of ['/experts', '/experts/', '/cabinet', '/cabinet/leads', '/cabinet-preview/index.html']) assert.equal(shows(p), false, p);
  });

  it('нижней панели действий нет (ответ на В-5 «Полоса и кнопка»)', () => {
    assert.doesNotMatch(BUTTON + WIDGET, /pd-ct-bar|нижняя панель/u);
  });
});
