/**
 * Оформление кабинета. Значения взяты из дизайн-системы сайта без изменений:
 * тот же блок токенов, что стоит в каждом макете `design/*.dc.html`, те же
 * гарнитуры, радиусы и тени. Кабинет открывается по кнопке с посадочной
 * страницы, и расхождение обликов было бы заметно на первом же переходе.
 *
 * Роли токенов и правила расширения — `docs/DESIGN-SYSTEM.md`. Новый цвет,
 * радиус, кегль или длительность сначала вносится туда с обоснованием и
 * только потом появляется здесь.
 */

import type { CSSProperties } from 'react';

/**
 * Блок токенов: двадцать семь токенов макетов сайта в их порядке, две
 * ступени шкалы графиков (решение Р-175) и рамка поля ввода (решение
 * Р-253), заведённые кабинетом.
 */
export const ROOT_TOKENS =
  ':root{--pd-ink:#14161C;--pd-ink-secondary:#3D4450;--pd-ink-muted:#5C6474;' +
  '--pd-ink-inverse:#FFFFFF;--pd-border:#E3E7EC;--pd-divider:#EFF1F4;' +
  '--pd-surface-quiet:#F6F7F9;--pd-edge-neutral:#C4CAD4;--pd-accent:#14417A;' +
  '--pd-accent-press:#0F3260;--pd-accent-deep:#0D2B52;--pd-accent-mark:#D8E4F3;' +
  '--pd-accent-edge:#B4C9E5;--pd-accent-tint:#ECF1F8;--pd-button-hover:#262A33;' +
  '--pd-accent-hover:#0A2145;--pd-accent-active:#081A38;--pd-ok-bg:#E6F9F1;' +
  '--pd-ok-ink:#0E4E3C;--pd-err-bg:#FAE7E5;--pd-err-border:#F0C9C3;' +
  '--pd-err-ink:#8E2C22;--pd-ok-border:#C5EEDD;--pd-accent-soft:#2A63B4;' +
  '--pd-art-line:#E5EBF2;--pd-art-mark:#D3DEEC;--pd-art-dot:#D8DEE6;' +
  // Две ступени сверх палитры сайта: шкала рядов графиков. Типов
  // сопровождения шесть, а различимых ступеней было четыре — пятый
  // сектор кольца повторял цвет первого (решение Р-175).
  // Шкала тревоги `--pd-alert-*` (решение Р-199) снята решением Р-208:
  // её вторая ступень и цвет текста побайтно совпадали с фоном и текстом
  // блока ошибки, то есть красный выходил за пределы исхода действия под
  // другим именем. Ступень просрочки несёт кромка из шкалы текста.
  '--pd-series-mid:#5C8FD6;--pd-series-quiet:#98A2B3;' +
  // Рамка поля ввода. Поля стояли в кромке `edge-neutral` (#C4CAD4) —
  // 1,65:1 к белому, а граница элемента управления обязана держать 3:1
  // (WCAG 1.4.11). #7D8697 даёт 3,67:1 к белому, 3,42:1 к фону тихих
  // поверхностей и 3,23:1 к акцентной подложке, где стоит поле выданной
  // ссылки. Токен свой, кабинетный: `edge-neutral` общий с сайтом и там
  // несёт кромку карточки, а не поля (решение Р-253).
  '--pd-field-edge:#7D8697;' +
  // Состояния заявки — по прямому требованию заказчика различаются цветом
  // (решение Р-270, пересматривает Р-146 для этих плашек). «Новая»,
  // «Договор заключён» и «Спам» берут готовые пары акцента, успеха и
  // тихой поверхности; четыре ступени ниже — свои. Красная пара ошибки
  // не используется ни прямо, ни двойником (решение Р-208): отказ —
  // приглушённый розово-серый. Текст к фону — от 5,6:1 до 7,4:1.
  '--pd-lead-work-bg:#FFF3D6;--pd-lead-work-ink:#7A4A00;--pd-lead-work-edge:#F0D08A;' +
  '--pd-lead-wait-bg:#F1ECFA;--pd-lead-wait-ink:#57399A;--pd-lead-wait-edge:#D3C6EE;' +
  '--pd-lead-talk-bg:#E4F4F2;--pd-lead-talk-ink:#1C6A60;--pd-lead-talk-edge:#A8DAD2;' +
  '--pd-lead-no-bg:#F5ECEE;--pd-lead-no-ink:#7B3A4A;--pd-lead-no-edge:#E2C7CE}';

// Записано ровно так же, как на девяти страницах сайта: тот же набор и
// тот же порядок, без пробелов после запятых. Гарнитуры совпадали и
// прежде, но два написания одной строки — это два места, которые
// расходятся при первой правке (решение Р-193).
export const SERIF = "'Literata',Georgia,'Times New Roman',serif";
export const SANS = "'Inter','Helvetica Neue',Arial,sans-serif";
export const MONO = "'JetBrains Mono','SFMono-Regular',monospace";

/** Радиусы. Набор закрыт: 6 — подсветка, 10 — поле, 14 — карточка, 999 — pill. */
export const RADIUS = { mark: 6, field: 10, card: 14, pill: 999 } as const;

export const SHADOW = {
  level1: '0 1px 2px rgba(20,22,28,.05)',
  level2: '0 6px 14px rgba(20,22,28,.06), 0 1px 2px rgba(20,22,28,.05)',
  hover: '0 10px 20px rgba(20,22,28,.09)',
  focus: '0 0 0 3px rgba(20,65,122,.16)',
} as const;

/** Единственная кривая движения в проекте. Длительности 180—260 мс. */
export const EASING = 'cubic-bezier(.2,0,.2,1)';

/**
 * Оформление кнопки.
 *
 * Лежит в токенах, а не в `Button.tsx`: тот помечен `'use client'`, и всё,
 * что из него берут, уезжает в браузер. Кнопке-ссылке и кнопке выхода в
 * каркасе состояние отправки не нужно — им нужен только вид.
 *
 * Цель нажатия не меньше 44 px — правило дизайн-системы сайта.
 *
 * Поля сверху и снизу — по 10 px: однострочная кнопка остаётся в 44 px
 * (строка 21 px), а надпись, перенесённая на узком экране на две строки,
 * больше не касается рамки (решение Р-681).
 */
export const BUTTON_BASE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  minHeight: 44,
  padding: '10px 20px',
  borderRadius: RADIUS.pill,
  fontFamily: SANS,
  fontSize: 15,
  fontWeight: 600,
  lineHeight: 1.4,
  cursor: 'pointer',
  border: '1px solid transparent',
};

export const BUTTON_PRIMARY: CSSProperties = {
  ...BUTTON_BASE,
  background: 'var(--pd-accent)',
  color: 'var(--pd-ink-inverse)',
};

export const BUTTON_QUIET: CSSProperties = {
  ...BUTTON_BASE,
  background: 'var(--pd-ink-inverse)',
  color: 'var(--pd-ink-secondary)',
  border: '1px solid var(--pd-edge-neutral)',
};

/**
 * Кнопка размером с плашку: снятие написания в справочнике. По виду — чип,
 * по существу — действие, поэтому цель нажатия остаётся полной.
 */
export const BUTTON_CHIP: CSSProperties = {
  ...BUTTON_BASE,
  padding: '0 14px',
  fontSize: 13,
  fontWeight: 500,
  background: 'var(--pd-surface-quiet)',
  color: 'var(--pd-ink-secondary)',
  border: '1px solid var(--pd-border)',
};

/**
 * Поле ввода кабинета: однострочное, многострочное и выбор из списка.
 *
 * Вид поля был записан трижды — в `Field`, `Select` и выдаче ссылки
 * входа, — и третья запись разошлась с первыми двумя рамкой. Кегль 16:
 * при меньшем Safari на телефоне масштабирует вьюпорт (решение Р-86).
 */
export const FIELD_CONTROL: CSSProperties = {
  boxSizing: 'border-box',
  width: '100%',
  minHeight: 48,
  padding: '12px 14px',
  borderRadius: RADIUS.field,
  border: '1px solid var(--pd-field-edge)',
  background: 'var(--pd-ink-inverse)',
  color: 'var(--pd-ink)',
  fontFamily: SANS,
  fontSize: 16,
  lineHeight: 1.5,
};

/** Ширина рабочей колонки и поля, как на страницах сайта. */
export const CONTAINER = 1220;
export const GUTTER = 30;

/**
 * Общие правила кабинета. Подключаются один раз в разметке раздела:
 * в каждом компоненте свой блок стилей означал бы десятки повторов одного
 * и того же и расхождение при первой же правке.
 *
 * Правило `:is(p,label) a` — про ссылку внутри сплошного текста: одним
 * цветом она отличается недостаточно для тех, кто цвет различает хуже, и
 * машинная проверка доступности назвала это прямо (Р-168). Образец
 * подчёркивания взят со страницы 404 сайта. Подпись согласия в заявке —
 * тоже сплошной текст, но стоит в `<label>`, а не в абзаце, и её ссылки
 * отличались от текста только цветом, 1,78:1 (решение Р-253).
 * Ссылки-строки, ссылки-карточки и навигация абзацем не окружены, и
 * правило их не касается.
 *
 * Состояния наведения, фокуса и нажатия объявлены важными: вид кнопки,
 * карточки и поля задан встроенным стилем, а встроенный стиль перекрывает
 * любое правило без `!important`. Без пометки кнопки не отзывались на
 * наведение ничем, кроме сжатия при нажатии, а рамка поля в фокусе не
 * синела (решение Р-253).
 */
export const CABINET_CSS = `
${ROOT_TOKENS}
/* Плавная прокрутка сайта (globals.css, html{scroll-behavior:smooth}) в
   кабинете снята: переход к якорю и к полю с ошибкой случается сразу, а не
   едет через весь экран. Селектор :root весомее html и берёт верх при
   любом порядке листов (решение Р-253). */
:root{scroll-behavior:auto}
body{margin:0;background:var(--pd-surface-quiet);min-height:100dvh;display:flex;flex-direction:column}
/* Место под полосу прокрутки занято всегда: иначе содержимое колонки
   дёргается вбок, когда записей становится больше высоты. */
.cab-board-body{scrollbar-gutter:stable}
/* Исход действия получает фокус сам (решение Р-919): кольцо фокуса идёт
   по скруглению плашки, а не прямоугольником вокруг неё. */
.cab-outcome:focus-visible{outline-offset:4px;border-radius:16px}
/* Признак прокрутки — тень у кромки колонки: пока содержимое уходит за
   край, у края лежит тень; у начала и конца её закрывает фон самого
   содержимого. Тень на 20 px короче колонки: в месте под полосу прокрутки
   закрыть её нечем. Прежде обрезанный посередине строки этап ничем не
   говорил, что план продолжается (аудит 15.11.2026, В-1; решение Р-918). */
@media (min-width:1025px){.cab-board-col>.cab-board-body{background:linear-gradient(var(--pd-ink-inverse) 40%,transparent) left top/100% 28px no-repeat local,linear-gradient(transparent,var(--pd-ink-inverse) 60%) left bottom/100% 28px no-repeat local,linear-gradient(rgba(20,22,28,.09),transparent) left top/calc(100% - 20px) 10px no-repeat scroll,linear-gradient(transparent,rgba(20,22,28,.09)) left bottom/calc(100% - 20px) 10px no-repeat scroll}}
/* Свёртка на экране-панели растёт по содержимому, как на обычной
   странице: форма видна целиком, а прокручивается страница (Р-180).
   Прежний предел в 200 px (Р-191) показывал 1738 px «Управления работой»
   в окне 200 px, а «Правку этапа» — третьей вложенной прокруткой
   (аудит 15.11.2026, Н-1; решение Р-918). Предел остаётся только у
   «Истории работы»: это журнал, а не форма, и читают его окном (Р-197). */
.cab-board-main .cab-fold-tall{max-height:340px;overflow-y:auto;scrollbar-gutter:stable}
/* Свёртка внутри свёртки («Профиль куратора» в «О работе», решение Р-764)
   растёт по содержимому: прокручивается внешнее тело, а не два окна одно
   в другом. */
.cab-board-main .cab-fold-body .cab-fold-body{max-height:none;overflow:visible}
main{flex:1}
h1,h2,h3{text-wrap:balance;margin:0}
h1,h2,h3,p,li,td,th,a,label,span{overflow-wrap:break-word}
p,li{text-wrap:pretty}
a{color:var(--pd-accent);text-decoration:none}
a:hover{color:var(--pd-accent-press)}
:is(p,label) a{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
*:focus-visible{outline:2px solid var(--pd-accent);outline-offset:2px}
.pd-skip{position:absolute;left:-9999px;top:0;z-index:9;box-sizing:border-box;min-height:44px;display:flex;align-items:center;background:var(--pd-ink);color:var(--pd-ink-inverse);padding:12px 20px;border-radius:0 0 10px 0;font-size:14px;font-weight:600}
.pd-skip:focus{left:0;color:var(--pd-ink-inverse)}
/* Акцентная панель ответа: тёмный синий, как на страницах сайта. Кольцо
   фокуса акцентного цвета на нём не видно — берётся белое (решение Р-207). */
.cab-answer *:focus-visible{outline-color:var(--pd-ink-inverse)}
/* Пояснение в ответе экрана: три строки на широком экране (Р-210), целиком
   на телефоне (Р-928). */
.cab-lead-detail{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
@media (max-width:480px){.cab-lead-detail{display:block;overflow:visible}}
.cab-nav a{color:var(--pd-ink-secondary)}
.cab-nav a:hover,.cab-nav a:focus-visible{color:var(--pd-accent)}
.cab-nav a[aria-current="page"]{color:var(--pd-accent);box-shadow:inset 0 -2px 0 var(--pd-accent)}
.cab-btn{transition:background 180ms ${EASING},border-color 180ms ${EASING},color 180ms ${EASING},transform 180ms ${EASING}}
.cab-btn:active{transform:scale(.97)}
.cab-btn-primary:hover,.cab-btn-primary:focus-visible{background:var(--pd-accent-hover)!important}
.cab-btn-primary:active{background:var(--pd-accent-active)!important}
.cab-btn-quiet:hover,.cab-btn-quiet:focus-visible{border-color:var(--pd-accent)!important;color:var(--pd-accent)!important}
.cab-lead-switch[aria-pressed=false]:hover,.cab-lead-switch[aria-pressed=false]:focus-visible{border-color:var(--pd-accent)!important}
/* Поле выбора файла скрыто, и фокус с клавиатуры виден на метке-кнопке,
   которая стоит сразу за полем (решение Р-253). */
.cab-file:focus-visible+label{outline:2px solid var(--pd-accent);outline-offset:2px}
.cab-card{transition:box-shadow 200ms ${EASING},border-color 200ms ${EASING}}
.cab-link-card:hover,.cab-link-card:focus-within{box-shadow:${SHADOW.hover}!important;border-color:var(--pd-accent-edge)!important}
.cab-mark{display:inline-flex;align-items:center;min-height:44px}
/* Кнопка, которая выглядит строчной ссылкой: заготовка переписки отправляет
   набранный текст своему действию и стоит в ряду таких же ссылок, как
   прежде (решение Р-722). */
.cab-linkbtn{appearance:none;background:none;border:0;margin:0;padding:0;font:inherit;color:var(--pd-accent);text-align:left;cursor:pointer}
.cab-linkbtn:hover{color:var(--pd-accent-press)}
/* В ячейке таблицы и в dd соседи стоят по верху: строка ссылки, отцентрованная
   в коробке 44 px, опускалась на 10–12 px ниже соседних величин. Цель
   нажатия та же, текст — на линии соседей (решение Р-679). */
:is(td,th,dd) .cab-mark{align-items:flex-start}
/* Ссылка, растянутая на плашку: нажимается вся плашка, которая и так
   подсвечивается при наведении, а не строка названия (решение Р-209). */
.cab-stretch::after{content:"";position:absolute;inset:0;border-radius:14px}
/* Плашка-ссылка держит растянутую ссылку в своих границах; собственные
   ссылки, свёртки и кнопки внутри плашки стоят над ней и нажимаются
   сами (решение Р-211). */
.cab-link-card{position:relative}
.cab-link-card :is(a:not(.cab-stretch),summary,details,button,input,label,[tabindex]){position:relative;z-index:1}
.cab-wordmark{transition:background 180ms ${EASING}}
.cab-wordmark:hover{background:rgba(216,228,243,.62)}
.cab-wordmark:active{background:rgba(216,228,243,.84)}
input,textarea,select{font-family:${SANS};font-size:16px}
input:focus,textarea:focus,select:focus{box-shadow:${SHADOW.focus};border-color:var(--pd-accent)!important}
/* Поле, к которому относится отказ действия (Р-936): рамка цвета отказа,
   вдвое толще — признак держится не только цветом; в фокусе кольцо
   фокуса ложится поверх, рамка отказа остаётся. */
:is(input,textarea,select)[aria-invalid="true"]{border-color:var(--pd-err-ink)!important;box-shadow:inset 0 0 0 1px var(--pd-err-ink)}
:is(input,textarea,select)[aria-invalid="true"]:focus{box-shadow:inset 0 0 0 1px var(--pd-err-ink),${SHADOW.focus}}
input[type="checkbox"],input[type="radio"]{accent-color:var(--pd-accent)}
input::placeholder,textarea::placeholder{color:var(--pd-ink-muted);opacity:1}
input[type="file"]{font-family:${SANS};font-size:16px;color:var(--pd-ink-secondary)}
input[type="file"]::file-selector-button{min-height:44px;padding:0 18px;margin-right:14px;border-radius:999px;border:1px solid var(--pd-edge-neutral);background:var(--pd-ink-inverse);color:var(--pd-ink-secondary);font-family:${SANS};font-size:15px;cursor:pointer;transition:border-color 180ms ${EASING},color 180ms ${EASING}}
input[type="file"]::file-selector-button:hover{border-color:var(--pd-accent);color:var(--pd-accent)}
button[disabled]{opacity:.7!important;cursor:progress!important}
summary{cursor:pointer;list-style:none;transition:background 180ms ${EASING},color 180ms ${EASING}}
summary::-webkit-details-marker{display:none}
.cab-caret{flex:0 0 14px;transition:transform 180ms ${EASING}}
details[open]>summary .cab-caret{transform:rotate(90deg)}
/* Раскрытая свёртка окрашивается так же, как раскрытый вопрос на
   страницах сайта: заливка шапки и рамка вокруг блока. Смысл на цвете не
   держится — состояние видно и по повороту маркера, — но взгляд сразу
   находит открытое место. Переход тот же, что у вопросов: 180 мс единой
   кривой (решение Р-197). */
details[open]>summary{background:var(--pd-accent-mark);color:var(--pd-accent-deep)!important}
details[open].cab-block{border-color:var(--pd-accent-edge)!important}
/* Шапка свёртки скругляется вместе с блоком: без этого заливка раскрытой
   шапки ложилась прямоугольником поверх скруглённой рамки, и углы
   раскрытого блока становились прямыми (замечание владельца 23.10.2026,
   решение Р-677). Радиус внутренний — радиус блока минус рамка; у
   раскрытой шапки скруглены только верхние углы, снизу к ней примыкает
   тело. Кольцо фокуса идёт по тому же скруглению. */
details.cab-block>summary{border-radius:${RADIUS.card - 1}px}
details[open].cab-block>summary{border-radius:${RADIUS.card - 1}px ${RADIUS.card - 1}px 0 0}
/* Прокручиваемое тело — свёртки на экране-панели и плашки-перечня
   «Сводки» — рисовало дорожку полосы прокрутки квадратом поверх
   скруглённого нижнего правого угла: снаружи рамка скруглена, внутри угол
   прямой. Скругление самого тела дорожку не обрезает, обрезает блок. Пределы
   ширины — те же, ниже которых прокрутка снята (Р-320), так что на телефоне
   ничего не обрезается. Наружное кольцо фокуса обрезка срезала бы, поэтому
   внутри этих блоков оно уведено внутрь (решение Р-678). */
@media (min-width:1025px){.cab-board-main details.cab-block{overflow:clip}.cab-board-main details.cab-block>summary:focus-visible,.cab-board-main .cab-fold-body:focus-visible{outline-offset:-2px}}
@media (min-width:960px){.cab-dash-list{overflow:clip}.cab-dash-body:focus-visible{outline-offset:-2px}}
/* Лента карточек (решение Р-491): по две карточки в ряд, ниже 720 px
   ширины блока — по одной; привязка прокрутки к карточке. Кнопки листания
   — круг 44 px, как крестик окна заявки на сайте. */
.cab-slider{container-type:inline-size;min-width:0}
.cab-slider-nav{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin:0 0 10px}
.cab-slider-count{margin-right:6px;font-family:${SANS};font-size:13px;line-height:1.5;color:var(--pd-ink-muted);font-variant-numeric:tabular-nums}
.cab-slider-step{appearance:none;box-sizing:border-box;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid var(--pd-edge-neutral);border-radius:999px;background:var(--pd-ink-inverse);color:var(--pd-ink-secondary);cursor:pointer;transition:border-color 180ms ${EASING},color 180ms ${EASING}}
.cab-slider-step:not([disabled]):hover{border-color:var(--pd-accent);color:var(--pd-accent)}
.cab-slider-step[disabled]{opacity:.4!important;cursor:default!important}
.cab-slider-track{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 16px) / 2);gap:16px;margin:0;padding:2px 2px 10px;list-style:none;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:thin}
.cab-slider-track>li{display:flex;min-width:0;scroll-snap-align:start}
.cab-slider-track>li>*{flex:1 1 auto;min-width:0}
.cab-slider-one{grid-auto-columns:100%}
@container (max-width:719px){.cab-slider-track{grid-auto-columns:100%}}
/* Плашки «Сводки» одного размера (Р-576): два столбца, плашки не ниже
   540 px; перечни ограничены той же высотой и прокручиваются внутри.
   Ниже 960 px — один столбец по содержимому, без вложенной прокрутки
   (Т-23, Р-320).
   «Команда» — по содержимому и не тянется по соседу; её сосед по ряду —
   тоже без нижнего предела, и ряд встаёт по более высокой из двух: иначе
   под короткой «Командой» или внутри соседа оставалась пустота
   (замечание владельца 13.11.2026, решение Р-887). Предел задан плашке,
   а не строке сетки (grid-auto-rows): строке его не снять. Сосед —
   следующая плашка, когда «Команда» слева, и предыдущая, когда справа.
   Р-1075 (замечание владельца 19.12.2026: «плитка большая, а наполнение
   малое»): нижний предел 540 px снят у всех плашек — ряд встаёт по более
   высокой из двух (растяжение сетки), перечни по-прежнему не выше 540 px
   и прокручиваются внутри. Последняя плашка нечётного ряда в сетках
   «по две» (.cab-pairs) занимает всю ширину, а не стоит сиротой. */
.cab-pairs>:last-child:nth-child(odd){grid-column:1/-1}
.cab-dash{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:0 0 24px}
.cab-dash>*{min-width:0}
.cab-dash>.cab-dash-team{align-self:start}
.cab-dash-list{max-height:540px}
/* Длинные перечни «Сводки» на телефоне: три строки и «Показать все» —
   отметка без клиентского кода; шире 480 px её нет (Р-1081). */
.cab-short-more{display:none}
@media (max-width:480px){.cab-short-more{display:flex;align-items:center;gap:10px;min-height:44px;margin-top:10px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:14px;font-weight:600;color:var(--pd-accent);cursor:pointer}.cab-dash-body:has(>.cab-short-more):not(:has(>.cab-short-more>input:checked))>ul>li:nth-child(n+4){display:none!important}}
@media (max-width:959px){.cab-dash{grid-template-columns:minmax(0,1fr)}.cab-dash>*{min-height:0}.cab-dash-list{max-height:none}.cab-dash-body{overflow:visible!important}}
/* Узкие плашки (Р-575): по три, по две, по одной. */
.cab-slider-compact .cab-slider-track{grid-auto-columns:calc((100% - 32px) / 3)}
@container (max-width:719px){.cab-slider-compact .cab-slider-track{grid-auto-columns:calc((100% - 16px) / 2)}}
@container (max-width:419px){.cab-slider-compact .cab-slider-track{grid-auto-columns:100%}}
@media (prefers-reduced-motion:no-preference){.cab-slider-track{scroll-behavior:smooth}}
/* Бесконечные движения — покачивание волны (3,2 с) и пульс заготовки
   (1,4 с) — сняты: в системе движется только появление и отклик на
   действие, 180—260 мс (решение Р-209). Заготовка стоит неподвижно. */
@keyframes pd-appear{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.cab-skeleton{background:var(--pd-surface-quiet);border-radius:6px}
[role="status"],[role="alert"]{animation:pd-appear 220ms ${EASING}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
@media (max-width:768px){.cab-two{grid-template-columns:minmax(0,1fr)!important}}
@media (max-width:480px){.cab-pad{padding-left:20px!important;padding-right:20px!important}}
/* Шапка на телефоне: прежде вордмарк, две строки меню и строка «роль +
   Выйти» занимали 293 px из 844 — треть первого экрана. До 480 px «Выйти»
   стоит в строке вордмарка справа, меню — строками ниже через 8 px,
   отступы сверху и снизу — 12 px; состав, порядок и подписи меню прежние,
   цели — 44 px (Р-57). Подпись роли на телефоне не выводится ни у кого:
   у сотрудников она не помещалась рядом с «Выйти». Высота формы не
   задана: при крупном шрифте или очень узком экране «Выйти» уходит на
   свою строку целиком, а не срезается (WCAG 1.4.4) (задача ВК-К09, решение Р-754).
   Р-1078: меню из шапки ушло в строку у нижнего края. */
.cab-tabbar{display:none}
@media (max-width:480px){.cab-head{padding-top:12px!important;padding-bottom:12px!important;row-gap:12px!important}.cab-head>.cab-nav{display:none!important}.cab-exit{order:1!important;margin-left:auto!important}.cab-role{display:none!important}}
/* Нижняя строка меню телефона (Р-1078): слой 20, цель 56 px, нижний отступ
   выреза экрана; пока набирают текст, строка убрана — клавиатура поднимала
   бы её поверх поля. Подвал и якоря отступают на её высоту. */
@media (max-width:480px){html:has(.cab-tabbar){scroll-padding-bottom:76px}.cab-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;justify-content:space-between;padding:0 4px env(safe-area-inset-bottom,0px);background:var(--pd-ink-inverse);border-top:1px solid var(--pd-border)}.cab-tabbar a,.cab-tabbar summary{box-sizing:border-box;display:flex;align-items:center;justify-content:center;min-height:56px;padding:6px 4px;font-family:'Inter','Helvetica Neue',Arial,sans-serif;font-size:13px;line-height:1.24;font-weight:500;text-align:center;text-decoration:none;color:var(--pd-ink-secondary);cursor:pointer;list-style:none}.cab-tabbar summary::-webkit-details-marker{display:none}.cab-tabbar>*{flex:1 1 0;min-width:min-content}.cab-tabbar [aria-current="page"],.cab-tabbar .cab-tab-on{color:var(--pd-accent);font-weight:600;box-shadow:inset 0 2px 0 var(--pd-accent)}.cab-tabbar details{position:relative}.cab-tabbar details>div{position:absolute;right:0;bottom:calc(100% + 8px);min-width:200px;padding:6px;background:var(--pd-ink-inverse);border:1px solid var(--pd-border);border-radius:14px;box-shadow:0 12px 32px rgba(20,22,28,.14)}.cab-tabbar details>div a{justify-content:flex-start;min-height:48px;padding:0 14px;font-size:15px}.cab-tabbar details>div [aria-current="page"]{box-shadow:inset 2px 0 0 var(--pd-accent)}.cab-tabbar~footer{padding-bottom:calc(57px + env(safe-area-inset-bottom,0px))}html:has(main :is(input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select):focus) .cab-tabbar{display:none}}
@media (max-width:359px){.cab-tabbar{padding:0}.cab-tabbar a,.cab-tabbar summary{padding:6px 2px;font-size:12px}}
/* Таблица «Какое событие каким каналом» на телефоне: подписи «письмом» и
   «в Telegram» в ячейках убраны с глаз, но остаются для читалки — столбцы
   подписаны в шапке; поля ячеек уже, и три столбца входят без прокрутки
   вбок (решение Р-736). */
@media (max-width:600px){.cab-rule-seen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.cab-rules th,.cab-rules td{padding-left:8px!important;padding-right:8px!important}}
/* «Вознаграждение» на телефоне: «За что» — второй строкой под работой, как
   комментарий к начислению; столбец «За что» и наименьшая ширина таблицы
   сняты, поля между столбцами уже — «Состояние» и «Сумма» входят в ширину
   без прокрутки вбок. На 360 px поля 10 и 5 px: «диссертационного»,
   «выплачено» и «Сумма, ₽» с полями 16 и 8 px в 318 px не входили. На
   широком экране таблица прежняя (решение Р-737). */
.cab-pay-for-line{display:none}
@media (max-width:768px){.cab-pay{min-width:0!important}.cab-pay .cab-pay-for{display:none}.cab-pay-for-line{display:block;margin-top:2px}.cab-pay th,.cab-pay td{padding-left:8px!important;padding-right:8px!important}.cab-pay th:first-child,.cab-pay td:first-child{padding-left:16px!important}.cab-pay th:last-child,.cab-pay td:last-child{padding-right:16px!important}}
@media (max-width:480px){.cab-pay th,.cab-pay td{padding-left:5px!important;padding-right:5px!important}.cab-pay th:first-child,.cab-pay td:first-child{padding-left:10px!important}.cab-pay th:last-child,.cab-pay td:last-child{padding-right:10px!important}}
@media (max-width:1024px){.cab-board-main{display:block!important;overflow:visible!important;padding-bottom:clamp(72px,7vw,112px)!important}.cab-board{grid-template-columns:minmax(0,1fr)!important}.cab-board-col{min-height:0!important;contain:none!important}.cab-board-body{flex:0 1 auto!important;max-height:none!important;overflow:visible!important}.cab-board-main .cab-fold-body,.cab-board-main .cab-fold-tall{max-height:none!important;overflow:visible!important}}
@media print{@page{margin:14mm}body{background:var(--pd-ink-inverse)}header,footer,nav,.pd-skip,.cab-no-print{display:none!important}main{padding:0!important;max-width:none!important}.cab-block{break-inside:avoid;box-shadow:none!important}.cab-dash-list{max-height:none!important}.cab-dash-body{overflow:visible!important}details{break-inside:avoid}details>*:not(summary){display:block!important}details>summary{display:none!important}a{text-decoration:none;color:inherit}}
`;
