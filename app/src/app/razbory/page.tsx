import type { Metadata } from 'next';
import Page from '../../components/pages/RazboryPage';
import { meta } from '../../components/pages/RazboryPage.meta';
import { OG_COVER, OG_SITE } from '../../components/og-cover';
import OrgSchema from '../../components/OrgSchema';
import BreadcrumbSchema from '../../components/BreadcrumbSchema';

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
  alternates: { canonical: '/razbory' },
  openGraph: { ...OG_SITE, title: meta.title, description: meta.description, url: '/razbory', images: [OG_COVER] },
};

export default function Route() {
  return (
    <>
      <Page />
      <OrgSchema />
      <BreadcrumbSchema page="/razbory" />
    </>
  );
}
