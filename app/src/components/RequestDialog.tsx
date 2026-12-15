'use client';

import { useEffect } from 'react';

import { LEAD_SENT_EVENT } from './LeadThanks';
import StickyBar from './StickyBar';

/**
 * Заявка из шапки — окном поверх страницы (решение Р-484).
 *
 * Кнопка «Оставить заявку» в шапке прежде прокручивала страницу к форме
 * внизу. Теперь та же форма раскрывается окном по центру, страница за ним
 * размывается. Своей формы у окна нет: показывается нижняя форма этой же
 * страницы (`#request form`) — с её полями, проверками и отправкой. Поэтому
 * на каждой странице форма своего направления, а состав полей, согласия и
 * путь заявки не меняются (CONTRIBUTING, правило 2).
 *
 * Заголовок окна — метка `data-pd-rq-title` раздела заявки, без неё —
 * заголовок раздела (Р-1034, уточняет Р-484): на посадочной окно называет
 * услугу короче h2 раздела, одной строкой на телефоне и компьютере. Закрыть окно
 * можно крестиком, клавишей Esc или нажатием мимо формы. После успешной
 * отправки окно закрывается само, и поверх страницы встаёт благодарность
 * (`LeadThanks`, Р-406). Фокус переходит в первое поле, Tab не выходит за
 * окно, по закрытии — и окна, и благодарности после него — фокус
 * возвращается на кнопку в шапке (Р-510).
 *
 * Без скриптов ссылка остаётся якорем и прокручивает к форме, как прежде.
 * Окно открывают ссылки «#request» шапки, закреплённой полосы и ссылки с
 * меткой `data-pd-rq` (Р-1034: кнопка первого экрана посадочной, пункт
 * кнопки связи). Остальные ссылки «#request» на странице (в тексте
 * разделов) окно не открывают: они ведут к форме рядом с местом чтения.
 *
 * Кнопка отправки закреплена у низа окна (Р-1034): на телефоне длинная
 * форма выше экрана, и кнопка уходила под край окна — на iPhone 13 у
 * «Аспирантам» её низ стоял на 726 px при окне в 640 px. Прямой потомок
 * формы, содержащий кнопку, на время окна получает класс `pd-rq-foot` и
 * прилипает к низу (`sticky`) на белой подложке с линией сверху. Если
 * кнопка сама — прямой потомок формы, её на время окна обёртывает
 * подложка-обёртка: у кнопки-«таблетки» своей подложки нет. Ошибка
 * отправки (Р-507) стоит под кнопкой в потоке — при её появлении окно
 * прокручивается к ней, иначе её закрыла бы кнопка.
 *
 * Слой — под благодарностью (45) и уведомлением о cookies (50), над окном
 * отзыва (40) и кнопки вопросов (30/31, Р-1051).
 *
 * Оформление (Р-511). Положение формы держит `transform` с !important —
 * он перебивает стили макета; поэтому появление анимирует отдельное
 * свойство `translate`, а `opacity` не важная. Крестик — в потоке формы и
 * прилипает к верху окна (`sticky`): на телефоне длинная форма
 * прокручивается, а крестик остаётся на виду. Его отрицательные поля не
 * занимают места, зазор формы перед заголовком снимается в сценарии.
 * Блокировка прокрутки оставляет место полосы прокрутки, если полоса его
 * занимает, и страница за окном не сдвигается.
 */

const CSS = `
.pd-rq-veil{position:fixed;inset:0;z-index:43;background:rgba(20,22,28,.32);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:pd-rq-fade 220ms cubic-bezier(.2,0,.2,1)}
form.pd-rq-open{position:fixed!important;z-index:44!important;left:50%!important;top:50%!important;transform:translate(-50%,-50%)!important;box-sizing:border-box!important;width:min(560px,calc(100vw - 24px))!important;max-height:calc(100dvh - 24px)!important;overflow:auto!important;margin:0!important;padding:24px 22px 22px!important;background:var(--pd-ink-inverse,#FFFFFF)!important;border:1px solid var(--pd-border,#E3E7EC)!important;border-radius:14px!important;box-shadow:0 10px 20px rgba(20,22,28,.09),0 1px 2px rgba(20,22,28,.05)!important;opacity:1;visibility:visible!important;filter:none!important;animation:pd-rq-rise 220ms cubic-bezier(.2,0,.2,1)}
.pd-rq-title{margin:0 44px 4px 0;font-family:var(--pd-serif,'Literata'),Georgia,'Times New Roman',serif;font-size:20px;line-height:1.4;font-weight:500;letter-spacing:-.012em;color:var(--pd-ink,#14161C);flex:1 1 100%}
.pd-rq-close{position:sticky;top:-12px;z-index:2;flex:none;align-self:flex-end;margin:-12px -10px -32px auto;appearance:none;box-sizing:border-box;width:44px;height:44px;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid transparent;border-radius:999px;background:var(--pd-ink-inverse,#FFFFFF);color:var(--pd-ink-secondary,#3D4450);cursor:pointer;transition:border-color 180ms cubic-bezier(.2,0,.2,1),color 180ms cubic-bezier(.2,0,.2,1)}
.pd-rq-close:hover{border-color:var(--pd-border,#E3E7EC);color:var(--pd-ink,#14161C)}
.pd-rq-close:focus-visible{outline:2px solid var(--pd-accent,#14417A);outline-offset:2px}
.pd-rq-foot{position:sticky!important;bottom:-22px!important;z-index:1!important;flex:none!important;align-self:stretch!important;box-sizing:border-box!important;margin:0 -22px!important;padding:12px 22px 22px!important;background:var(--pd-ink-inverse,#FFFFFF)!important;border-top:1px solid var(--pd-border,#E3E7EC)!important}
.pd-rq-foot:last-child{margin-bottom:-22px!important}
form.pd-rq-open.pd-rq-row .pd-rq-foot{flex:0 0 calc(100% + 44px)!important}
.pd-rq-guard{position:fixed;top:0;left:0;width:1px;height:0;padding:0;overflow:hidden;outline:none}
html.pd-rq-lock{overflow:hidden}
html.pd-rq-lock.pd-rq-gutter{scrollbar-gutter:stable}
@media (max-width:480px){form.pd-rq-open{padding:20px 16px 16px!important}.pd-rq-title{font-size:18px;line-height:1.3}.pd-rq-close{top:-8px;margin:-8px -4px -36px auto}.pd-rq-foot{bottom:-16px!important;margin:0 -16px!important;padding:12px 16px 16px!important}.pd-rq-foot:last-child{margin-bottom:-16px!important}form.pd-rq-open.pd-rq-row .pd-rq-foot{flex-basis:calc(100% + 32px)!important}}
@keyframes pd-rq-fade{from{opacity:0}to{opacity:1}}
@keyframes pd-rq-rise{from{opacity:0;translate:0 8px}to{opacity:1;translate:0 0}}
@media (prefers-reduced-motion:reduce){.pd-rq-veil,form.pd-rq-open,.pd-rq-close{animation:none!important;transition:none!important}}
@media print{.pd-rq-veil{display:none!important}}
`;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Open {
  readonly form: HTMLFormElement;
  readonly opener: HTMLElement;
  /** Метка на месте формы: туда форма возвращается после закрытия. */
  readonly mark: Comment;
  readonly veil: HTMLDivElement;
  readonly title: HTMLParagraphElement;
  readonly close: HTMLButtonElement;
  /** Стражи до и после формы: Tab от body не уходит из документа. */
  readonly guards: readonly [HTMLDivElement, HTMLDivElement];
  /** Закреплённый низ окна с кнопкой отправки (Р-1034). */
  readonly foot: Foot | null;
  /** Следит за появлением ошибки отправки под кнопкой. */
  readonly watch: MutationObserver;
}

interface Foot {
  readonly el: HTMLElement;
  /** Обёртка, созданная окном вокруг кнопки — прямого потомка формы. */
  readonly wrap: boolean;
}

/**
 * Низ окна: прямой потомок формы, содержащий кнопку отправки. Кнопка —
 * сама прямой потомок формы: на время окна её обёртывает подложка.
 */
function pinFoot(form: HTMLFormElement): Foot | null {
  const submit = form.querySelector<HTMLElement>('[type="submit"]');
  if (submit === null) return null;
  let el: HTMLElement = submit;
  while (el.parentElement !== form) {
    if (el.parentElement === null) return null;
    el = el.parentElement;
  }
  const wrap = el === submit;
  if (wrap) {
    const div = document.createElement('div');
    submit.replaceWith(div);
    div.append(submit);
    el = div;
  }
  el.classList.add('pd-rq-foot');
  return { el, wrap };
}

/** Низ окна возвращается к виду страницы; обёртка снимается. */
function unpinFoot(foot: Foot | null): void {
  if (foot === null) return;
  foot.el.classList.remove('pd-rq-foot');
  if (foot.wrap && foot.el.firstElementChild !== null) foot.el.replaceWith(foot.el.firstElementChild);
}

/** Видимые элементы окна, до которых доходит Tab: ловушка поля-приманки не трогает. */
function focusables(form: HTMLFormElement): HTMLElement[] {
  return [...form.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.tabIndex !== -1 && el.getClientRects().length > 0,
  );
}

/**
 * Просьба открыть окно заявки не щелчком по ссылке (Р-1056): кнопка
 * «Связаться» на странице без формы переходит на главную и, когда форма
 * появилась, присылает это событие; `detail.opener` — куда вернуть фокус.
 */
export const REQUEST_OPEN_EVENT = 'pd-rq-open-form';

export default function RequestDialog() {
  useEffect(() => {
    let open: Open | null = null;

    const shut = (returnFocus: boolean) => {
      if (open === null) return;
      const { form, opener, mark, veil, title, close, guards, foot, watch } = open;
      open = null;
      watch.disconnect();
      unpinFoot(foot);
      mark.replaceWith(form);
      form.classList.remove('pd-rq-open', 'pd-rq-row');
      form.style.removeProperty('scroll-padding-bottom');
      form.removeAttribute('role');
      form.removeAttribute('aria-modal');
      form.removeAttribute('aria-labelledby');
      title.remove();
      close.remove();
      veil.remove();
      for (const guard of guards) guard.remove();
      document.documentElement.classList.remove('pd-rq-lock', 'pd-rq-gutter');
      document.removeEventListener('keydown', onKey, true);
      if (returnFocus) opener.focus({ preventScroll: true });
    };

    const onKey = (event: KeyboardEvent) => {
      if (open === null) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        shut(true);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables(open.form);
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      // Фокус на body: элемент окна, где он стоял, заменён (вкладка
      // «почта/телефон» при переключении рисуется новой кнопкой, Р-509) или
      // выключен (кнопка отправки на время запроса), либо щелчок пришёлся
      // по тексту. Браузер помнит это место и ведёт Tab от него — к соседу
      // внутри окна. Шаг не перехватывается, а проверяется после: если
      // фокус оказался вне окна, он возвращается в окно. За край формы
      // Tab попадает на стража и тоже возвращается (Р-512).
      if (active === null || active === document.body) {
        const current = open;
        const back = event.shiftKey;
        window.setTimeout(() => {
          if (open !== current) return;
          const now = document.activeElement;
          if (now !== null && now !== document.body && current.form.contains(now)) return;
          const items = focusables(current.form);
          (back ? items[items.length - 1] : items[0])?.focus();
        }, 0);
        return;
      }
      if (event.shiftKey && (active === first || !open.form.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !open.form.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    const show = (form: HTMLFormElement, opener: HTMLElement) => {
      if (open !== null) return;
      const section = form.closest('section');
      const heading =
        section?.dataset.pdRqTitle?.trim() ||
        section?.querySelector('h2')?.textContent?.trim() ||
        'Оставить заявку';

      const veil = document.createElement('div');
      veil.className = 'pd-rq-veil';
      // Второй клик двойного по кнопке шапки попадает уже в подложку:
      // повторные клики серии окно не закрывают (Р-509).
      veil.addEventListener('click', (event) => {
        if (event.detail > 1) return;
        shut(true);
      });

      const title = document.createElement('p');
      title.className = 'pd-rq-title';
      title.id = 'pd-rq-title';
      title.textContent = heading;

      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'pd-rq-close';
      close.setAttribute('aria-label', 'Закрыть окно заявки');
      close.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      close.addEventListener('click', () => shut(true));

      // Стражи по краям формы. Tab от body с места последнего элемента
      // формы (выключенная на время отправки кнопка, текст плашки ошибки)
      // уходил бы из документа в интерфейс браузера — форма последняя на
      // странице. Страж ловит этот шаг и переводит фокус на другой край
      // окна (Р-512). Обычный Tab до стражей не доходит: его перехватывает
      // onKey на первом и последнем элементе.
      const guard = (edge: 'start' | 'end') => {
        const el = document.createElement('div');
        el.tabIndex = 0;
        el.className = 'pd-rq-guard';
        el.dataset.edge = edge;
        el.addEventListener('focus', () => {
          if (open === null) return;
          const items = focusables(open.form);
          (edge === 'end' ? items[0] : items[items.length - 1])?.focus();
        });
        return el;
      };
      const guards = [guard('start'), guard('end')] as const;

      // Форма на время окна переносится к концу страницы: раздел заявки
      // внизу ещё не проявился при прокрутке (прозрачен и сдвинут), а
      // предок со сдвигом делает «fixed» относительным себе, а не экрану.
      // На её месте остаётся метка, по ней форма возвращается обратно.
      const mark = document.createComment('pd-rq');
      form.replaceWith(mark);
      form.prepend(title);
      form.prepend(close);
      form.classList.add('pd-rq-open');
      const foot = pinFoot(form);
      form.setAttribute('role', 'dialog');
      form.setAttribute('aria-modal', 'true');
      form.setAttribute('aria-labelledby', title.id);
      document.body.append(veil, guards[0], form, guards[1]);
      // Форма в строку с переносом (главная): низ окна занимает строку целиком.
      const shape = getComputedStyle(form);
      form.classList.toggle('pd-rq-row', shape.display.endsWith('flex') && shape.flexDirection.startsWith('row'));
      // Крестик стоит в потоке перед заголовком: зазор формы между ними
      // снимается, заголовок остаётся на прежнем месте (Р-511).
      const gap = parseFloat(getComputedStyle(form).rowGap) || 0;
      if (gap > 0) title.style.marginTop = `-${gap}px`;
      // Место полосы прокрутки держится, только если полоса занимает место:
      // у накладных полос (телефон, macOS) запас дал бы сдвиг в другую сторону.
      const root = document.documentElement;
      root.classList.toggle('pd-rq-gutter', window.innerWidth > root.clientWidth);
      root.classList.add('pd-rq-lock');
      // Поле, к которому перешёл Tab, не встаёт под закреплённую кнопку.
      if (foot !== null) form.style.setProperty('scroll-padding-bottom', `${Math.ceil(foot.el.getBoundingClientRect().height)}px`);
      // Ошибка отправки появляется под кнопкой: окно прокручивается к ней.
      // Остальные перерисовки формы (вкладка «почта/телефон») окно не двигают.
      const watch = new MutationObserver((records) => {
        const alert = form.querySelector('[role="alert"]');
        if (alert === null) return;
        const touched = records.some(
          (r) => alert.contains(r.target) || [...r.addedNodes].some((n) => n.contains(alert)),
        );
        if (touched) alert.scrollIntoView({ block: 'nearest' });
      });
      watch.observe(form, { childList: true, subtree: true, characterData: true });
      open = { form, opener, mark, veil, title, close, guards, foot, watch };
      document.addEventListener('keydown', onKey, true);

      const first = focusables(form).find((el) => el !== close);
      (first ?? close).focus({ preventScroll: true });
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href="#request"]');
      // Кнопка шапки, её копия в закреплённой полосе (Р-609) и ссылки с
      // меткой data-pd-rq (Р-1034).
      if (!(link instanceof HTMLElement)) return;
      if (link.closest('header, .pd-stick') === null && !link.hasAttribute('data-pd-rq')) return;
      const form = document.querySelector<HTMLFormElement>('#request form');
      if (form === null) return;
      event.preventDefault();
      show(form, link);
    };

    // Заявка ушла — окно закрывается, благодарность встаёт поверх страницы.
    // Благодарность по закрытии вернёт фокус на кнопку шапки, открывшую
    // окно, а не на кнопку формы внизу страницы (Р-510). Слушатель с
    // перехватом: срабатывает раньше благодарности.
    const onSent = (event: Event) => {
      const detail = (event as CustomEvent<{ form?: unknown; returnTo?: unknown } | null>).detail;
      if (open === null || detail?.form !== open.form) return;
      detail.returnTo = open.opener;
      shut(false);
    };

    const onAsk = (event: Event) => {
      if (open !== null) return;
      const form = document.querySelector<HTMLFormElement>('#request form');
      if (form === null) return;
      const opener = (event as CustomEvent<{ opener?: unknown } | null>).detail?.opener;
      show(form, opener instanceof HTMLElement && opener.isConnected ? opener : document.body);
    };

    document.addEventListener('click', onClick, true);
    window.addEventListener(LEAD_SENT_EVENT, onSent, true);
    window.addEventListener(REQUEST_OPEN_EVENT, onAsk);
    return () => {
      shut(false);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener(LEAD_SENT_EVENT, onSent, true);
      window.removeEventListener(REQUEST_OPEN_EVENT, onAsk);
    };
  }, []);

  // Закреплённая шапка длинных страниц — вторая точка входа в то же окно (Р-609).
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <StickyBar />
    </>
  );
}
