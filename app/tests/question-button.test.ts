/**
 * Кнопка вопросов справа внизу страниц сайта (Р-1051) вместо кнопки
 * «Связаться» (Р-1036) и кнопки замечаний (Р-403, снята Р-1050). Указание
 * владельца 12.12.2026 и ответы на квиз: окно «Чем можем помочь?» с
 * портретом менеджера и тремя действиями без формы; окно появляется только
 * при обращении к кнопке, в остальное время скрыто. Замечания владельца
 * 15.12.2026 (Р-1056): подпись «Связаться», тёмно-синяя кнопка, синяя при
 * наведении; Telegram — прямая ссылка на @PavelKlemmer; «Оставить заявку»
 * открывает окном полную форму на любой странице. Проверка по исходникам;
 * живая проверка в браузере — в записи решения.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const APP = path.join(import.meta.dirname, '..');
const read = (...parts: string[]) => readFileSync(path.join(APP, ...parts), 'utf8');

const BUTTON = read('src', 'components', 'QuestionButton.tsx');
const FACE = read('src', 'components', 'question-face.ts');
const LAYOUT = read('src', 'app', 'layout.tsx');

/** Исходник без комментариев: запреты касаются кода, а не пояснений. */
const code = (text: string) =>
  text.replace(/\{\/\*[\s\S]*?\*\/\}/gu, '').replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');
const CODE = code(BUTTON);

/** Тело CSS-правила по точному селектору. */
function rule(selector: string): string {
  const at = BUTTON.indexOf(`${selector}{`);
  assert.ok(at >= 0, `нет правила ${selector}`);
  return BUTTON.slice(at + selector.length + 1, BUTTON.indexOf('}', at));
}

/** Длительности переходов и анимаций в таблице стилей кнопки. */
function durations(): number[] {
  const at = BUTTON.indexOf('export const QUESTION_CSS');
  return [...BUTTON.slice(at, BUTTON.indexOf('`;', at)).matchAll(/(\d+)ms/gu)].map((m) => Number(m[1]));
}

/** Разметка окна: от открытия до конца компонента. */
const POP = CODE.slice(CODE.indexOf('{open ? ('), CODE.lastIndexOf(') : null}'));

describe('кнопка вопросов: окно «Чем можем помочь?»', () => {
  it('портрет с подписью роли, вопрос, пояснение; без имени и метки «онлайн» (Р-53)', () => {
    assert.match(POP, /<img className="pd-qa-face" src=\{MANAGER_FACE\} alt="" width=\{56\} height=\{56\} \/>/u);
    assert.match(POP, /<p className="pd-qa-role">Менеджер ProDisser<\/p>/u);
    assert.match(POP, /<p id=\{titleId\} className="pd-qa-title">\s*Чем можем помочь\?\s*<\/p>/u);
    assert.match(POP, /role="group" aria-labelledby=\{titleId\}/u);
    assert.doesNotMatch(CODE, /онлайн|online|в сети|печатает/iu);
    // Восклицаний в текстах окна нет (тексты сайта, §8 навыка).
    assert.doesNotMatch(POP.replace(/!==|!open|!pinned|!was/gu, ''), /!/u);
    // Портрет встроен строкой WEBP и не ссылается на файл.
    assert.match(FACE, /export const MANAGER_FACE = 'data:image\/webp;base64,[A-Za-z0-9+/=]+';/u);
    assert.ok(FACE.length < 8000, 'портрет не тяжелее нескольких килобайт');
    // Портрет — девушка (пожелание владельца 12.12.2026) и своё лицо: не
    // кадр из снимков «Кто сопровождает», где лица закреплены за ролями.
    assert.match(FACE, /девушка/u);
    assert.doesNotMatch(FACE, /crew\/(manager|method|expert|editor)\.webp/u);
  });

  it('три действия по порядку: Telegram, звонок, заявка; полей и отправки нет', () => {
    const telegram = POP.indexOf('href={DIRECT_TELEGRAM}');
    const phone = POP.indexOf('href={PRACTICE_PHONE_HREF}');
    const request = POP.indexOf('{request}');
    assert.ok(telegram > 0 && telegram < phone && phone < request, 'порядок действий');
    assert.match(POP, /href=\{DIRECT_TELEGRAM\} target="_blank" rel="noopener noreferrer"/u);
    assert.match(POP, /Написать в\{'\\u00a0'\}Telegram/u);
    assert.doesNotMatch(CODE, /PRACTICE_TELEGRAM/u, 'в окне — личный аккаунт, не общий (Р-1056)');
    assert.match(POP, /Позвонить: \{PRACTICE_PHONE\.replace/u);
    assert.match(POP, /Пн—Пт 10:00—19:00 по\{'\\u00a0'\}Москве/u);
    const from = CODE.indexOf('const request');
    const block = CODE.slice(from, CODE.indexOf('return (', from));
    assert.match(block, /href="#request"\s+data-pd-rq=""/u);
    assert.match(block, /href="\/#request"/u);
    assert.equal(block.match(/Оставить заявку/gu)?.length, 2);
    assert.match(CODE, /setHasForm\(document\.querySelector\('#request form'\) !== null\)/u);
    assert.doesNotMatch(CODE, /<input|<textarea|<form|fetch\(/u);
  });

  it('контакты из practice-contacts; в ссылку Telegram ничего не передаётся', () => {
    const contacts = read('src', 'lib', 'practice-contacts.ts');
    assert.match(contacts, /export const PRACTICE_PHONE = '\+7 495 456 43 23';/u);
    assert.match(contacts, /export const PRACTICE_TELEGRAM = 'https:\/\/t\.me\/prodisser';/u);
    assert.match(contacts, /export const DIRECT_TELEGRAM = 'https:\/\/t\.me\/PavelKlemmer';/u);
    assert.doesNotMatch(BUTTON, /\?text=|\?start=|t\.me\/[^'"]*\?/u);
    assert.doesNotMatch(CODE, /document\.title|location\.pathname/u);
  });
});

describe('кнопка вопросов: окно скрыто, пока к кнопке не обратились', () => {
  it('окно в разметке только открытым; само не открывается ни по времени, ни по прокрутке', () => {
    assert.match(CODE, /\{open \? \(\s*<div id=\{popId\} className="pd-qa-pop"/u);
    assert.match(CODE, /const \[open, setOpen\] = useState\(false\);/u);
    assert.doesNotMatch(CODE, /addEventListener\('scroll'|IntersectionObserver|sessionStorage|localStorage/u);
    // Таймеры — только задержки наведения.
    const timers = [...CODE.matchAll(/setTimeout\([^;]*?, ([A-Z_]+)\)/gu)].map((m) => m[1]);
    assert.deepEqual([...new Set(timers)].sort(), ['HOVER_CLOSE_MS', 'HOVER_OPEN_MS']);
    assert.match(CODE, /export const HOVER_OPEN_MS = 120;/u);
    assert.match(CODE, /export const HOVER_CLOSE_MS = 280;/u);
  });

  it('наведение — только мышью: открытие с задержкой, уход — закрытие, если окно не закреплено', () => {
    const enter = CODE.slice(CODE.indexOf('const onEnter'), CODE.indexOf('const onLeave'));
    assert.match(enter, /if \(event\.pointerType !== 'mouse'\) return;/u);
    assert.match(enter, /if \(!open\) openTimer\.current = window\.setTimeout\(show, HOVER_OPEN_MS\);/u);
    const leave = CODE.slice(CODE.indexOf('const onLeave'), CODE.indexOf('const onToggle'));
    assert.match(leave, /if \(event\.pointerType !== 'mouse'\) return;/u);
    assert.match(leave, /if \(pinned\.current\) return;/u);
    assert.match(leave, /window\.setTimeout\(\(\) => hide\(false\), HOVER_CLOSE_MS\)/u);
    assert.match(CODE, /onPointerEnter=\{onEnter\}\s+onPointerLeave=\{onLeave\}/u);
    // Мостик между кнопкой и окном: указатель доходит до ссылок, не покидая обёртки.
    assert.match(rule('.pd-qa-pop'), /bottom:100%;[^}]*padding-bottom:10px/u);
  });

  it('касание и клавиатура: нажатие открывает и закрепляет, повторное закрывает; Esc и щелчок мимо закрывают', () => {
    const toggle = CODE.slice(CODE.indexOf('const onToggle'), CODE.indexOf('const onBlur'));
    assert.match(toggle, /if \(!open\) \{\s*pinned\.current = true;\s*show\(\);\s*\} else if \(!pinned\.current\) \{\s*pinned\.current = true;\s*\} else \{\s*hide\(false\);/u);
    assert.match(CODE, /if \(event\.key !== 'Escape'\) return;/u);
    assert.match(CODE, /addEventListener\('pointerdown', onPointer, true\)/u);
    assert.match(CODE, /aria-expanded=\{open\}/u);
    assert.match(CODE, /aria-controls=\{open \? popId : undefined\}/u);
    assert.match(CODE, /aria-label="Связаться"/u);
    assert.match(CODE, /<span className="pd-qa-label" aria-hidden="true">\s*Связаться\s*<\/span>/u);
    assert.doesNotMatch(CODE, /Задать вопрос/u);
    // Фокус ушёл Tab за пределы — окно закрывается; после окна заявки фокус возвращается на кнопку.
    assert.match(CODE, /onBlur=\{onBlur\}/u);
    assert.match(CODE, /attributeFilter: \['class'\]/u);
  });

  it('открытие окна сообщается Метрике событием, а не вызовом счётчика (Р-1052)', () => {
    assert.match(CODE, /export const QUESTION_OPEN_EVENT = 'pd-question-open';/u);
    assert.match(CODE, /if \(!was\) window\.dispatchEvent\(new CustomEvent\(QUESTION_OPEN_EVENT\)\);/u);
    assert.doesNotMatch(CODE, /\bym\(/u);
  });
});

describe('кнопка вопросов: вид и место', () => {
  it('от 481 px — «таблетка» 48 px, тёмно-синяя, при наведении синяя (Р-1056); до 480 px — круг 52 px', () => {
    const toggle = rule('.pd-qa-toggle');
    assert.match(toggle, /height:48px/u);
    assert.match(toggle, /border-radius:999px/u);
    assert.match(toggle, /background:var\(--pd-accent-deep,#0D2B52\)/u);
    assert.match(rule('.pd-qa-toggle:hover,.pd-qa-toggle[aria-expanded=true]'), /^background:var\(--pd-accent-soft,#2A63B4\)$/u);
    assert.match(rule('.pd-qa-toggle:active'), /background:var\(--pd-accent,#14417A\)/u);
    assert.match(toggle, /font-size:15px;font-weight:600/u);
    assert.match(BUTTON, /@media \(max-width:480px\)\{\.pd-qa-toggle\{width:52px;height:52px;padding:0;border-radius:50%\}/u);
    assert.match(BUTTON, /<svg width="18" height="18"/u);
    assert.match(rule('.pd-qa-item'), /min-height:44px/u);
    assert.match(rule('.pd-qa-main'), /min-height:44px/u);
    assert.match(rule('.pd-qa-panel'), /width:320px;max-width:calc\(100vw - 32px\)/u);
    assert.match(rule('.pd-qa-panel'), /border-radius:14px/u);
    assert.match(rule('.pd-qa-face'), /width:56px;height:56px;border-radius:50%/u);
    // Подпись роли — метка системы: 12 px, разрядка .06em, верхний регистр (Р-482).
    assert.match(rule('.pd-qa-role'), /font-size:12px;[^}]*letter-spacing:\.06em;text-transform:uppercase/u);
    for (const size of BUTTON.matchAll(/font-size:(\d+)px/gu)) assert.ok(Number(size[1]) >= 12);
  });

  it('значок — облачко с двумя строками без знака вопроса; «Написать в Telegram» при наведении — белая надпись (Р-1064)', () => {
    assert.doesNotMatch(BUTTON, /M10\.2 9\.6a2 2 0 1 1 2\.8 1\.8/u);
    assert.match(BUTTON, /<path d="M8 9\.25h8" \/>/u);
    // Общее a:hover страниц (цвет --pd-accent-press) не должно перекрашивать
    // надпись тёмной кнопки: правило с большей специфичностью держит белый.
    assert.match(rule('.pd-qa .pd-qa-main:is(:hover,:focus-visible,:active)'), /color:var\(--pd-ink-inverse,#FFFFFF\)/u);
    assert.match(rule('.pd-qa .pd-qa-item:is(:hover,:focus-visible,:active)'), /color:var\(--pd-ink,#14161C\)/u);
  });

  it('слой 30, окно 31; подъём над уведомлением о cookies', () => {
    assert.match(rule('.pd-qa'), /position:fixed;z-index:30;/u);
    assert.match(rule('.pd-qa'), /var\(--qa-lift,0px\)/u);
    assert.match(rule('.pd-qa-pop'), /z-index:31;/u);
    assert.match(CODE, /function useConsentLift\(\): number/u);
    assert.match(CODE, /document\.querySelector\('\[data-pd-consent\]'\)/u);
  });

  it('без пульсации и счётчиков; уменьшенное движение; печать; движение по шкале', () => {
    assert.doesNotMatch(BUTTON, /infinite|pulse|badge/iu);
    assert.match(BUTTON, /@media \(prefers-reduced-motion:reduce\)\{[^}]*animation:none!important/u);
    assert.match(BUTTON, /@media print\{\.pd-qa\{display:none!important\}\}/u);
    const all = durations();
    assert.ok(all.length > 0);
    for (const ms of all) assert.ok(ms >= 180 && ms <= 260, `длительность ${ms} мс вне 180—260`);
    assert.doesNotMatch(BUTTON, /cubic-bezier\((?!\.2,0,\.2,1\))/u);
  });

  it('скрыта при окне заявки, благодарности и, до 480 px, при фокусе в поле формы', () => {
    assert.match(BUTTON, /html\.pd-rq-lock \.pd-qa,body:has\(\.pd-lt\) \.pd-qa\{display:none!important\}/u);
    assert.match(BUTTON, /@media \(max-width:480px\)\{[^\n]*html:has\(main :is\(input:not\(\[type=checkbox\]\):not\(\[type=radio\]\),textarea,select\):focus\) \.pd-qa\{display:none!important\}/u);
  });
});

describe('кнопка вопросов: где стоит', () => {
  it('в общей разметке вместо «Связаться» и замечаний; прежних компонентов нет', () => {
    assert.match(LAYOUT, /import QuestionButton from '\.\.\/components\/QuestionButton';/u);
    assert.match(LAYOUT, /<QuestionButton \/>/u);
    assert.doesNotMatch(LAYOUT, /FeedbackWidget|ContactButton/u);
    assert.equal(existsSync(path.join(APP, 'src', 'components', 'ContactButton.tsx')), false);
    assert.equal(existsSync(path.join(APP, 'src', 'components', 'FeedbackWidget.tsx')), false);
  });

  it('нет на «Экспертам», в прототипе кабинета и в кабинете; на прочих страницах сайта есть', () => {
    const body = /export function showsQuestions\(pathname: string\): boolean \{([\s\S]*?)\n\}/u.exec(BUTTON);
    assert.ok(body, 'нет showsQuestions');
    assert.match(body[1]!, /areaOf\(pathname\) !== 'SITE'/u);
    assert.match(body[1]!, /\['\/experts', '\/cabinet-preview'\]/u);
  });

  it('правило показа: страницы сайта — да, «Экспертам», прототип и кабинет — нет', async () => {
    const { areaOf } = await import('../src/lib/feedback.ts');
    const body = /export function showsQuestions\(pathname: string\): boolean \{([\s\S]*?)\n\}/u.exec(BUTTON)!;
    const shows = new Function('areaOf', `return function (pathname) {${body[1]!.replace(/: string/gu, '')}}`)(areaOf) as (p: string) => boolean;
    for (const p of ['/', '/main', '/students', '/business', '/contacts', '/tools', '/statya-vak', '/offer', '/privacy', '/consent', '/nope']) assert.equal(shows(p), true, p);
    for (const p of ['/experts', '/experts/', '/cabinet', '/cabinet/leads', '/cabinet-preview/index.html']) assert.equal(shows(p), false, p);
  });

  it('нижней панели действий нет (ответ на В-5 «Полоса и кнопка»)', () => {
    assert.doesNotMatch(BUTTON, /pd-qa-bar|нижняя панель/u);
  });
});

describe('«Оставить заявку» — полная форма окном на любой странице (Р-1056)', () => {
  const DIALOG = read('src', 'components', 'RequestDialog.tsx');

  it('без формы на странице: переход на главную и просьба окну открыть её форму', () => {
    const from = CODE.indexOf('const request');
    const block = CODE.slice(from, CODE.indexOf('return (', from));
    assert.match(block, /event\.preventDefault\(\);\s*handedOff\.current = true;\s*done\(\);\s*router\.push\('\/#request'\);\s*openFormWhenReady\(toggle\.current\);/u);
    assert.match(block, /if \(event\.metaKey \|\| event\.ctrlKey \|\| event\.shiftKey \|\| event\.altKey\) return;/u, 'новая вкладка — обычной ссылкой');
    assert.match(CODE, /export const FORM_WAIT_MS = 8000;/u);
    assert.match(CODE, /window\.dispatchEvent\(new CustomEvent\(REQUEST_OPEN_EVENT, \{ detail: \{ opener \} \}\)\)/u);
  });

  it('окно заявки открывает форму страницы по событию, один раз', () => {
    assert.match(DIALOG, /export const REQUEST_OPEN_EVENT = 'pd-rq-open-form';/u);
    assert.match(DIALOG, /window\.addEventListener\(REQUEST_OPEN_EVENT, onAsk\);/u);
    assert.match(DIALOG, /window\.removeEventListener\(REQUEST_OPEN_EVENT, onAsk\);/u);
    const ask = DIALOG.slice(DIALOG.indexOf('const onAsk'), DIALOG.indexOf("document.addEventListener('click', onClick, true);"));
    assert.match(ask, /if \(open !== null\) return;/u);
    assert.match(ask, /document\.querySelector<HTMLFormElement>\('#request form'\)/u);
  });
});
