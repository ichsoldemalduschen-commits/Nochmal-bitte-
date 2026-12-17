import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { deriveProjectColorVariants } from '../../config/brandConfig';

export const CURATED_PROJECT_COLOR_PRESETS: Array<{ hex: string; label: string }> = [
  { hex: DESIGN_TOKENS.projectPresets.patina, label: 'Patina' },
  { hex: DESIGN_TOKENS.projectPresets.pizzaBandit, label: 'Neptune-Blau' },
  { hex: '#0891B2', label: 'Ozean-Cyan' },
  { hex: '#2563EB', label: 'Kobalt-Blau' },
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: DESIGN_TOKENS.projectPresets.privat, label: 'Rauch-Violett' },
  { hex: '#C026D3', label: 'Pflaume' },
  { hex: '#E11D48', label: 'Beere' },
  { hex: DESIGN_TOKENS.projectPresets.backstube, label: 'Terrakotta' },
  { hex: '#D97706', label: 'Kupfer-Bernstein' },
  { hex: DESIGN_TOKENS.accentHoney, label: 'Honig-Gold' },
  { hex: DESIGN_TOKENS.projectPresets.olive, label: 'Oliv-Moos' },
  { hex: DESIGN_TOKENS.toggleSage, label: 'Salbei-Grün' },
  { hex: '#10B981', label: 'Smaragd' },
  { hex: DESIGN_TOKENS.projectPresets.sand, label: 'Kalk-Sand' }
];

const WHEEL_SIZE_PX = 168;
const WHEEL_RADIUS = WHEEL_SIZE_PX / 2;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hexToRgbTuple(hex: string): [number, number, number] | null {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16)
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }
  return null;
}

function hslToRgbTuple(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255)
  ];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const rgb = hexToRgbTuple(hex) || [61, 132, 168];
  const rn = rgb[0] / 255;
  const gn = rgb[1] / 255;
  const bn = rgb[2] / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

export interface ProjectColorPickerProps {
  value: string;
  projectName?: string;
  onChange: (nextHex: string) => void;
}

/**
 * Interaktiver visueller Projekt-Farbkreis (Canvas-HSL-Scheibe per Touch/Klick +
 * Helligkeitsregler + 14 kuratierte Presets + Vorschau von Akzent & Untergruppen-Ton).
 */
export const ProjectColorPicker: React.FC<ProjectColorPickerProps> = ({
  value,
  projectName = 'Projekt',
  onChange
}) => {
  const variants = useMemo(() => deriveProjectColorVariants(value), [value]);
  const initialHsl = useMemo(() => hexToHsl(variants.accent), [variants.accent]);

  const [hue, setHue] = useState<number>(initialHsl.h);
  const [sat, setSat] = useState<number>(initialHsl.s);
  const [lightness, setLightness] = useState<number>(() => clamp(initialHsl.l, 28, 76));
  const [hexDraft, setHexDraft] = useState<string>(variants.accent);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);

  // Sync interne Regler, wenn sich der gespeicherte Farbwert extern ändert (z. B. Preset/Projektwechsel)
  useEffect(() => {
    setHexDraft(variants.accent);
    const parsed = hexToHsl(variants.accent);
    setHue(parsed.h);
    setSat(parsed.s);
    setLightness(clamp(parsed.l, 28, 76));
  }, [variants.accent]);

  // Zeichne den HSL-Farbkreis für die aktuelle Helligkeit
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(WHEEL_SIZE_PX, WHEEL_SIZE_PX);
    const data = img.data;
    const radius = WHEEL_RADIUS;

    for (let y = 0; y < WHEEL_SIZE_PX; y += 1) {
      const dy = y - radius;
      for (let x = 0; x < WHEEL_SIZE_PX; x += 1) {
        const dx = x - radius;
        const dist = Math.hypot(dx, dy);
        const idx = (y * WHEEL_SIZE_PX + x) * 4;
        if (dist <= radius) {
          const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          const sPct = Math.min(100, (dist / radius) * 100);
          const [r, g, b] = hslToRgbTuple(angle, sPct, lightness);
          const edgeAlpha = dist > radius - 1.5 ? clamp((radius - dist) / 1.5, 0, 1) : 1;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = Math.round(edgeAlpha * 255);
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [lightness]);

  const emitHsl = (nextHue: number, nextSat: number, nextLight: number) => {
    const hSafe = ((nextHue % 360) + 360) % 360;
    const sSafe = clamp(nextSat, 8, 100);
    const lSafe = clamp(nextLight, 28, 76);
    const [r, g, b] = hslToRgbTuple(hSafe, sSafe, lSafe);
    const nextHex = rgbTupleToHex(r, g, b);
    setHue(Math.round(hSafe));
    setSat(Math.round(sSafe));
    setLightness(Math.round(lSafe));
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const pickAtClientPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const relX = ((clientX - rect.left) / rect.width) * WHEEL_SIZE_PX - WHEEL_RADIUS;
    const relY = ((clientY - rect.top) / rect.height) * WHEEL_SIZE_PX - WHEEL_RADIUS;
    const dist = Math.min(WHEEL_RADIUS, Math.hypot(relX, relY));
    const angle = ((Math.atan2(relY, relX) * 180) / Math.PI + 360) % 360;
    const nextSat = Math.round((dist / WHEEL_RADIUS) * 100);
    emitHsl(angle, nextSat, lightness);
  };

  const markerRad = (hue * Math.PI) / 180;
  const markerDist = (sat / 100) * (WHEEL_RADIUS - 6);
  const markerX = WHEEL_RADIUS + Math.cos(markerRad) * markerDist;
  const markerY = WHEEL_RADIUS + Math.sin(markerRad) * markerDist;

  return (
    <div data-testid="project-color-picker" className="space-y-3">
      <label className="text-xs text-[#94A3B8] font-medium flex items-center gap-1.5">
        <Palette className="w-3.5 h-3.5 text-[#3B8B9E] shrink-0" />
        <span>Projektfarbe &amp; Untergruppen-Ton:</span>
      </label>

      {/* Visueller Farbkreis + Live-Vorschau */}
      <div className="p-3 rounded-2xl bg-[#14171D] border border-white/[0.07] space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3.5">
          {/* Interaktiver HSL-Farbkreis */}
          <div className="relative shrink-0" style={{ width: WHEEL_SIZE_PX, height: WHEEL_SIZE_PX }}>
            <canvas
              ref={canvasRef}
              width={WHEEL_SIZE_PX}
              height={WHEEL_SIZE_PX}
              data-testid="project-color-wheel"
              role="slider"
              tabIndex={0}
              aria-label="Projekt-Farbkreis"
              aria-valuetext={`${variants.accent}`}
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={hue}
              onPointerDown={(e) => {
                isDraggingRef.current = true;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore capture errors in synthetic test environments
                }
                pickAtClientPoint(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!isDraggingRef.current && e.buttons === 0) return;
                pickAtClientPoint(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                isDraggingRef.current = false;
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
              }}
              onPointerCancel={() => {
                isDraggingRef.current = false;
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  emitHsl(hue + 12, sat, lightness);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  emitHsl(hue - 12, sat, lightness);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  emitHsl(hue, sat + 8, lightness);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  emitHsl(hue, sat - 8, lightness);
                }
              }}
              className="w-full h-full rounded-full cursor-crosshair touch-none select-none ring-1 ring-white/15 shadow-lg focus:outline-none focus:ring-2 focus:ring-[#3B8B9E]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg"
              style={{
                left: markerX,
                top: markerY,
                backgroundColor: variants.accent,
                boxShadow: '0 0 0 2px rgba(20, 23, 29, 0.85), 0 4px 10px rgba(0,0,0,0.6)'
              }}
            />
          </div>

          {/* Rechte Seite: Live-Vorschau (Projekt-Akzent + Untergruppen-Ton) & Hex-Eingabe */}
          <div className="w-full min-w-0 flex-1 space-y-2.5">
            <div
              data-testid="project-color-preview"
              className="relative p-3 rounded-xl bg-[#1C2028] border border-white/[0.07] overflow-hidden space-y-2"
            >
              <div
                className="absolute left-0 top-0 bottom-0 w-[3px]"
                style={{ backgroundColor: variants.accent }}
                aria-hidden="true"
              />
              <div className="pl-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-bold leading-snug truncate"
                    style={{ color: variants.readableText }}
                  >
                    {projectName || 'Projekt'}
                  </span>
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                    style={{
                      backgroundColor: variants.accent,
                      boxShadow: `0 0 10px ${variants.glow}`
                    }}
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="text-xs font-semibold px-2.5 py-0.5 rounded-md border"
                    style={{
                      backgroundColor: variants.subgroupBg,
                      borderColor: variants.subgroupBorder,
                      color: variants.subgroupText
                    }}
                  >
                    Untergruppe
                  </span>
                  <span className="text-xs tabular-nums text-[#94A3B8]">
                    {variants.accent}
                  </span>
                </div>
              </div>
            </div>

            {/* Helligkeitsregler */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>Helligkeit</span>
                <span className="tabular-nums">{lightness} %</span>
              </div>
              <input
                type="range"
                data-testid="project-color-lightness"
                aria-label="Farbhelligkeit"
                min={28}
                max={76}
                value={lightness}
                onChange={(e) => emitHsl(hue, sat, Number(e.target.value))}
                className="w-full min-h-[44px] accent-[#3B8B9E] cursor-pointer"
              />
            </div>

            {/* Optionale direkte Hex-Anzeige / Feineingabe */}
            <div className="flex items-center gap-2">
              <span
                className="w-9 h-9 rounded-xl border border-white/20 shrink-0"
                style={{ backgroundColor: variants.accent }}
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="project-color-hex-input"
                aria-label="Projektfarbe als Hex-Code"
                value={hexDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setHexDraft(raw);
                  const clean = raw.trim();
                  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) {
                    onChange(deriveProjectColorVariants(clean).accent);
                  }
                }}
                onBlur={() => setHexDraft(variants.accent)}
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs tabular-nums bg-[#1C2028] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>
          </div>
        </div>

        {/* Kompakte Reihe kuratierter Schnell-Farben (14 harmonische 1-Tipp-Farbtöne) */}
        <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
          <div className="text-xs text-[#94A3B8] font-medium">
            Schnellauswahl ({CURATED_PROJECT_COLOR_PRESETS.length} Farbtöne):
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {CURATED_PROJECT_COLOR_PRESETS.map((c) => {
              const presetHex = deriveProjectColorVariants(c.hex).accent;
              const isSelected = presetHex === variants.accent;
              return (
                <button
                  type="button"
                  key={c.hex}
                  data-testid={`project-color-preset-${presetHex}`}
                  onClick={() => {
                    setHexDraft(presetHex);
                    onChange(presetHex);
                  }}
                  aria-pressed={isSelected}
                  title={`${c.label} ${presetHex}`}
                  aria-label={`${c.label} ${presetHex}`}
                  className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center border transition active:scale-95 cursor-pointer ${
                    isSelected
                      ? 'bg-[#163A44] border-[#3B8B9E] ring-1 ring-[#3B8B9E]'
                      : 'bg-[#1C2028] border-white/10 hover:border-white/25'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full border border-white/30 flex items-center justify-center"
                    style={{ backgroundColor: presetHex }}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
