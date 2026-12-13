import React from 'react';
import { DESIGN_TOKENS } from '../../config/designTokens';

/** Einheitlicher Punkt in der Farbe der KI für alles, was sie geändert hat. */
export const AiTouchedDot: React.FC<{ className?: string; title?: string }> = ({
  className = 'w-1.5 h-1.5',
  title
}) => (
  <span
    data-testid="ai-touched-dot"
    title={title}
    className={`rounded-full shrink-0 ${className}`}
    style={{ backgroundColor: DESIGN_TOKENS.companionPetrol }}
  />
);
