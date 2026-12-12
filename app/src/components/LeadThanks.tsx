'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { PRACTICE_TELEGRAM } from '../lib/practice-contacts';
import { prepareItems, replyLine } from '../lib/reply-time';

/**
 * Благодарность за заявку — окном поверх страницы (решение Р-406).
 *
 * Прежде после отправки под формой появлялась строка «Заявка принята…»:
 * на длинной странице её не видно, а форма оставалась на месте, и было
 * непонятно, ушла ли заявка. Теперь страница за окном размывается, по
 * центру — чистая плашка с благодарностью. Человек возвращается на ту же
 * страницу с очищенной формой, закрыв окно кнопкой, клавишей Esc или
 * нажатием мимо плашки.
 *
 * Состав окна (Р-1035, меняет Р-406): отметка исхода, «Спасибо!», текст
 * формы из макета, срок ответа по часам практики («Ответим сегодня до
 * 19:00 по Москве.», `lib/reply-time.ts`, ответ владельца на В-2), «Что
 * подготовить к разговору» — три первых пункта перечня Р-564 по странице,
 * кнопки «Написать в Telegram, если срочно» (В-4) и «Закрыть». Окно не
 * закрывается само (ответ владельца на В-3 «Закрывает посетитель»): с
 * перечнем и кнопкой прежние четыре секунды не дочитать. Срок ответа в
 * строке макета не повторяется — его добавляет окно.
 *
 * Окно не знает форм: перенесённая страница после успешной отправки
 * посылает событие `pd:lead-sent` с текстом благодарности из макета и самой
 * формой (`tools/dc-to-tsx.mjs`). Фокус переходит в окно, Tab не выходит за
 * него, по закрытии возвращается на кнопку отправки этой формы, а если
 * форма была в окне заявки — на кнопку шапки, открывшую окно (Р-510).
 *
 * Слой — над окном отзыва (40) и кнопками «Связаться» и замечаний (30/31), ниже
 * уведомления о cookies (50).
 */

export const LEAD_SENT_EVENT = 'pd:lead-sent';
const LEAVE_MS = 180;

const CSS = `
.pd-lt{--lt-ink:var(--pd-ink,#14161C);--lt-ink-2:var(--pd-ink-secondary,#3D4450);--lt-paper:var(--pd-ink-inverse,#FFFFFF);--lt-border:var(--pd-border,#E3E7EC);--lt-quiet:var(--pd-surface-quiet,#F6F7F9);--lt-edge:var(--pd-edge-neutral,#C4CAD4);--lt-accent:var(--pd-accent,#14417A);--lt-ok-bg:var(--pd-ok-bg,#E6F9F1);--lt-ok-border:var(--pd-ok-border,#C5EEDD);--lt-ok-ink:var(--pd-ok-ink,#0E4E3C);--lt-sans:var(--pd-sans,'Inter'),'Helvetica Neue',Arial,sans-serif;--lt-serif:var(--pd-serif,'Literata'),Georgia,'Times New Roman',serif;--lt-ease:cubic-bezier(.2,0,.2,1);position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:16px;background:rgba(20,22,28,.32);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:pd-lt-fade 220ms var(--lt-ease)}
.pd-lt[data-leaving]{opacity:0;transition:opacity ${LEAVE_MS}ms var(--lt-ease)}
.pd-lt-card{box-sizing:border-box;width:min(440px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:28px 24px 24px;background:var(--lt-paper);border:1px solid var(--lt-border);border-radius:14px;box-shadow:0 10px 20px rgba(20,22,28,.09),0 1px 2px rgba(20,22,28,.05);text-align:center;font-family:var(--lt-sans);color:var(--lt-ink);animation:pd-lt-rise 220ms var(--lt-ease)}
.pd-lt-mark{width:48px;height:48px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:var(--lt-ok-bg);border:1px solid var(--lt-ok-border);color:var(--lt-ok-ink)}
.pd-lt-title{margin:0;font-family:var(--lt-serif);font-size:22px;line-height:1.3;font-weight:500;letter-spacing:-.015em;color:var(--lt-ink)}
.pd-lt-title:focus{outline:none}
.pd-lt-text{margin:10px 0 0;font-size:16px;line-height:1.6;color:var(--lt-ink-2)}
.pd-lt-when{margin:8px 0 0;font-size:16px;line-height:1.5;font-weight:600;color:var(--lt-ink)}
.pd-lt-prep{margin:18px 0 0;padding:12px 16px;border:1px solid var(--lt-border);border-radius:10px;background:var(--lt-quiet);text-align:left}
.pd-lt-prep-title{display:block;margin:0 0 8px;font-size:14px;line-height:1.4;font-weight:600;color:var(--lt-ink)}
.pd-lt-prep ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;font-size:14px;line-height:1.5;color:var(--lt-ink-2)}
.pd-lt-actions{display:flex;flex-direction:column;align-items:stretch;gap:8px;margin:20px 0 0}
.pd-lt-close,.pd-lt-tg{appearance:none;box-sizing:border-box;min-height:44px;display:inline-flex;align-items:center;justify-content:center;margin:0;padding:0 22px;border:1px solid var(--lt-edge);border-radius:999px;background:transparent;color:var(--lt-ink);font-family:var(--lt-sans);font-size:14px;font-weight:600;line-height:1.2;text-decoration:none;cursor:pointer;transition:border-color 180ms var(--lt-ease),background 180ms var(--lt-ease)}
.pd-lt-close:hover,.pd-lt-tg:hover{border-color:var(--lt-accent);background:var(--lt-quiet)}
.pd-lt-close:focus-visible,.pd-lt-tg:focus-visible{outline:2px solid var(--lt-accent);outline-offset:2px}
@media (max-width:480px){.pd-lt-card{padding:24px 16px 16px}}
@keyframes pd-lt-fade{from{opacity:0}to{opacity:1}}
@keyframes pd-lt-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.pd-lt,.pd-lt-card,.pd-lt-close,.pd-lt-tg{animation:none!important;transition:none!important}}
@media print{.pd-lt{display:none!important}}
`;

interface Shown {
  readonly text: string;
  /** Срок ответа — на мгновение отправки, не пересчитывается. */
  readonly when: string;
  /** «Что подготовить к разговору» — по странице, с которой пришла заявка. */
  readonly prepare: readonly string[];
  readonly form: HTMLFormElement | null;
  /**
   * Подробности события: окно заявки (`RequestDialog`) кладёт туда
   * `returnTo` — кнопку шапки, открывшую окно. Читается при закрытии, а не
   * при показе: так порядок слушателей события не важен (Р-510).
   */
  readonly detail: { returnTo?: unknown };
}

export default function LeadThanks() {
  const [shown, setShown] = useState<Shown | null>(null);
  const [leaving, setLeaving] = useState(false);
  const shownRef = useRef<Shown | null>(null);
  const leavingRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const ids = useId();
  const titleId = `${ids}-title`;
  const textId = `${ids}-text`;
  const whenId = `${ids}-when`;

  const close = useCallback(() => {
    // Повторные нажатия во время ухода закрывают один раз.
    if (shownRef.current === null || leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    const { form, detail } = shownRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      shownRef.current = null;
      leavingRef.current = false;
      setShown(null);
      setLeaving(false);
      // Фокус — туда, откуда отправили заявку: на кнопку шапки, если
      // форма была в окне заявки, иначе на кнопку отправки той же формы.
      // Человек остаётся там, где был, а читалка не теряет место.
      const returnTo = detail.returnTo;
      const back = returnTo instanceof HTMLElement && returnTo.isConnected ? returnTo : null;
      const button = form?.querySelector<HTMLElement>('[type="submit"]');
      (back ?? button ?? form)?.focus({ preventScroll: true });
    }, reduced ? 0 : LEAVE_MS);
  }, []);

  useEffect(() => {
    const onSent = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: unknown; form?: unknown; returnTo?: unknown }>).detail ?? {};
      const text = typeof detail.text === 'string' && detail.text.trim() !== '' ? detail.text.trim() : 'Заявка принята.';
      const form = detail.form instanceof HTMLFormElement ? detail.form : null;
      const next = { text, form, detail, when: replyLine(new Date()), prepare: prepareItems(window.location.pathname) };
      shownRef.current = next;
      leavingRef.current = false;
      setLeaving(false);
      setShown(next);
    };
    window.addEventListener(LEAD_SENT_EVENT, onSent);
    return () => {
      window.removeEventListener(LEAD_SENT_EVENT, onSent);
    };
  }, []);

  useEffect(() => {
    if (shown === null) return;
    titleRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      // Tab ходит по кругу между ссылкой Telegram и «Закрыть».
      const items = [...(cardRef.current?.querySelectorAll<HTMLElement>('.pd-lt-tg, .pd-lt-close') ?? [])];
      if (items.length === 0) return;
      event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      const step = event.shiftKey ? -1 : 1;
      const next = at < 0 ? (event.shiftKey ? items.length - 1 : 0) : (at + step + items.length) % items.length;
      items[next]!.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown, close]);

  if (shown === null) return null;

  const title = 'Спасибо!';
  // «Спасибо, …» в тексте макета второй раз не повторяется.
  const text = shown.text.replace(/^Спасибо,\s*/u, '').replace(/^./u, (c) => c.toUpperCase());

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div
        className="pd-lt"
        data-leaving={leaving ? '' : undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div
          ref={cardRef}
          className="pd-lt-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={`${textId} ${whenId}`}
        >
          <div className="pd-lt-mark" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" focusable="false">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          <h2 ref={titleRef} id={titleId} className="pd-lt-title" tabIndex={-1}>
            {title}
          </h2>
          <p id={textId} className="pd-lt-text">
            {text}
          </p>
          <p id={whenId} className="pd-lt-when">
            {shown.when}
          </p>
          {shown.prepare.length > 0 ? (
            <div className="pd-lt-prep">
              <span className="pd-lt-prep-title">Что подготовить к{'\u00a0'}разговору</span>
              <ul>
                {shown.prepare.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="pd-lt-actions">
            <a className="pd-lt-tg" href={PRACTICE_TELEGRAM} target="_blank" rel="noopener noreferrer">
              Написать в{'\u00a0'}Telegram, если срочно
            </a>
            <button type="button" className="pd-lt-close" onClick={close}>
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
