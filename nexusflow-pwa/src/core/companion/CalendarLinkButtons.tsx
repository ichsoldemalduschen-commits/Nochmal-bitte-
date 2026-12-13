import React from 'react';
import { CalendarPlus } from 'lucide-react';
import { CalendarLink } from '../../types';

interface CalendarLinkButtonsProps {
  links?: CalendarLink[];
  onOpened: () => void;
}

/** Fertig ausgefüllte Termine. Ein Tipp öffnet den Kalender, dort nur noch auf Speichern tippen. */
export const CalendarLinkButtons: React.FC<CalendarLinkButtonsProps> = ({ links, onOpened }) =>
  !links?.length ? null : (
    <div className="space-y-1.5 pt-1.5">
      {links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noreferrer"
          data-testid="calendar-link"
          onClick={(e) => {
            e.stopPropagation();
            onOpened();
          }}
          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#163A44] border border-[#3B8B9E]/60 text-[#F1F5F9] text-xs font-semibold flex items-center gap-2 active:scale-[0.98] transition"
        >
          <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">In den Kalender: {link.title}</span>
        </a>
      ))}
    </div>
  );
