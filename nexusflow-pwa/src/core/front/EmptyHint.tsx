import React from 'react';

interface EmptyHintProps {
  testId: string;
  children: React.ReactNode;
}

/** Ruhiger Ein-Satz-Hinweis für leere Bereiche. */
export const EmptyHint: React.FC<EmptyHintProps> = ({ testId, children }) => (
  <p
    data-testid={testId}
    className="p-6 rounded-2xl bg-[#1C2028] border border-white/[0.07] text-center text-sm text-[#94A3B8] leading-relaxed"
  >
    {children}
  </p>
);
