import type { ReactNode } from 'react';

import type { Actor } from '../../lib/cabinet/access.ts';
import { BUTTON_QUIET, CONTAINER, GUTTER, MONO, SANS, SERIF } from './tokens.ts';
import { activeItem, navFor, phoneTabs, type NavItem } from '../../lib/cabinet/nav.ts';
import HashScroll from './HashScroll';

/**
 * Каркас раздела: шапка с вордмарком и навигацией, рабочая область, подвал
 * со ссылками на оферту и политику. Реквизитов общества в подвале кабинета
 * нет: они стоят в подвале сайта. Повторяет строение страниц сайта, поэтому
 * переход с сайта в кабинет не читается как переход в другой продукт.
 */

const ROLE_LABEL: Record<Actor['role'], string> = {
  CLIENT: 'Клиент',
  EXPERT: 'Куратор',
  MANAGER: 'Менеджер',
  HEAD: 'Руководитель',
};

/**
 * Логотип — тот же, что в шапке сайта: `PRO` акцентным синим, `DISSER`
 * основным цветом текста, Literata 600, кегль 21. Кабинет раньше показывал
 * его наоборот, и раздел читался как чужой продукт под похожим именем.
 * Написание логотипа задаётся макетами сайта (`design/*.dc.html`,
 * блок `.sp-logo`); здесь оно повторено, а не придумано заново.
 */
function Wordmark() {
  return (
    <a
      href="/"
      className="cab-wordmark"
      aria-label="ProDisser — на главную"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 44,
        flex: '0 0 auto',
        padding: '6px 10px',
        margin: '0 -10px',
        borderRadius: 10,
        fontFamily: SERIF,
        fontSize: 23,
        lineHeight: 1.24,
        fontWeight: 600,
        letterSpacing: '.005em',
        textDecoration: 'none',
      }}
    >
      <span style={{ color: 'var(--pd-accent)' }}>PRO</span>
      <span style={{ color: 'var(--pd-ink)' }}>DISSER</span>
    </a>
  );
}


export { navFor, activeItem };
export type { NavItem };

export default async function Shell({
  actor,
  current,
  center = false,
  board = false,
  listHref,
  children,
}: {
  actor: Actor | null;
  current?: string;
  /**
   * Куда ведёт пункт перечня работ. С карточки единственной работы клиента
   * «Мои работы» вели на неё же (Т-09, Р-311): отсюда — на перечень с
   * отбором «Все» (улучшение УК-20, решение Р-380). Состав меню прежний.
   */
  listHref?: string;
  /**
   * Содержимое стоит по центру оставшейся высоты. Нужно экрану входа: там
   * одна форма, и прижатая к верху она читается обрывком страницы. Обычные
   * экраны длиннее окна, и центрировать в них нечего (решение Р-166).
   */
  center?: boolean;
  /**
   * Панель: готовность, план, материалы и переписка стоят рядом, а не
   * лентой (решение Р-169).
   *
   * Прежде панель занимала ровно окно и не прокручивалась вовсе. При окне
   * ниже девятисот пикселей это ужимало колонки до нечитаемого — тело
   * переписки выходило в тридцать два пикселя, полторы строки плана, — а
   * форма отправки выдавливалась из карточки и налезала на свёртку под
   * ней. Теперь высота колонки ограничена сверху, но не снизу: короткое
   * содержимое видно целиком, длинное прокручивается внутри, а страница
   * получает небольшую прокрутку (решение Р-180).
   *
   * Отступы `clamp` рассчитаны на страницу-ленту, где под последним блоком
   * нужен воздух; панели столько не нужно, и на ней отступы ровнее.
   */
  board?: boolean;
  children: ReactNode;
}) {
  // Пункты меню — без чисел (замечание владельца 13.10.2026, решение
  // Р-573): число у «Сводки» (Р-342) и у «Рекомендаций» (Р-350) меняло
  // ширину пункта, и строка меню сдвигалась. Числа остались на самих
  // экранах: «Требует внимания» на «Сводке», «Ждут решения» в
  // «Рекомендациях».
  const items = actor === null ? [] : navFor(actor);
  const active = activeItem(items, current ?? '');
  const tabs = phoneTabs(items);
  const hrefOf = (item: NavItem) => (item.href === '/cabinet/projects' && listHref !== undefined ? listHref : item.href);
  // Мягкий перенос — чтобы самое длинное слово меню не выталкивало соседей на 320 px.
  const tab = (item: NavItem) => (
    <a key={item.href} href={hrefOf(item)} aria-current={item.href === active ? 'page' : undefined}>
      {item.label.replace('Вознаграждение', 'Вознаграж\u00adдение')}
    </a>
  );
  return (
    <>
      <a className="pd-skip" href="#main">
        Перейти к содержанию
      </a>

      <header
        style={{
          background: 'var(--pd-ink-inverse)',
          borderBottom: '1px solid var(--pd-border)',
        }}
      >
        {/* До 480 px шапка сжата классами `cab-head`, `cab-exit`, `cab-role`
            (Р-25, Р-33): «Выйти» — в строке вордмарка справа, отступы
            12 px, меню — у нижнего края (Р-1078); состав, порядок и подписи
            меню прежние. Подпись роли на телефоне не выводится; высота формы
            не задана, и «Выйти» при крупном шрифте не срезается
            (задача ВК-К09, решение Р-754). */}
        <div
          className="cab-pad cab-head"
          style={{
            boxSizing: 'border-box',
            maxWidth: CONTAINER,
            margin: '0 auto',
            padding: `24px ${GUTTER}px`,
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            flexWrap: 'wrap',
          }}
        >
          <Wordmark />

          {items.length === 0 ? null : (
            <nav className="cab-nav" aria-label="Разделы кабинета">
              <ul
                style={{
                  display: 'flex',
                  gap: 20,
                  margin: 0,
                  padding: 0,
                  listStyle: 'none',
                  flexWrap: 'wrap',
                }}
              >
                {items.map((item) => (
                  <li key={item.href}>
                    <a
                      href={hrefOf(item)}
                      aria-current={item.href === active ? 'page' : undefined}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 44,
                        fontFamily: SANS,
                        fontSize: 15,
                      }}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {actor === null ? null : (
            <form
              action="/cabinet/exit"
              method="post"
              className="cab-exit"
              style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}
            >
              <span
                className="cab-role"
                style={{
                  fontFamily: MONO,
                  fontSize: 12,
                  letterSpacing: '.06em',
                  textTransform: 'uppercase',
                  color: 'var(--pd-ink-muted)',
                }}
              >
                {ROLE_LABEL[actor.role]}
              </span>
              <button type="submit" className="cab-btn cab-btn-quiet" style={BUTTON_QUIET}>
                Выйти
              </button>
            </form>
          )}
        </div>
      </header>

      {/* До 480 px меню — строкой у нижнего края, под большим пальцем;
          меню шапки там скрыто, поэтому область навигации на экране одна.
          «Ещё» — свёртка браузера, без клиентского кода (Р-1078). */}
      {items.length === 0 ? null : (
        <nav className="cab-tabbar" aria-label="Разделы кабинета">
          {tabs.main.map(tab)}
          {tabs.more.length === 0 ? null : (
            <details>
              <summary className={tabs.more.some((item) => item.href === active) ? 'cab-tab-on' : undefined}>Ещё</summary>
              <div>{tabs.more.map(tab)}</div>
            </details>
          )}
        </nav>
      )}

      <main
        id="main"
        className={board ? 'cab-pad cab-board-main' : 'cab-pad'}
        style={{
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: CONTAINER,
          margin: '0 auto',
          padding: board
            ? `24px ${GUTTER}px 40px`
            : `clamp(32px,4vw,56px) ${GUTTER}px clamp(72px,7vw,112px)`,
          ...(center
            ? { display: 'flex', alignItems: 'center', justifyContent: 'center' }
            : {}),
          ...(board ? { display: 'flex', flexDirection: 'column' } : {}),
        }}
      >
        {children}
      </main>

      <footer
        style={{
          borderTop: '1px solid var(--pd-border)',
          background: 'var(--pd-ink-inverse)',
        }}
      >
        <div
          className="cab-pad"
          style={{
            boxSizing: 'border-box',
            maxWidth: CONTAINER,
            margin: '0 auto',
            // Ссылки подвала набраны целью в 44 px (правило Р-57): прежде
            // они были строкой в пятнадцать пикселей, и отступы подвала
            // уменьшены на ту же величину (решение Р-209).
            padding: `10px ${GUTTER}px`,
            display: 'flex',
            gap: 20,
            flexWrap: 'wrap',
            fontFamily: SANS,
            fontSize: 13,
            color: 'var(--pd-ink-muted)',
          }}
        >
          {/* Реквизиты общества стоят в подвале сайта, где они и требуются
              законом. В закрытом разделе человек уже знает, с кем работает,
              и строка занимает место без пользы. */}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 20 }}>
            <a className="cab-mark" href="/offer">
              Оферта
            </a>
            <a className="cab-mark" href="/privacy">
              Политика обработки данных
            </a>
          </span>
        </div>
      </footer>
      {/* Якорь адреса — после прихода экрана потоком (решение Р-697). */}
      <HashScroll />
    </>
  );
}
