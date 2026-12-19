'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FocusEvent as ReactFocusEvent, PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

import { areaOf } from '../lib/feedback';
import { DIRECT_TELEGRAM, PRACTICE_PHONE, PRACTICE_PHONE_HREF } from '../lib/practice-contacts';
import { REQUEST_OPEN_EVENT } from './RequestDialog';
import { MANAGER_FACE } from './question-face';

/**
 * Кнопка «Связаться» с окном менеджера справа внизу страниц сайта
 * (решения Р-1051, Р-1056).
 *
 * Заменяет кнопку «Связаться» (Р-1036) и кнопку замечаний (Р-403, снята
 * решением Р-1050). Указание владельца 12.12.2026: «кнопку вопросов,
 * всплывающее окно с менеджером с вопросом „чем можем помочь“; появляется
 * окно только при наведении на кнопку, а так всегда в скрытом состоянии».
 * Ответы на квиз 12.12.2026: в окне — три действия без формы; портрет —
 * снимок роли с подписью «Менеджер ProDisser», без имени и без метки
 * «онлайн» (Р-53).
 *
 * Окно скрыто всегда, пока посетитель сам не обратится к кнопке: само оно
 * не всплывает ни по времени, ни по прокрутке (Р-43). Открывается:
 * - наведением указателя мыши на кнопку — через 120 мс, чтобы окно не
 *   мелькало, когда указатель проходит мимо; уходит через 280 мс после
 *   того, как указатель покинул и кнопку, и окно: между ними прозрачный
 *   мостик, по нему указатель доходит до ссылок;
 * - касанием на телефоне и планшете (наведения там нет) и клавишами Enter
 *   или пробел — окно закрепляется до повторного нажатия, Esc или щелчка
 *   мимо. Щелчок по кнопке, когда окно открыто наведением, тоже закрепляет
 *   его: окно не пропадает, когда указатель уходит.
 *
 * Замечания владельца 15.12.2026 («Доработка», пп. 2—3; решение Р-1056):
 * - подпись кнопки — «Связаться»; кнопка тёмно-синяя (`accent-deep`
 *   #0D2B52), при наведении — синяя (`accent-soft` #2A63B4, белый текст
 *   5,9:1) и раскрывает окно;
 * - «Написать в Telegram» — прямая ссылка на личный аккаунт владельца
 *   @PavelKlemmer;
 * - «Оставить заявку» открывает полную форму страницы окном на любой
 *   странице: где своей формы нет (правовые страницы, 404), сайт переходит
 *   на главную и открывает окном её форму.
 *
 * Действия (новых персональных данных сайт не собирает, политика и
 * согласие не меняются):
 * 1. «Написать в Telegram» — `DIRECT_TELEGRAM`, в новой вкладке, без
 *    параметров: название страницы в мессенджер не уходит (пункт 3.8 ждёт
 *    юриста).
 * 2. «Позвонить: +7 495 456 43 23» с часами ответа.
 * 3. «Оставить заявку» — окно заявки страницы (`#request` с меткой
 *    `data-pd-rq`, Р-1034); без формы на странице — переход на главную и
 *    окно её формы (событие `REQUEST_OPEN_EVENT`, Р-1056); без скриптов —
 *    якорь `/#request`.
 *
 * Открытие окна сообщает Метрике событием `pd-question-open` (Р-1052):
 * цель ставит `Metrika.tsx`, только у согласившихся на cookies.
 *
 * Слой: кнопка 30, окно 31 — ниже окна заявки (43/44), благодарности (45)
 * и уведомления о cookies (50), над которым кнопка поднимается. Скрыта,
 * пока открыто окно заявки или благодарность, и до 480 px — пока фокус в
 * поле формы (клавиатура). Без пульсации и счётчиков (Р-43).
 *
 * Нет на «Экспертам» (действие страницы — анкета), в прототипе кабинета и
 * в кабинете. В статической витрине есть.
 */

/** Задержка открытия наведением и закрытия после ухода указателя. */
export const HOVER_OPEN_MS = 120;
export const HOVER_CLOSE_MS = 280;

/** Событие для Метрики: посетитель открыл окно вопросов (Р-1052). */
export const QUESTION_OPEN_EVENT = 'pd-question-open';

/** Сколько ждать формы главной после перехода со страницы без формы. */
export const FORM_WAIT_MS = 8000;

/**
 * Ждёт, пока на странице появится форма заявки, и просит окно заявки
 * открыть её (Р-1056). Форма главной приходит после перехода клиентского
 * маршрутизатора; не пришла за `FORM_WAIT_MS` — остаётся якорь `#request`.
 */
export function openFormWhenReady(opener: HTMLElement | null, wait = FORM_WAIT_MS): void {
  const started = performance.now();
  const tick = () => {
    if (document.querySelector('#request form') !== null) {
      window.dispatchEvent(new CustomEvent(REQUEST_OPEN_EVENT, { detail: { opener } }));
      return;
    }
    if (performance.now() - started < wait) window.setTimeout(tick, 100);
  };
  tick();
}

/** Страницы сайта без кнопки вопросов: анкета экспертов и прототип кабинета. */
export function showsQuestions(pathname: string): boolean {
  if (areaOf(pathname) !== 'SITE') return false;
  const clean = pathname.replace(/\/+$/u, '') || '/';
  return !['/experts', '/cabinet-preview'].some((p) => clean === p || clean.startsWith(`${p}/`));
}

export const QUESTION_CSS = `
.pd-qa{position:fixed;z-index:30;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px) + var(--qa-lift,0px));font-family:var(--pd-sans,'Inter'),'Helvetica Neue',Arial,sans-serif;transition:bottom 220ms cubic-bezier(.2,0,.2,1)}
.pd-qa-toggle{appearance:none;box-sizing:border-box;height:48px;display:inline-flex;align-items:center;justify-content:center;gap:8px;margin:0;padding:0 20px;border:0;border-radius:999px;background:var(--pd-accent-deep,#0D2B52);color:var(--pd-ink-inverse,#FFFFFF);font-family:inherit;font-size:15px;font-weight:600;line-height:1.2;cursor:pointer;box-shadow:0 10px 20px rgba(20,22,28,.09),0 1px 2px rgba(20,22,28,.05);transition:background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)}
.pd-qa-toggle:hover,.pd-qa-toggle[aria-expanded=true]{background:var(--pd-accent-soft,#2A63B4)}
.pd-qa-toggle:active{background:var(--pd-accent,#14417A)}
.pd-qa-toggle:active{transform:scale(.97)}
.pd-qa :focus-visible{outline:2px solid var(--pd-accent,#14417A);outline-offset:2px}
.pd-qa-pop{position:absolute;z-index:31;right:0;bottom:100%;box-sizing:border-box;padding-bottom:10px;animation:pd-qa-in 180ms cubic-bezier(.2,0,.2,1)}
.pd-qa-panel{box-sizing:border-box;width:320px;max-width:calc(100vw - 32px);padding:16px;background:var(--pd-ink-inverse,#FFFFFF);border:1px solid var(--pd-border,#E3E7EC);border-radius:14px;box-shadow:0 10px 20px rgba(20,22,28,.09),0 1px 2px rgba(20,22,28,.05)}
.pd-qa-head{display:flex;align-items:center;gap:12px;margin:0 0 10px}
.pd-qa-face{flex:0 0 56px;width:56px;height:56px;border-radius:50%;border:1px solid var(--pd-border,#E3E7EC);background:var(--pd-accent-tint,#ECF1F8);object-fit:cover}
.pd-qa-role{margin:0 0 2px;font-size:12px;font-weight:500;line-height:1.4;letter-spacing:.06em;text-transform:uppercase;color:var(--pd-ink-muted,#5C6474)}
.pd-qa-title{margin:0;font-family:var(--pd-serif,'Literata'),Georgia,'Times New Roman',serif;font-size:20px;font-weight:500;line-height:1.24;color:var(--pd-ink,#14161C)}
.pd-qa-lead{margin:0 0 12px;font-size:14px;line-height:1.5;color:var(--pd-ink-secondary,#3D4450)}
.pd-qa-list{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}
.pd-qa-main{box-sizing:border-box;min-height:44px;display:flex;align-items:center;justify-content:center;margin:0 0 6px;padding:0 18px;border-radius:999px;background:var(--pd-ink,#14161C);color:var(--pd-ink-inverse,#FFFFFF);font-size:15px;font-weight:600;line-height:1.3;text-align:center;text-decoration:none;transition:background 180ms cubic-bezier(.2,0,.2,1)}
.pd-qa-main:hover{background:var(--pd-button-hover,#262A33)}
.pd-qa .pd-qa-main:is(:hover,:focus-visible,:active){color:var(--pd-ink-inverse,#FFFFFF);text-decoration:none}
.pd-qa .pd-qa-item:is(:hover,:focus-visible,:active){color:var(--pd-ink,#14161C);text-decoration:none}
.pd-qa-ico{flex:0 0 auto;display:block}
.pd-qa-item{box-sizing:border-box;min-height:44px;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:10px 14px;border-radius:10px;color:var(--pd-ink,#14161C);font-size:15px;font-weight:600;line-height:1.3;text-decoration:none;transition:background 180ms cubic-bezier(.2,0,.2,1)}
.pd-qa-item:hover,.pd-qa-item:focus-visible{background:var(--pd-surface-quiet,#F6F7F9)}
.pd-qa-note{font-size:13px;font-weight:400;line-height:1.4;color:var(--pd-ink-muted,#5C6474)}
html.pd-rq-lock .pd-qa,body:has(.pd-lt) .pd-qa{display:none!important}
@media (max-width:480px){.pd-qa-toggle{width:52px;height:52px;padding:0;border-radius:50%}.pd-qa-label{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}html:has(main :is(input:not([type=checkbox]):not([type=radio]),textarea,select):focus) .pd-qa{display:none!important}}
@keyframes pd-qa-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.pd-qa,.pd-qa-toggle,.pd-qa-pop,.pd-qa-main,.pd-qa-item{transition:none!important;animation:none!important}}
@media print{.pd-qa{display:none!important}}
`;

/**
 * Уведомление о cookies стоит внизу во всю ширину телефона: пока оно
 * открыто, кнопка поднимается над ним, а не закрывает «Разрешить».
 */
function useConsentLift(): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const measure = () => {
      const banner = document.querySelector('[data-pd-consent]');
      setLift(banner === null ? 0 : Math.ceil(banner.getBoundingClientRect().height) + 12);
    };
    measure();
    const watch = new MutationObserver(measure);
    watch.observe(document.body, { childList: true });
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  return lift;
}

export default function QuestionButton() {
  const pathname = usePathname() ?? '/';
  const lift = useConsentLift();
  if (!showsQuestions(pathname)) return null;
  return <Questions lift={lift} />;
}

function Questions({ lift }: { lift: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** На странице есть форма заявки — пункт открывает её окном. */
  const [hasForm, setHasForm] = useState(true);
  /** Окно открыто нажатием и держится, пока его не закроют. */
  const pinned = useRef(false);
  const hovering = useRef(false);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const handedOff = useRef(false);
  const ids = useId();
  const popId = `${ids}-pop`;
  const titleId = `${ids}-title`;

  const clearTimers = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
  };

  const show = useCallback(() => {
    setHasForm(document.querySelector('#request form') !== null);
    setOpen((was) => {
      if (!was) window.dispatchEvent(new CustomEvent(QUESTION_OPEN_EVENT));
      return true;
    });
  }, []);

  const hide = useCallback((returnFocus: boolean) => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    pinned.current = false;
    setOpen(false);
    if (returnFocus) toggle.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => () => clearTimers(), []);

  // Esc закрывает откуда угодно; щелчок или касание мимо — тоже.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      hide(root.current?.contains(document.activeElement) ?? false);
    };
    const onPointer = (event: PointerEvent) => {
      if (root.current !== null && !root.current.contains(event.target as Node)) hide(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open, hide]);

  // «Оставить заявку» открыл окно заявки: когда оно закроется без
  // благодарности, фокус возвращается на кнопку вопросов.
  useEffect(() => {
    const html = document.documentElement;
    const watch = new MutationObserver(() => {
      if (!handedOff.current || html.classList.contains('pd-rq-lock')) return;
      handedOff.current = false;
      if (document.querySelector('.pd-lt') === null) toggle.current?.focus({ preventScroll: true });
    });
    watch.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => watch.disconnect();
  }, []);

  // Наведение — только для мыши: касание даёт pointerenter перед щелчком,
  // и окно открылось бы дважды.
  const onEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    hovering.current = true;
    window.clearTimeout(closeTimer.current);
    if (!open) openTimer.current = window.setTimeout(show, HOVER_OPEN_MS);
  };
  const onLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    hovering.current = false;
    window.clearTimeout(openTimer.current);
    if (pinned.current) return;
    closeTimer.current = window.setTimeout(() => hide(false), HOVER_CLOSE_MS);
  };

  const onToggle = () => {
    clearTimers();
    if (!open) {
      pinned.current = true;
      show();
    } else if (!pinned.current) {
      pinned.current = true;
    } else {
      hide(false);
    }
  };

  // Фокус ушёл с кнопки и окна клавишей Tab — окно закрывается, если
  // указатель не над ним.
  const onBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (!open || hovering.current || next === null || root.current?.contains(next)) return;
    hide(false);
  };

  const done = () => hide(false);

  const request = hasForm ? (
    <a
      className="pd-qa-item"
      href="#request"
      data-pd-rq=""
      onClick={() => {
        handedOff.current = true;
        done();
      }}
    >
      Оставить заявку
    </a>
  ) : (
    <Link
      className="pd-qa-item"
      href="/#request"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        handedOff.current = true;
        done();
        router.push('/#request');
        openFormWhenReady(toggle.current);
      }}
    >
      Оставить заявку
    </Link>
  );

  return (
    <div
      ref={root}
      className="pd-qa cab-no-print"
      style={{ ['--qa-lift' as string]: `${lift}px` }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onBlur={onBlur}
    >
      <style dangerouslySetInnerHTML={{ __html: QUESTION_CSS }} />
      <button
        ref={toggle}
        type="button"
        className="pd-qa-toggle"
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        aria-label="Связаться"
        onClick={onToggle}
      >
        {/* Р-1064: облачко реплики с двумя строками текста — штрихом, как все
            значки системы. Знак вопроса внутри круглого облачка при 18 px
            съезжал к контуру (замечание владельца 19.12.2026). */}
        <svg width="18" height="18" className="pd-qa-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M6 4.5h12A2.5 2.5 0 0 1 20.5 7v7.5A2.5 2.5 0 0 1 18 17h-6.2L7.5 20v-3H6a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 6 4.5z" />
          <path d="M8 9.25h8" />
          <path d="M8 12.75h5" />
        </svg>
        <span className="pd-qa-label" aria-hidden="true">
          Связаться
        </span>
      </button>

      {open ? (
        <div id={popId} className="pd-qa-pop" role="group" aria-labelledby={titleId}>
          <div className="pd-qa-panel">
            <div className="pd-qa-head">
              {/* Синтезированный снимок роли: подпись роли, без имени (Р-53). */}
              <img className="pd-qa-face" src={MANAGER_FACE} alt="" width={56} height={56} />
              <div>
                <p className="pd-qa-role">Менеджер ProDisser</p>
                <p id={titleId} className="pd-qa-title">
                  Чем можем помочь?
                </p>
              </div>
            </div>
            <p className="pd-qa-lead">Подскажем по срокам, этапам и составу сопровождения.</p>
            <a className="pd-qa-main" href={DIRECT_TELEGRAM} target="_blank" rel="noopener noreferrer" onClick={done}>
              Написать в{'\u00a0'}Telegram
            </a>
            <ul className="pd-qa-list">
              <li>
                <a className="pd-qa-item" href={PRACTICE_PHONE_HREF} onClick={done}>
                  <span>Позвонить: {PRACTICE_PHONE.replace(/ /gu, '\u00a0')}</span>
                  <span className="pd-qa-note">Пн—Пт 10:00—19:00 по{'\u00a0'}Москве</span>
                </a>
              </li>
              <li>{request}</li>
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
