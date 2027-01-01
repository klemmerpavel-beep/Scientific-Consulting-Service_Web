import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RAZBORY } from '../../../../content/razbory.generated';
import Page from '../../../components/pages/RazborPage';
import RazborArticle, { RAZBOR_GROUPS, RazborSchema } from '../../../components/RazborArticle';
import { OG_COVER, OG_SITE } from '../../../components/og-cover';
import OrgSchema from '../../../components/OrgSchema';
import BreadcrumbSchema from '../../../components/BreadcrumbSchema';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => RAZBORY.map(({ slug }) => ({ slug }));

const find = async ({ params }: Props) => {
  const { slug } = await params;
  return RAZBORY.find((a) => a.slug === slug) ?? notFound();
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { slug, seo, desc } = await find(props);
  const url = `/razbory/${slug}`;
  return {
    title: seo,
    description: desc,
    alternates: { canonical: url },
    openGraph: { ...OG_SITE, title: seo, description: desc, url, images: [OG_COVER] },
  };
}

export default async function Route(props: Props) {
  const article = await find(props);
  return (
    <>
      <Page requestHref={`${RAZBOR_GROUPS[article.group].href}#request`}><RazborArticle article={article} /></Page>
      <OrgSchema />
      <RazborSchema article={article} />
      <BreadcrumbSchema trail={[
        { name: 'Главная', path: '/' }, { name: 'Разборы', path: '/razbory' },
        { name: article.title.replace(/\u00a0/gu, ' '), path: `/razbory/${article.slug}` },
      ]} />
    </>
  );
}
