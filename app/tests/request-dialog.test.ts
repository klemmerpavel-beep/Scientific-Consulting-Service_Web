/**
 * Заявка из шапки — окном поверх страницы (решение Р-484).
 *
 * Проверка по исходникам, как у благодарности (Р-406): окно смонтировано
 * на всех страницах, перехватывает только кнопку шапки, показывает нижнюю
 * форму своей страницы (поля и отправка прежние), размывает страницу,
 * закрывается крестиком, Esc и нажатием мимо, а после отправки уступает
 * место благодарности. Живая проверка в браузере — в описании решения.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.join(import.meta.dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');

const COMPONENT = read('app', 'src', 'components', 'RequestDialog.tsx');
const LAYOUT = read('app', 'src', 'app', 'layout.tsx');

describe('заявка из шапки — окном', () => {
  it('окно смонтировано в общем макете страниц', () => {
    assert.match(LAYOUT, /import RequestDialog from '\.\.\/components\/RequestDialog';/u);
    assert.match(LAYOUT, /<RequestDialog \/>/u);
  });

  it('перехватывается только ссылка «#request» в шапке, её копия в закреплённой полосе и ссылка с меткой data-pd-rq, форма — нижняя форма страницы', () => {
    assert.match(COMPONENT, /closest\?\.\('a\[href="#request"\]'\)/u);
    // Р-1034: ссылка в тексте раздела без метки окно не открывает.
    assert.match(COMPONENT, /if \(link\.closest\('header, \.pd-stick'\) === null && !link\.hasAttribute\('data-pd-rq'\)\) return;/u);
    assert.match(COMPONENT, /document\.querySelector<HTMLFormElement>\('#request form'\)/u);
    // Своей формы у окна нет: ни полей, ни отправки.
    assert.doesNotMatch(COMPONENT, /<form|<input|fetch\(/u);
  });

  it('у каждой из четырёх страниц в шапке есть кнопка «#request» и форма в разделе заявки', () => {
    for (const page of ['StartPage', 'MainPage', 'StudentsPage', 'BusinessPage']) {
      const design = read('design', `${page}.dc.html`);
      const header = design.slice(design.indexOf('<header'), design.indexOf('</header>'));
      assert.match(header, /href="#request"/u, `${page}: в шапке нет кнопки заявки`);
      const section = design.slice(design.indexOf('<section id="request"'));
      assert.match(section.slice(0, section.indexOf('</section>')), /<form /u, `${page}: в разделе заявки нет формы`);
    }
  });

  it('страница за окном размыта, движение по дизайн-системе, уменьшенное движение учтено', () => {
    assert.match(COMPONENT, /backdrop-filter:blur\(6px\)/u);
    for (const ms of COMPONENT.matchAll(/(\d+)ms/gu)) {
      const value = Number(ms[1]);
      assert.ok(value >= 180 && value <= 260, `длительность ${value} мс вне 180—260`);
    }
    assert.match(COMPONENT, /@media \(prefers-reduced-motion:reduce\)/u);
  });

  it('закрывается крестиком 44 px, Esc и нажатием мимо; фокус держится в окне', () => {
    assert.match(COMPONENT, /\.pd-rq-close\{[^}]*width:44px;height:44px/u);
    assert.match(COMPONENT, /event\.key === 'Escape'/u);
    assert.match(COMPONENT, /veil\.addEventListener\('click', \(event\) => \{[^}]*shut\(true\);/u);
    assert.match(COMPONENT, /event\.key !== 'Tab'/u);
    assert.match(COMPONENT, /aria-modal/u);
  });

  it('после отправки окно закрывается и уступает благодарности; форма возвращается на место', () => {
    assert.match(COMPONENT, /window\.addEventListener\(LEAD_SENT_EVENT, onSent, true\)/u);
    assert.match(COMPONENT, /window\.removeEventListener\(LEAD_SENT_EVENT, onSent, true\)/u);
    assert.match(COMPONENT, /if \(open === null \|\| detail\?\.form !== open\.form\) return;/u);
    assert.match(COMPONENT, /detail\.returnTo = open\.opener;\s*shut\(false\);/u);
    assert.match(COMPONENT, /mark\.replaceWith\(form\)/u);
    // Слой ниже благодарности (45) и уведомления о cookies (50).
    const layers = [...COMPONENT.matchAll(/z-index:(\d+)/gu)].map((m) => Number(m[1]));
    assert.ok(layers.length > 0 && layers.every((z) => z < 45), `слои окна: ${layers.join(', ')}`);
  });
});

/**
 * Закреплённая шапка длинных страниц (решение Р-609). Живая проверка в
 * браузере — в описании решения.
 */
describe('закреплённая шапка длинных страниц', () => {
  const BAR = read('app', 'src', 'components', 'StickyBar.tsx');
  const LONG = ['MainPage', 'StudentsPage', 'BusinessPage', 'ExpertsPage'];

  it('полоса смонтирована окном заявки, общий макет и отпечаток кабинета не тронуты', () => {
    assert.match(COMPONENT, /import StickyBar from '\.\/StickyBar';/u);
    assert.match(COMPONENT, /<StickyBar \/>/u);
    assert.doesNotMatch(LAYOUT, /StickyBar/u);
  });

  it('метку несут шапки длинных страниц и одна главная кнопка в каждой; на главной полосы нет', () => {
    for (const page of LONG) {
      const design = read('design', `${page}.dc.html`);
      const header = design.slice(design.indexOf('<header'), design.indexOf('</header>'));
      assert.match(header, /^<header data-pd-stick /u, `${page}: шапка без метки`);
      assert.equal(header.match(/data-pd-stick-cta/gu)?.length, 1, `${page}: главная кнопка шапки не отмечена`);
    }
    // Посадочная (Р-948): полоса только до 768 px — метка narrow, одна кнопка,
    // от 769 px полоса скрыта правилом макета, якоря — с прежним отступом.
    const start = read('design', 'StartPage.dc.html');
    const startHeader = start.slice(start.indexOf('<header'), start.indexOf('</header>'));
    assert.match(startHeader, /^<header data-pd-stick="narrow" /u, 'посадочная: метка полосы не narrow');
    assert.equal(startHeader.match(/data-pd-stick-cta/gu)?.length, 1, 'посадочная: главная кнопка шапки не отмечена');
    assert.ok(start.includes('@media (min-width:769px){.pd-stick{display:none!important}html.pd-has-stick main [id]{scroll-margin-top:24px!important}}'), 'посадочная: от 769 px полоса не скрыта');
  });

  it('слой между разделами и кнопками «Связаться» и замечаний (30/31, Р-1036), движение по шкале, скрытая полоса вне фокуса', () => {
    const layers = [...BAR.matchAll(/z-index:(\d+)/gu)].map((m) => Number(m[1]));
    assert.deepEqual(layers, [20]);
    // Кнопка «Связаться» (Р-1036) — над полосой и под окном заявки (43/44).
    const contact = read('app', 'src', 'components', 'ContactButton.tsx');
    const contactLayers = [...contact.matchAll(/z-index:(\d+)/gu)].map((m) => Number(m[1]));
    assert.deepEqual(contactLayers, [30, 31]);
    assert.ok(contactLayers.every((z) => z > layers[0]! && z < 43));
    assert.match(contact, /html\.pd-rq-lock \.pd-ct,body:has\(\.pd-lt\) \.pd-ct\{display:none!important\}/u);
    for (const ms of BAR.matchAll(/(\d+)ms/gu)) {
      const value = Number(ms[1]);
      assert.ok(value >= 180 && value <= 260, `длительность ${value} мс вне 180—260`);
    }
    assert.match(BAR, /\.pd-stick\{[^}]*visibility:hidden/u);
    assert.match(BAR, /\.pd-has-stick \[id\]\{scroll-margin-top:80px!important\}/u);
    assert.match(BAR, /copy\.removeAttribute\('id'\)/u);
  });
});

/**
 * Раздел заявки страницы: от `id="request"` до конца раздела. В макете и в
 * перенесённом компоненте разметка одна, различается только запись атрибутов.
 */
function requestSection(source: string): string {
  const start = source.indexOf('id="request"');
  assert.ok(start >= 0, 'нет раздела заявки');
  return source.slice(start, source.indexOf('</section>', start));
}

describe('окно заявки: ошибка отправки видна в окне', () => {
  // Окно переносит в body только сам элемент form (Р-484): всё, что стоит
  // после </form>, остаётся под размытием. Ошибка отправки (429, 503, обрыв
  // сети, ошибки полей) обязана быть внутри формы — иначе в окне её нет.
  const pages = [
    { design: 'StartPage', code: 'StartPage' },
    { design: 'MainPage', code: 'PostgradPage' },
    { design: 'StudentsPage', code: 'StudentsPage' },
    { design: 'BusinessPage', code: 'BusinessPage' },
  ];
  for (const page of pages) {
    it(`${page.code}: role="alert" формы заявки — внутри <form>`, () => {
      for (const source of [
        read('design', `${page.design}.dc.html`),
        read('app', 'src', 'components', 'pages', `${page.code}.tsx`),
      ]) {
        const section = requestSection(source);
        const open = section.indexOf('<form');
        const close = section.indexOf('</form>');
        assert.ok(open >= 0 && close > open, `${page.code}: нет формы в разделе заявки`);
        const alerts = [...section.matchAll(/role="alert"/gu)].map((m) => m.index!);
        assert.ok(alerts.length > 0, `${page.code}: у формы заявки нет блока ошибки`);
        for (const at of alerts) {
          assert.ok(at > open && at < close, `${page.code}: блок ошибки стоит вне формы`);
        }
      }
    });
  }
});

describe('окно заявки: двойной клик и клавиатура (Р-509)', () => {
  it('повторный клик серии (двойной клик по кнопке шапки) окно не закрывает', () => {
    // Второй клик двойного попадает уже в подложку: прежде окно тут же
    // закрывалось. У него event.detail = 2, у одиночного — 1.
    const handler = /veil\.addEventListener\('click', \(event\) => \{([^}]*)\}/u.exec(COMPONENT);
    assert.ok(handler, 'у подложки нет обработчика с событием');
    assert.match(handler[1]!, /if \(event\.detail > 1\) return;\s*shut\(true\);/u);
  });

  it('Tab при фокусе на body не перехватывается: браузер идёт от места удалённой вкладки', () => {
    // Вкладка «почта/телефон» при переключении заменяется новой кнопкой,
    // фокус падает на body. Прежде Tab уводил на крестик в начало окна.
    const onKey = COMPONENT.slice(COMPONENT.indexOf('const onKey'), COMPONENT.indexOf('const show'));
    const guard = onKey.indexOf('if (active === null || active === document.body) {');
    assert.ok(guard > 0, 'нет отдельной ветки Tab при фокусе на body');
    assert.ok(guard < onKey.indexOf('event.preventDefault();\n        last.focus()'), 'ветка стоит после перехвата');
    // В ветке body клавиша не гасится: браузер делает шаг сам.
    const branch = onKey.slice(guard, onKey.indexOf('\n      }\n', guard));
    assert.doesNotMatch(branch, /preventDefault/u);
  });
});

describe('окно заявки: Tab после отказа сервера не уходит из окна (Р-512)', () => {
  // Кнопка отправки на время запроса выключена, браузер снимает с неё
  // фокус на body. После 429/503 или обрыва сети Tab шёл от места кнопки —
  // последнего элемента формы, а форма последняя на странице: фокус уходил
  // в интерфейс браузера, затем на ссылки шапки под пеленой.
  const onKey = COMPONENT.slice(COMPONENT.indexOf('const onKey'), COMPONENT.indexOf('const show'));
  const show = COMPONENT.slice(COMPONENT.indexOf('const show'), COMPONENT.indexOf('const onClick'));
  const shut = COMPONENT.slice(COMPONENT.indexOf('const shut'), COMPONENT.indexOf('const onKey'));

  it('после шага от body фокус вне окна возвращается на край окна по направлению', () => {
    const branch = onKey.slice(onKey.indexOf('if (active === null || active === document.body) {'));
    assert.match(branch, /window\.setTimeout\(\(\) => \{/u);
    // Проверка — для того же окна, что было открыто при нажатии.
    assert.match(branch, /if \(open !== current\) return;/u);
    // Фокус внутри формы (соседняя вкладка, Р-509) не трогается.
    assert.match(branch, /now !== document\.body && current\.form\.contains\(now\)\) return;/u);
    assert.match(branch, /\(back \? items\[items\.length - 1\] : items\[0\]\)\?\.focus\(\);/u);
    assert.match(branch, /const back = event\.shiftKey;/u);
  });

  it('стражи стоят вплотную до и после формы и переводят фокус на другой край окна', () => {
    assert.match(show, /document\.body\.append\(veil, guards\[0\], form, guards\[1\]\);/u);
    assert.match(show, /el\.tabIndex = 0;/u);
    assert.match(show, /\(edge === 'end' \? items\[0\] : items\[items\.length - 1\]\)\?\.focus\(\);/u);
    assert.match(show, /const guards = \[guard\('start'\), guard\('end'\)\] as const;/u);
    // Стражи невидимы и снимаются вместе с окном.
    assert.match(COMPONENT, /\.pd-rq-guard\{position:fixed;[^}]*width:1px;height:0;[^}]*overflow:hidden/u);
    assert.match(shut, /for \(const guard of guards\) guard\.remove\(\);/u);
  });

  it('стражи вне формы: в перечень элементов окна для Tab не попадают', () => {
    // Перечень берётся только из формы: стражи не становятся ни первым,
    // ни последним элементом, обычный Tab до них не доходит.
    assert.match(COMPONENT, /function focusables\(form: HTMLFormElement\)[^]*?form\.querySelectorAll<HTMLElement>\(FOCUSABLE\)/u);
    assert.doesNotMatch(show, /form\.(append|prepend)\(guard/u);
  });
});

describe('окно заявки: фокус после благодарности (Р-510)', () => {
  const THANKS = read('app', 'src', 'components', 'LeadThanks.tsx');

  it('окно передаёт благодарности кнопку шапки, которая его открыла', () => {
    // Слушатель с перехватом: срабатывает раньше благодарности.
    const onSent = COMPONENT.slice(COMPONENT.indexOf('const onSent'), COMPONENT.indexOf("document.addEventListener('click', onClick, true)"));
    assert.match(onSent, /detail\.returnTo = open\.opener;/u);
    assert.ok(onSent.indexOf('detail.returnTo = open.opener') < onSent.indexOf('shut(false)'), 'кнопка передаётся после закрытия окна');
  });

  it('благодарность возвращает фокус туда, откуда пришла заявка, иначе — на кнопку отправки формы', () => {
    // Прежде фокус всегда уходил на кнопку нижней формы внизу страницы,
    // даже если заявку отправили из окна, открытого кнопкой шапки.
    assert.match(THANKS, /returnTo instanceof HTMLElement && returnTo\.isConnected \? returnTo : null/u);
    assert.match(THANKS, /\(back \?\? button \?\? form\)\?\.focus\(\{ preventScroll: true \}\)/u);
  });
});

describe('окно заявки: оформление (Р-511)', () => {
  /** Тело CSS-правила по селектору — из строки стилей компонента. */
  const rule = (selector: string): string => {
    const at = COMPONENT.indexOf(`${selector}{`);
    assert.ok(at >= 0, `нет правила ${selector}`);
    return COMPONENT.slice(at + selector.length + 1, COMPONENT.indexOf('}', at));
  };

  it('появление формы анимируется: ключевые кадры не перебиты !important', () => {
    // Объявление с !important сильнее анимации: прежде transform и opacity
    // формы стояли важными, и форма появлялась рывком.
    const frames = /@keyframes pd-rq-rise\{(.*?)\}\}/u.exec(COMPONENT);
    assert.ok(frames, 'нет ключевых кадров pd-rq-rise');
    const animated = new Set([...frames[1]!.matchAll(/([a-z-]+):/gu)].map((m) => m[1]!));
    assert.ok(animated.has('opacity') && animated.has('translate'), `анимируются: ${[...animated].join(', ')}`);
    const form = rule('form.pd-rq-open');
    assert.match(form, /animation:pd-rq-rise/u);
    for (const prop of animated) {
      assert.doesNotMatch(form, new RegExp(`(^|;)${prop}:[^;]*!important`, 'u'), `${prop} формы стоит важным`);
    }
  });

  it('крестик прилипает к верху окна при прокрутке длинной формы', () => {
    const close = rule('.pd-rq-close');
    assert.match(close, /position:sticky;top:-12px/u);
    assert.doesNotMatch(close, /position:absolute/u);
    // Крестик в потоке не сдвигает заголовок: зазор формы снимается.
    assert.match(COMPONENT, /title\.style\.marginTop = `-\$\{gap\}px`;/u);
  });

  it('блокировка прокрутки оставляет место полосы прокрутки: страница не сдвигается', () => {
    assert.match(rule('html.pd-rq-lock.pd-rq-gutter'), /^scrollbar-gutter:stable$/u);
    // Только при полосе, которая занимает место; снимается вместе с блокировкой.
    assert.match(COMPONENT, /classList\.toggle\('pd-rq-gutter', window\.innerWidth > root\.clientWidth\)/u);
    assert.match(COMPONENT, /classList\.remove\('pd-rq-lock', 'pd-rq-gutter'\)/u);
  });
});

/**
 * Окно заявки: метка входа, заголовок из метки раздела, закреплённая кнопка
 * отправки (Р-1034, уточняет Р-484 и Р-511). Живой замер — в записи решения:
 * iPhone 13 (390 × 664), «Аспирантам» — низ кнопки был на 726 px при окне
 * в 640 px, стал на 604 px.
 */
describe('окно заявки: метка входа, заголовок, закреплённая кнопка (Р-1034)', () => {
  const show = COMPONENT.slice(COMPONENT.indexOf('const show'), COMPONENT.indexOf('const onClick'));
  const shut = COMPONENT.slice(COMPONENT.indexOf('const shut'), COMPONENT.indexOf('const onKey'));
  const onClick = COMPONENT.slice(COMPONENT.indexOf('const onClick'), COMPONENT.indexOf('const onSent'));
  const rule = (selector: string): string => {
    const at = COMPONENT.indexOf(`${selector}{`);
    assert.ok(at >= 0, `нет правила ${selector}`);
    return COMPONENT.slice(at + selector.length + 1, COMPONENT.indexOf('}', at));
  };

  it('вход: шапка, полоса или метка data-pd-rq; иначе ссылка остаётся якорем', () => {
    const guard = /if \(link\.closest\('header, \.pd-stick'\) === null && !link\.hasAttribute\('data-pd-rq'\)\) return;/u;
    assert.match(onClick, guard);
    // Метка не открывает окно сама по себе вне ссылки «#request».
    assert.ok(onClick.indexOf("closest?.('a[href=\"#request\"]')") < onClick.search(guard), 'метка проверяется до отбора ссылки «#request»');
    assert.ok(onClick.search(guard) < onClick.indexOf('event.preventDefault()'), 'якорь гасится раньше проверки метки');
  });

  it('заголовок: метка data-pd-rq-title раздела, иначе h2 раздела, иначе «Оставить заявку»', () => {
    assert.match(
      show,
      /const heading =\s*section\?\.dataset\.pdRqTitle\?\.trim\(\) \|\|\s*section\?\.querySelector\('h2'\)\?\.textContent\?\.trim\(\) \|\|\s*'Оставить заявку';/u,
    );
  });

  it('кнопка отправки: прямой потомок формы с [type="submit"] получает pd-rq-foot и прилипает к низу окна', () => {
    assert.match(COMPONENT, /function pinFoot\(form: HTMLFormElement\)[^]*?querySelector<HTMLElement>\('\[type="submit"\]'\)[^]*?while \(el\.parentElement !== form\)/u);
    assert.match(COMPONENT, /el\.classList\.add\('pd-rq-foot'\);/u);
    const foot = rule('.pd-rq-foot');
    assert.match(foot, /position:sticky!important;bottom:-22px!important/u);
    assert.match(foot, /background:var\(--pd-ink-inverse,#FFFFFF\)!important/u);
    assert.match(foot, /border-top:1px solid var\(--pd-border,#E3E7EC\)!important/u);
    // Ниже крестика (2), выше полей формы.
    assert.match(foot, /z-index:1!important/u);
    assert.match(show, /const foot = pinFoot\(form\);/u);
  });

  it('класс и обёртка кнопки снимаются при закрытии; форма возвращается к виду страницы', () => {
    assert.match(COMPONENT, /function unpinFoot\(foot: Foot \| null\)[^]*?classList\.remove\('pd-rq-foot'\)[^]*?foot\.el\.replaceWith\(foot\.el\.firstElementChild\)/u);
    assert.match(shut, /unpinFoot\(foot\);\s*mark\.replaceWith\(form\);/u);
    assert.match(shut, /classList\.remove\('pd-rq-open', 'pd-rq-row'\)/u);
    assert.match(shut, /removeProperty\('scroll-padding-bottom'\)/u);
    assert.match(shut, /watch\.disconnect\(\);/u);
  });

  it('ошибка отправки под кнопкой: окно прокручивается к ней; поле под кнопку не встаёт', () => {
    assert.match(show, /new MutationObserver\(/u);
    assert.match(show, /alert\.scrollIntoView\(\{ block: 'nearest' \}\)/u);
    assert.match(show, /watch\.observe\(form, \{ childList: true, subtree: true, characterData: true \}\)/u);
    assert.match(show, /setProperty\('scroll-padding-bottom'/u);
  });

  it('до 480 px: заголовок 18 px / 1.3, поля окна 20 16 16 px, низ окна по тем же полям', () => {
    const narrow = /@media \(max-width:480px\)\{(.*)\}\n/u.exec(COMPONENT);
    assert.ok(narrow, 'нет правила до 480 px');
    assert.match(narrow[1]!, /form\.pd-rq-open\{padding:20px 16px 16px!important\}/u);
    assert.match(narrow[1]!, /\.pd-rq-title\{font-size:18px;line-height:1\.3\}/u);
    assert.match(narrow[1]!, /\.pd-rq-foot\{bottom:-16px!important;margin:0 -16px!important;padding:12px 16px 16px!important\}/u);
  });

  it('формы окна трёх разводящих и главной: кнопка отправки одна, у «Аспирантам» — в обёртке', () => {
    for (const page of ['StartPage', 'MainPage', 'StudentsPage', 'BusinessPage']) {
      const section = requestSection(read('design', `${page}.dc.html`));
      const form = section.slice(section.indexOf('<form'), section.indexOf('</form>'));
      assert.equal(form.match(/type="submit"/gu)?.length, 1, `${page}: кнопок отправки не одна`);
    }
  });
});
