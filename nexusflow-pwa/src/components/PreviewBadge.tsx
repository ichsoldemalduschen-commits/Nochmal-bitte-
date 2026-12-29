import React from 'react';

/**
 * Dauerhaftes Kennzeichen der Vorschau-App, damit sie nicht mit der echten verwechselt wird.
 * Tippen führt zur echten App: Android zeigt die Vorschau manchmal im Fenster der echten.
 */
export const PreviewBadge: React.FC = () => (
  <a
    href={import.meta.env.BASE_URL.replace(/vorschau\/$/, '')}
    aria-label="Vorschau. Zur echten App wechseln"
    data-testid="preview-badge"
    className="fixed left-1/2 -translate-x-1/2 top-[env(safe-area-inset-top)] z-[100] px-3 py-0.5 rounded-b-xl after:absolute after:inset-x-0 after:top-0 after:h-11 bg-[#E5A93C] text-[#14171D] text-xs font-bold whitespace-nowrap"
  >
    Vorschau · zur echten App
  </a>
);
