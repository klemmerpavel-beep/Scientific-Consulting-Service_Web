import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

import { CABINET_CSS } from '../../components/cabinet/tokens';
import { Heading, Mono, Notice, Text } from '../../components/cabinet/ui';
import { cabinetReadiness } from '../../lib/cabinet/readiness';
import { PRACTICE_EMAIL } from '../../lib/practice-contacts';

// Моноширинная гарнитура лейблов, сроков и долей — только у кабинета
// (решение Р-1060): объявлена здесь, а не в корневом каркасе, поэтому
// предзагружается на экранах кабинета и не скачивается страницами сайта.
// Ядро и расширенная латиница — двумя файлами, как Literata и Inter в
// `app/layout.tsx`; постоянные по имени не используются, правила и
// предзагрузку регистрирует сам вызов.
const mono = localFont({
  src: '../../fonts/jetbrains-mono.woff2',
  weight: '400 600',
  declarations: [
    { prop: 'font-family', value: "'JetBrains Mono'" },
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+20BD, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD, U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
    },
  ],
  display: 'swap',
  adjustFontFallback: false,
});

const monoExt = localFont({
  src: '../../fonts/jetbrains-mono-ext.woff2',
  weight: '400 600',
  declarations: [
    { prop: 'font-family', value: "'JetBrains Mono'" },
    {
      prop: 'unicode-range',
      value:
        'U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20BC, U+20BE-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
});

/**
 * Разметка закрытого раздела. Общие правила оформления подключаются здесь
 * один раз: в каждом экране свой блок стилей означал бы десятки повторов
 * одного и того же и расхождение при первой же правке.
 *
 * Раздел закрыт от индексирования целиком: за входом лежат персональные
 * данные, а сама форма входа поисковику бесполезна.
 */
export const metadata: Metadata = {
  // Заголовок документа — у каждого экрана свой (решение Р-894): вкладка,
  // история и закладки называли экран адресом, а читалка не объявляла,
  // куда человек попал (WCAG 2.4.2). Экран задаёт название, шаблон
  // дописывает имя сервиса; запасное название — у экранов без своего
  // (сбой, «раздел готовится», «такой страницы нет»).
  title: { template: '%s — ProDisser', default: 'Личный кабинет — ProDisser' },
  robots: { index: false, follow: false },
};

export default function CabinetLayout({ children }: { children: ReactNode }) {
  // Раздел уезжает на боевой сервер вместе с сайтом, и без своих настроек
  // он падал бы пятисотой ошибкой на живом домене. Одна проверка в каркасе
  // заменяет её честной страницей (решение Р-153).
  const readiness = cabinetReadiness();

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CABINET_CSS }} />
      {readiness.ready ? children : <NotReady missing={readiness.missing} />}
    </>
  );
}

/**
 * Страница «раздел готовится».
 *
 * Посетителю — что делать дальше; имена настроек показываются только на
 * стенде разработки: на боевом сайте это подсказка о внутреннем устройстве
 * и постороннему не адресована.
 */
function NotReady({ missing }: { missing: readonly string[] }) {
  const local = process.env.NODE_ENV !== 'production';
  return (
    <main
      id="main"
      className="cab-pad"
      style={{
        boxSizing: 'border-box',
        maxWidth: 1220,
        margin: '0 auto',
        padding: 'clamp(32px,4vw,56px) 30px clamp(72px,7vw,112px)',
      }}
    >
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <Mono>Личный кабинет</Mono>
        <Heading level={1} style={{ margin: '12px 0 16px' }}>
          Раздел готовится
        </Heading>
        <Text style={{ marginBottom: 16 }}>
          Личный кабинет ещё не открыт. Ход работы по вашему сопровождению сообщит менеджер —
          напишите на <a href={`mailto:${PRACTICE_EMAIL}`}>{PRACTICE_EMAIL}</a>.
        </Text>
        {local ? (
          <Notice tone="quiet">
            Не заданы настройки: {missing.join(', ')}. Порядок — docs/DEPLOY.md.
          </Notice>
        ) : null}
      </div>
    </main>
  );
}
