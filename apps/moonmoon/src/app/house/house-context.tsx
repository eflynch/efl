import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { HouseLink } from '../../shared/links';
import { nameFromEmail, type Usernames } from '../../shared/usernames';
import type { PageSummary } from '../../shared/wiki';
import { api } from '../api';

interface HouseContextValue {
  email: string | null;
  isAdmin: boolean;
  /** Expense tracker, shared drive and so on: whichever are set up. */
  links: HouseLink[];
  /** Chosen usernames by email. null until loaded. */
  usernames: Usernames | null;
  setUsernames: (usernames: Usernames) => void;
  /** What to call someone: their username, or the start of their email. */
  who: (email: string) => string;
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
  const [usernames, setUsernames] = useState<Usernames | null>(null);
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
    // Without usernames the site still works; people just show as their email names.
    api.listUsernames().then(setUsernames, () => undefined);
    refreshPages();
  }, [refreshPages]);

  const value = useMemo(() => {
    const slugs = new Set(pages?.map((p) => p.slug));
    return {
      email,
      isAdmin,
      links,
      usernames,
      setUsernames,
      who: (address: string) => usernames?.[address.toLowerCase()] ?? nameFromEmail(address),
      pages,
      // Until the list loads, assume links are fine rather than flashing red.
      pageExists: (slug: string) => pages === null || slugs.has(slug),
      refreshPages,
      error,
    };
  }, [email, isAdmin, links, usernames, pages, refreshPages, error]);

  return <HouseContext.Provider value={value}>{children}</HouseContext.Provider>;
}

export function useHouse(): HouseContextValue {
  const ctx = useContext(HouseContext);
  if (!ctx) throw new Error('useHouse must be used inside <HouseProvider>');
  return ctx;
}
