import React from 'react';

/** Ladehinweis, der erst nach kurzer Wartezeit erscheint. Schnelle Wechsel bleiben dadurch ruhig. */
export const LateLoadingHint: React.FC<{ className: string }> = ({ className }) => (
  <div
    className={`${className} bandit-late flex items-center justify-center text-xs text-[#94A3B8]`}
  >
    Ansicht wird geladen…
  </div>
);
