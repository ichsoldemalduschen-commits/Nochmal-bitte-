import React, { useEffect, useRef, useState } from 'react';
import { isMotionReduced, MOTION_OUT_MS } from '../services/motion';

interface ModalPresenceProps {
  open: boolean;
  children?: React.ReactNode;
}

/**
 * Lässt ein Fenster beim Schließen weich ausblenden, statt es sofort zu entfernen.
 * Der Zustand der App (und damit die Zurück-Taste) ist sofort umgestellt. Während des
 * Ausblendens steht nur noch das letzte Bild da, es nimmt keine Tipps mehr an.
 */
export const ModalPresence: React.FC<ModalPresenceProps> = ({ open, children }) => {
  const [phase, setPhase] = useState<'open' | 'closing' | 'closed'>(open ? 'open' : 'closed');
  const lastOpenRef = useRef<React.ReactNode>(null);

  if (open && phase !== 'open') setPhase('open');
  if (!open && phase === 'open') setPhase(isMotionReduced() ? 'closed' : 'closing');

  useEffect(() => {
    if (open) lastOpenRef.current = children;
  });

  useEffect(() => {
    if (phase !== 'closing') return undefined;
    const timer = window.setTimeout(() => setPhase('closed'), MOTION_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (!open && phase === 'closed') return null;

  const closing = !open;
  return (
    <div
      data-modal={closing ? 'closing' : 'open'}
      style={{ display: 'contents' }}
      // React 18 kennt `inert` noch nicht als Eigenschaft
      {...(closing ? { inert: '', 'aria-hidden': true } : {})}
    >
      {closing ? lastOpenRef.current : children}
    </div>
  );
};
