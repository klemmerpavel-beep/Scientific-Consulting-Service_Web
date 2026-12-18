import type { Metadata, Viewport } from 'next';
import { siteUrl } from '../lib/site-url';
import localFont from 'next/font/local';
import './globals.css';
import SiteMotion from '../components/SiteMotion';
import Metrika from '../components/Metrika';
import QuestionButton from '../components/QuestionButton';
import LeadThanks from '../components/LeadThanks';
import RequestDialog from '../components/RequestDialog';

// Шрифты лежат в репозитории (`src/fonts/`, лицензия OFL рядом) и
// отдаются с нашего же домена: внешних запросов нет ни со страниц, ни у
// сборки. Прежде они забирались с Google Fonts при каждой сборке, и сбой
// загрузки дважды ронял конвейер и один раз выкат (решение Р-230). Файлы
// готовит `tools/fonts-subset.py` из тех же исходников, что отдаёт Google.
//
// Имя семейства задано явно — то же, что у Google: по нему к гарнитурам
// обращаются макеты. Запасные начертания и переменные — в `globals.css`;
// next/font здесь даёт файл со свёрткой в имени и предзагрузку. По имени
// постоянные не используются: правила и предзагрузку регистрирует сам
// вызов, а присвоить его постоянной требует next/font.
//
// Антиква в заголовках, гротеск в тексте, моноширинный в лейблах
// кабинета — решение Р-52. Все три гарнитуры несут полную кириллицу: без неё
// заголовок распадается на подставленные системные глифы.
// Каждая гарнитура — два файла (решение Р-1060): ядро (латиница, кириллица,
// знак рубля) предзагружается, расширенная латиница — нет и скачивается
// браузером, только если на странице встретился такой знак. Диапазоны те
// же, что в `tools/fonts-subset.py`; тест `fonts-split` их сверяет.
// Значения записаны строками на месте: next/font принимает только литералы.
//
// Моноширинная гарнитура — только в кабинете и объявлена в его каркасе
// (`cabinet/layout.tsx`, Р-1060): на страницах сайта её нет ни в одном
// макете, а предзагрузка в корне тянула 35 КБ на каждой странице.
const literata = localFont({
  src: '../fonts/literata.woff2',
  weight: '400 600',
  declarations: [
    { prop: 'font-family', value: "'Literata'" },
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+20BD, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD, U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
    },
  ],
  display: 'swap',
  adjustFontFallback: false,
});

const literataExt = localFont({
  src: '../fonts/literata-ext.woff2',
  weight: '400 600',
  declarations: [
    { prop: 'font-family', value: "'Literata'" },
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

const inter = localFont({
  src: '../fonts/inter.woff2',
  weight: '400 700',
  declarations: [
    { prop: 'font-family', value: "'Inter'" },
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+20BD, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD, U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
    },
  ],
  display: 'swap',
  adjustFontFallback: false,
});

const interExt = localFont({
  src: '../fonts/inter-ext.woff2',
  weight: '400 700',
  declarations: [
    { prop: 'font-family', value: "'Inter'" },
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
 * Демонстрационный стенд закрыт от поисковиков. Иначе временный адрес
 * попадает в выдачу, перебивает будущий боевой и разводит посетителей
 * по двум разным сайтам. Включается переменной DEMO_STAND=1.
 */
const demoStand = process.env.NEXT_PUBLIC_DEMO_STAND === '1';

export const metadata: Metadata = {
  metadataBase: siteUrl()
    ? new URL(siteUrl() as string)
    : undefined,
  applicationName: 'ProDisser',
  authors: [{ name: 'ProDisser' }],
  // Обложка объявлена в каждой странице, а не здесь: Next заменяет
  // родительский блок openGraph целиком, и картинка из макета отсюда до
  // страниц не доходила бы. Описатель — `components/og-cover.ts`.
  openGraph: { siteName: 'ProDisser', locale: 'ru_RU', type: 'website' },
  twitter: { card: 'summary_large_image' },
  robots: demoStand ? { index: false, follow: false } : { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FFFFFF',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        {children}
        <SiteMotion />
        <Metrika />
        {/* Кнопка вопросов справа внизу страниц сайта: окно «Чем можем
            помочь?» по наведению (решение Р-1051). В кабинете её нет. */}
        <QuestionButton />
        {/* Благодарность за заявку — окном поверх страницы (решение Р-406). */}
        <LeadThanks />
        {/* Заявка из шапки — окном поверх страницы (решение Р-484). */}
        <RequestDialog />
      </body>
    </html>
  );
}
