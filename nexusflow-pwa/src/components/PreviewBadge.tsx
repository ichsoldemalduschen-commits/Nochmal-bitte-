import React from 'react';

/** Dauerhaftes Kennzeichen der Vorschau-App, damit sie nicht mit der echten verwechselt wird. */
export const PreviewBadge: React.FC = () => (
  <div
    data-testid="preview-badge"
    className="fixed left-1/2 -translate-x-1/2 top-[env(safe-area-inset-top)] z-[100] pointer-events-none px-3 py-0.5 rounded-b-xl bg-[#E5A93C] text-[#14171D] text-xs font-bold whitespace-nowrap"
  >
    Vorschau · Testdaten
  </div>
);
