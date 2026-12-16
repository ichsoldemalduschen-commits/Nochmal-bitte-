import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { ModalPresence } from '../../components/ModalPresence';
import { pushFloatingLayer } from '../../services/floatingLayers';

interface FloatingWindowProps {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  onClose: () => void;
  testId?: string;
  children: React.ReactNode;
}

/**
 * Schwebendes Fenster zum Anlegen: ploppt leicht federnd in der Mitte auf, der Rest wird dunkel.
 * Antippen daneben, das X, Escape und die Zurück-Taste schließen es.
 */
export const FloatingWindow: React.FC<FloatingWindowProps> = ({
  open,
  title,
  subtitle,
  icon,
  onClose,
  testId = 'floating-window',
  children
}) => {
  const layerId = `float-${useId()}`;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const release = pushFloatingLayer(layerId, () => closeRef.current());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      window.removeEventListener('keydown', onKey);
    };
  }, [open, layerId]);

  // Ans Ende der Seite gehängt, damit kein verschobener Rahmen das Fenster mitnimmt
  return createPortal(
    <ModalPresence open={open}>
      <div
        className="fixed inset-0 z-[62] bg-black/65 backdrop-blur-[3px] flex items-center justify-center p-3 bandit-overlay bandit-safe"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-testid={testId}
          className="w-full max-w-md max-h-[82vh] flex flex-col rounded-3xl bg-[#1C2028] border border-white/[0.08] shadow-2xl overflow-hidden bandit-float"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pl-4 pr-2 pt-3 pb-2 flex items-center gap-3 shrink-0">
            {icon && <span className="shrink-0">{icon}</span>}
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-[#F1F5F9] leading-tight break-words">{title}</h2>
              {subtitle && <p className="text-sm text-[#94A3B8] leading-snug break-words">{subtitle}</p>}
            </div>
            <button
              type="button"
              data-testid={`${testId}-close`}
              aria-label="Schließen"
              onClick={onClose}
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#94A3B8] hover:bg-white/5 active:scale-95 transition shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="px-4 pb-4 pt-1 overflow-y-auto space-y-3">{children}</div>
        </div>
      </div>
    </ModalPresence>,
    document.body
  );
};
