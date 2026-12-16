import React, { useEffect, useState } from 'react';

/** Ab hier gilt die Seite als heruntergescrollt */
const COMPACT_AFTER_PX = 24;

/** Wird die Kopfzeile schmal? Sobald die Seite ein Stück nach unten gescrollt ist. */
export function useCompactOnScroll(threshold: number = COMPACT_AFTER_PX): boolean {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.scrollY > threshold);
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > threshold);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold]);
  return compact;
}

interface PageHeaderProps {
  /** Der große Titel (Heute, Werkzeuge, Einkauf …) */
  title: React.ReactNode;
  /** Links vor dem Titel, etwa ein Zurück-Pfeil oder das Projektlogo */
  leading?: React.ReactNode;
  /** Rechts: höchstens zwei, drei ruhige Symbole */
  actions?: React.ReactNode;
  titleTestId?: string;
  titleClassName?: string;
  titleAttributes?: Record<string, string>;
}

/**
 * Eine Kopfzeile für alle Seiten: oben fest, ohne Kasten. Beim Scrollen wird sie schmal
 * und bekommt einen ruhigen Hintergrund, damit der Inhalt darunter verschwindet.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  leading,
  actions,
  titleTestId,
  titleClassName = '',
  titleAttributes
}) => {
  const compact = useCompactOnScroll();
  return (
    <header
      data-testid="page-header"
      data-compact={compact ? 'true' : 'false'}
      className={`sticky top-[env(safe-area-inset-top)] z-[29] -mx-3 px-4 flex items-center justify-between gap-3 transition-[padding,background-color,border-color] duration-200 border-b ${
        compact
          ? 'py-1.5 bg-[#14171D] border-white/[0.06]'
          : 'py-1 bg-transparent border-transparent'
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        {leading}
        <h1
          data-testid={titleTestId}
          {...titleAttributes}
          className={`min-w-0 flex items-baseline gap-2 font-extrabold text-[#F1F5F9] leading-tight transition-[font-size] duration-200 ${
            compact ? 'text-xl' : 'text-[28px]'
          } ${titleClassName}`}
        >
          {title}
        </h1>
      </div>
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
    </header>
  );
};
