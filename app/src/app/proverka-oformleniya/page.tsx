import type { Metadata } from 'next';
import Page from '../../components/pages/CheckPage';
import { meta } from '../../components/pages/CheckPage.meta';
import { OG_COVER, OG_SITE } from '../../components/og-cover';
import OrgSchema from '../../components/OrgSchema';

/**
 * Проверка оформления файла .docx по ГОСТ 7.32-2017 и ГОСТ Р 7.0.11-2011
 * (решение Р-1101). Разбор — `lib/docx-check.ts`, в браузере: выбранный файл
 * на сервер не уходит. Страница открыта поиску и стоит в карте сайта.
 */
export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  alternates: { canonical: '/proverka-oformleniya' },
  openGraph: { ...OG_SITE, title: meta.title, description: meta.description, url: '/proverka-oformleniya', images: [OG_COVER] },
};

export default function Route() {
  return (
    <>
      <Page />
      <OrgSchema />
    </>
  );
}
