import { useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { Link } from 'react-router-dom';
import remarkGfm from 'remark-gfm';

import { useHouse } from '../house/house-context';
import { expandWikiLinks, slugFromHref } from './wiki-links';

const REMARK_PLUGINS = [remarkGfm];

export function Markdown({ source }: { source: string }) {
  const { pageExists } = useHouse();
  const expanded = useMemo(() => expandWikiLinks(source), [source]);

  const components = useMemo<Components>(
    () => ({
      a: ({ href, children }) => {
        const slug = slugFromHref(href);
        if (slug) {
          const exists = pageExists(slug);
          return (
            <Link
              to={exists ? `/house/wiki/${slug}` : `/house/wiki/${slug}/edit`}
              className={exists ? undefined : 'missing'}
              title={exists ? undefined : 'This page doesn’t exist yet. Click to create it.'}
            >
              {children}
            </Link>
          );
        }
        if (href?.startsWith('/')) return <Link to={href}>{children}</Link>;
        return (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      },
    }),
    [pageExists],
  );

  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components}>
        {expanded}
      </ReactMarkdown>
    </div>
  );
}
