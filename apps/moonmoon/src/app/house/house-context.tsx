import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { HouseLink } from '../../shared/links';
import type { PageSummary } from '../../shared/wiki';
import { api } from '../api';

interface HouseContextValue {
  email: string | null;
  isAdmin: boolean;
  /** Expense tracker, shared drive and so on: whichever are set up. */
  links: HouseLink[];
  /** All wiki pages, most recently edited first. null until loaded. */
  pages: PageSummary[] | null;
  pageExists: (slug: string) => boolean;
  refreshPages: () => Promise<void>;
  error: unknown;
}

const HouseContext = createContext<HouseContextValue | null>(null);

export function HouseProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [links, setLinks] = useState<HouseLink[]>([]);
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const refreshPages = useCallback(async () => {
    try {
      setPages(await api.listPages());
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    api.me().then((me) => {
      setEmail(me.email);
      setIsAdmin(me.isAdmin);
      setLinks(me.links);
    }, setError);
    refreshPages();
  }, [refreshPages]);

  const value = useMemo(() => {
    const slugs = new Set(pages?.map((p) => p.slug));
    return {
      email,
      isAdmin,
      links,
      pages,
      // Until the list loads, assume links are fine rather than flashing red.
      pageExists: (slug: string) => pages === null || slugs.has(slug),
      refreshPages,
      error,
    };
  }, [email, isAdmin, links, pages, refreshPages, error]);

  return <HouseContext.Provider value={value}>{children}</HouseContext.Provider>;
}

export function useHouse(): HouseContextValue {
  const ctx = useContext(HouseContext);
  if (!ctx) throw new Error('useHouse must be used inside <HouseProvider>');
  return ctx;
}
