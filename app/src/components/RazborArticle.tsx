import type { Razbor, RazborGroup } from '../../content/razbory.generated';
import { RAZBORY } from '../../content/razbory.generated';
import { siteUrl } from '../lib/site-url';

/** Направление статьи: название и страница, на которой стоит форма заявки (Р-1100). */
export const RAZBOR_GROUPS: Record<RazborGroup, { label: string; href: string }> = {
  postgrad: { label: 'Аспирантам', href: '/main' },
  students: { label: 'Студентам', href: '/students' },
  business: { label: 'Компаниям', href: '/business' },
};

const CRUMB = { display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'var(--pd-ink-muted)' } as const;

/** Текст статьи «Разборов». Серверный модуль: в сценарий страницы тексты не попадают. */
export default function RazborArticle({ article }: { article: Razbor }) {
  const group = RAZBOR_GROUPS[article.group];
  const [before, marked, after] = article.h1;
  const related = article.related.map((slug) => RAZBORY.find((a) => a.slug === slug)!);

  return (
    <>
      <nav aria-label="Навигационная цепочка" style={{ margin: '0 0 12px' }}>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 10px', fontSize: 13, lineHeight: 1.5, color: 'var(--pd-ink-muted)' }}>
          <li><a href="/" style={CRUMB}>Главная</a></li>
          <li aria-hidden="true">/</li>
          <li><a href="/razbory" style={CRUMB}>Разборы</a></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" style={{ color: 'var(--pd-ink-secondary)' }}>{article.title}</li>
        </ol>
      </nav>
      <div className="rz-art">
        <article className="rz-main">
          <h1>{before}<mark><span>{marked}</span></mark>{after}</h1>
          <p className="rz-meta">{group.label}. Чтение: около {article.minutes}{'\u00a0'}{article.minutes < 5 ? 'минуты' : 'минут'}</p>
          <img className="rz-cover" src={`/assets/razbory/${article.slug}.webp`} alt="" width={1200} height={368} decoding="async" />
          {/* Разметку собирает scripts/razbory.mjs из наших текстов; знаки «<» и «&» в них экранированы. */}
          <div className="rz-body" dangerouslySetInnerHTML={{ __html: article.html }} />
          <div className="rz-cta">
            <h2>{article.cta.title}</h2>
            <p>{article.cta.text}</p>
            <a className="rz-btn" href={`${group.href}#request`}>Оставить заявку</a>
          </div>
          <p className="rz-src">На чём основано: {article.sources}</p>
        </article>
        <aside className="rz-aside" aria-label="Смотрите также">
          <h2>По этой теме</h2>
          <ul role="list">{article.services.map(({ label, href }) => <li key={href}><a href={href}>{label}</a></li>)}</ul>
          <h2>Другие разборы</h2>
          <ul role="list">{related.map(({ slug, title }) => <li key={slug}><a href={`/razbory/${slug}`}>{title}</a></li>)}</ul>
        </aside>
      </div>
    </>
  );
}

/** Разметка Article для поиска. Автора-человека в ней нет: статьи выходят без подписи (решение владельца 01.01.2027). */
export function RazborSchema({ article }: { article: Razbor }) {
  const url = siteUrl();
  if (!url || process.env.NEXT_PUBLIC_PREVIEW === '1') return null;
  const org = { '@type': 'Organization', name: 'ProDisser', url: `${url}/` };
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title.replace(/\u00a0/gu, ' '),
    description: article.desc,
    image: `${url}/assets/razbory/${article.slug}.webp`,
    datePublished: article.published,
    dateModified: article.modified,
    inLanguage: 'ru',
    mainEntityOfPage: `${url}/razbory/${article.slug}`,
    author: org,
    publisher: org,
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</gu, '\\u003c') }} />;
}
