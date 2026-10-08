'use client';

import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { FINDER_COPY } from '@sync/civic/press/Finder.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { finderEntriesFor, type FinderEntry } from '@sync/civic/press/finder';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { getStoredMunicipality } from '@sync/civic/locality';
import type { Locale } from '@/lib/i18n';
import { municipalityHref } from '@/components/uikit/municipality-link';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/uikit/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from '@/components/uikit/dialog';
import styles from './Bento.module.css';

interface TownFinderProps {
  readonly locale: Locale;
  /** Where the trigger leads before the page has hydrated: every authority on the map. */
  readonly href: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** What a finder row says beside a name: a town's residents, or a council's kind. */
const metaOf = (entry: FinderEntry, locale: Locale): string | null => {
  const t = FINDER_COPY[locale];
  if (entry.kind === 'regional' || entry.kind === 'industrial') return t.kinds[entry.kind];
  return entry.population === null ? null : t.residents(countOf(entry.population, locale));
};

/** A plain click opens the finder; a click that asks for a new tab or window keeps the link's. */
const plainClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * The town finder (docs/SITE_BENTO_LIVE.md §7): the bar's search, opened
 * into every authority the site names. Typing filters by the name or by the
 * spellings residents type (`finderEntriesFor`, the reader's own town
 * first); choosing one goes to its table. It opens from its trigger or from
 * ⌘K / Ctrl+K on any page; before the page hydrates the trigger is a plain
 * link to every authority on the map.
 */
export function TownFinder({ locale, href, className, children }: TownFinderProps) {
  const t = FINDER_COPY[locale];
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [home, setHome] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen((now) => !now);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The reader's town is read as the finder opens, so a choice made since leads.
  useEffect(() => {
    if (open) setHome(getStoredMunicipality());
  }, [open]);

  const go = (path: string) => {
    setOpen(false);
    router.push(path);
  };

  return (
    <>
      <a
        href={href}
        className={className}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={(event) => {
          if (!plainClick(event)) return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </a>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPortal>
          <DialogOverlay />
          <DialogContent data-fit="task">
            <div className={styles.finderHead}>
              <DialogTitle className={styles.finderTitle}>{LEDGER_COPY[locale].findTown.label}</DialogTitle>
              <kbd className={styles.finderKey}>{t.shortcut}</kbd>
            </div>
            <DialogDescription className={styles.srOnly}>{t.description}</DialogDescription>
            <Command label={LEDGER_COPY[locale].findTown.label}>
              <CommandInput placeholder={t.placeholder} autoFocus />
              <CommandList>
                <CommandEmpty>{t.empty}</CommandEmpty>
                <CommandGroup heading={t.group}>
                  {finderEntriesFor(home).map((entry) => (
                    <CommandItem
                      key={entry.name}
                      value={entry.name}
                      keywords={[...entry.aliases]}
                      onSelect={() => go(municipalityHref(entry.name, locale))}
                    >
                      <span>{entry.name}</span>
                      <span className={styles.finderMeta}>{metaOf(entry, locale)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator alwaysRender />
                <CommandGroup forceMount>
                  <CommandItem value={t.onward} forceMount onSelect={() => go(href)}>
                    {t.onward}
                  </CommandItem>
                </CommandGroup>
              </CommandList>
            </Command>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    </>
  );
}
