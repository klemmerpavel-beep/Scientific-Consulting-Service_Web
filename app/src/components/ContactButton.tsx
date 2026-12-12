'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import Link from 'next/link';

import { PRACTICE_PHONE, PRACTICE_PHONE_HREF, PRACTICE_TELEGRAM } from '../lib/practice-contacts';

/**
 * Кнопка «Связаться» справа внизу страниц сайта (решение Р-1036).
 *
 * Стоит на месте кнопки замечаний (Р-403 для страниц сайта снят): тот, кто
 * читает страницу с телефона, видит три способа связи в одном месте, не
 * пролистывая к форме. Меню (ответ владельца на В-4 30.11.2026 «Заявка,
 * звонок, Telegram»):
 *
 * 1. «Оставить заявку» — ссылка `#request` с меткой `data-pd-rq`: окно
 *    заявки этой страницы (Р-1034). На странице без формы заявки (правовые,
 *    404) — переход к форме главной `/#request`.
 * 2. «Позвонить: +7 495 456 43 23» и часы ответа.
 * 3. «Написать в Telegram» — та же ссылка, что в подвале, в новой вкладке;
 *    название страницы и текст в мессенджер не передаются (пункт 3.8 ждёт
 *    юриста).
 *
 * Монтируется из `FeedbackWidget` (общий макет не меняется, Р-214): там же
 * решается, на каких страницах она стоит (не на «Экспертам» и не в
 * кабинете), и считается подъём над уведомлением о cookies. Скрыта, пока
 * открыто окно заявки или благодарность, и на телефоне — пока фокус в поле
 * формы (клавиатура). Без пульсации и счётчиков (Р-43).
 *
 * Слой — как у кнопки замечаний: кнопка 30, меню 31; ниже окна заявки
 * (43/44), благодарности (45) и уведомления о cookies (50).
 */

export const CONTACT_CSS = `
.pd-ct-dock{position:fixed;z-index:30;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px) + var(--fb-lift,0px));display:flex;align-items:flex-end;gap:8px;transition:bottom 220ms cubic-bezier(.2,0,.2,1)}
.pd-ct-dock .pd-fb-toggle{position:static!important}
.pd-ct{position:relative;font-family:var(--pd-sans,'Inter'),'Helvetica Neue',Arial,sans-serif}
.pd-ct-toggle{appearance:none;box-sizing:border-box;height:48px;display:inline-flex;align-items:center;justify-content:center;gap:8px;margin:0;padding:0 20px;border:0;border-radius:999px;background:var(--pd-ink,#14161C);color:var(--pd-ink-inverse,#FFFFFF);font-family:inherit;font-size:15px;font-weight:600;line-height:1.2;cursor:pointer;box-shadow:0 10px 20px rgba(20,22,28,.09),0 1px 2px rgba(20,22,28,.05);transition:background 180ms cubic-bezier(.2,0,.2,1),transform 180ms cubic-bezier(.2,0,.2,1)}
.pd-ct-toggle:hover{background:var(--pd-button-hover,#262A33)}
.pd-ct-toggle:active{transform:scale(.97)}
.pd-ct :focus-visible{outline:2px solid var(--pd-accent,#14417A);outline-offset:2px}
.pd-ct-menu{position:absolute;z-index:31;right:0;bottom:calc(100% + 8px);box-sizing:border-box;width:max-content;min-width:260px;max-width:calc(100vw - 32px);margin:0;padding:6px;list-style:none;background:var(--pd-ink-inverse,#FFFFFF);border:1px solid var(--pd-border,#E3E7EC);border-radius:14px;box-shadow:0 10px 20px rgba(20,22,28,.09),0 1px 2px rgba(20,22,28,.05);animation:pd-ct-in 180ms cubic-bezier(.2,0,.2,1)}
.pd-ct-item{box-sizing:border-box;min-height:44px;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:10px 14px;border-radius:10px;color:var(--pd-ink,#14161C);font-size:15px;font-weight:600;line-height:1.3;text-decoration:none;transition:background 180ms cubic-bezier(.2,0,.2,1)}
.pd-ct-item:hover,.pd-ct-item:focus-visible{background:var(--pd-surface-quiet,#F6F7F9)}
.pd-ct-note{font-size:13px;font-weight:400;line-height:1.4;color:var(--pd-ink-muted,#5C6474)}
html.pd-rq-lock .pd-ct,body:has(.pd-lt) .pd-ct{display:none!important}
@media (max-width:480px){.pd-ct-toggle{width:52px;height:52px;padding:0;border-radius:50%}.pd-ct-label{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}html:has(main :is(input:not([type=checkbox]):not([type=radio]),textarea,select):focus) .pd-ct{display:none!important}}
@keyframes pd-ct-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.pd-ct-dock,.pd-ct-toggle,.pd-ct-menu,.pd-ct-item{transition:none!important;animation:none!important}}
@media print{.pd-ct-dock{display:none!important}}
`;

export default function ContactButton() {
  const [open, setOpen] = useState(false);
  /** На странице есть форма заявки — пункт открывает её окном. */
  const [hasForm, setHasForm] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const handedOff = useRef(false);
  const menuId = `${useId()}-menu`;

  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) toggle.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (root.current !== null && !root.current.contains(event.target as Node)) close(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open, close]);

  // «Оставить заявку» открыл окно заявки: когда оно закроется без
  // благодарности, фокус возвращается на кнопку «Связаться».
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

  const onMenuKey = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => list[(i + list.length) % list.length]?.focus();
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(list.length - 1);
    else if (event.key === 'Tab') {
      close(false);
      return;
    } else return;
    event.preventDefault();
  };

  const request = hasForm ? (
    <a
      role="menuitem"
      className="pd-ct-item"
      href="#request"
      data-pd-rq=""
      onClick={() => {
        handedOff.current = true;
        close(false);
      }}
    >
      Оставить заявку
    </a>
  ) : (
    <Link role="menuitem" className="pd-ct-item" href="/#request" onClick={() => close(false)}>
      Оставить заявку
    </Link>
  );

  return (
    <div ref={root} className="pd-ct">
      {open ? (
        <ul ref={menu} id={menuId} className="pd-ct-menu" role="menu" aria-label="Связаться" onKeyDown={onMenuKey}>
          <li role="none">{request}</li>
          <li role="none">
            <a role="menuitem" className="pd-ct-item" href={PRACTICE_PHONE_HREF} onClick={() => close(false)}>
              <span>Позвонить: {PRACTICE_PHONE.replace(/ /gu, '\u00a0')}</span>
              <span className="pd-ct-note">Пн—Пт 10:00—19:00 по{'\u00a0'}Москве</span>
            </a>
          </li>
          <li role="none">
            <a
              role="menuitem"
              className="pd-ct-item"
              href={PRACTICE_TELEGRAM}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => close(false)}
            >
              Написать в{'\u00a0'}Telegram
            </a>
          </li>
        </ul>
      ) : null}
      <button
        ref={toggle}
        type="button"
        className="pd-ct-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="Связаться"
        onClick={() => {
          if (open) {
            close(false);
            return;
          }
          setHasForm(document.querySelector('#request form') !== null);
          setOpen(true);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z" />
        </svg>
        <span className="pd-ct-label" aria-hidden="true">
          Связаться
        </span>
      </button>
    </div>
  );
}
