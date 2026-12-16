/**
 * Zentrale Design-DNA Tokens (Single Source of Truth) für BANDIT.OS / NexusFlow PWA.
 * Verbindliche 5-Farben-Design-Charta (Paket 2):
 * 1. Bühne & Tiefe (Schiefer-Anthrazit): #14171D / #1C2028 / #252A34
 * 2. System-Struktur (Montana BLACK, BLK 6170 Neptune): #013C4A / #163A44 / #3B8B9E
 * 3. Begleiter = KI (nur hier, auch der Punkt an KI-geänderten Einträgen): #14B8A6 / #2DD4BF
 * 4. Projektfarbe: Individuell pro Projekt (über ProjectColorPicker / resolveProjectThemeColors)
 * 5. Gewohnte Semantik: Salbei-Grün (#2E9E6B / #34D399), Signal-Rot (#EF4444), Honig-Gold (#E5A93C)
 */
export const DESIGN_TOKENS = {
  // 1. Bühne & Tiefe (Schiefer-Anthrazit)
  canvas: '#14171D',
  surface: '#1C2028',
  surfaceElevated: '#252A34',
  borderSubtle: 'rgba(255, 255, 255, 0.07)',
  textPrimary: '#F1F5F9',
  textSecondary: '#CBD5E1',
  textMeta: '#94A3B8',

  // 2. System-Struktur (Basis = Herstellerwert von Montana BLACK, BLK 6170 Neptune)
  neptune: {
    base: '#013C4A',
    surface: '#163A44',
    highlight: '#3B8B9E',
    border: '#3B8B9E'
  },

  // Schwebende Meldungen: Neptune, etwas heller, schmaler als Karten und mit Schatten,
  // damit man sofort sieht, dass sie über allem liegen
  notice: {
    background: '#0B5566',
    border: 'rgba(126, 231, 214, 0.35)',
    text: '#F1F5F9',
    meta: '#C5E4EA',
    check: '#7EE7D6',
    shadow: '0 14px 36px rgba(0, 0, 0, 0.75)'
  },

  // 3. Exklusives Begleiter-Petrol (ausschließlich KI, Sechseck-Kern/Mikrofon/Schimmer, Vorarbeiter)
  companionPetrol: '#14B8A6',
  companionHighlight: '#2DD4BF',

  // 5. Gewohnte Semantik
  toggleSage: '#2E9E6B',
  toggleSageLight: '#34D399',
  toggleOff: '#2C3340',
  signalRed: '#EF4444',
  accentHoney: '#E5A93C',

  // 4. Kuratierte Projekt-Presets (Standard-Auswahl)
  projectPresets: {
    pizzaBandit: '#3D84A8',
    /** Montana BLACK „Patina“ (BLK 6330): kräftig für Knöpfe, hell als Akzent */
    patina: '#4E9C8A',
    patinaMint: '#BFE0D7',
    backstube: '#D96B43',
    privat: '#8B7EC8',
    olive: '#7C9062',
    sand: '#C4B89B'
  },

  /** Früher Standardfarbe von Projekten, heute der KI vorbehalten */
  retiredProjectAccents: ['#14B8A6', '#0D9488', '#0A9396'] as string[],

  minTouchPx: 44,
  minFontPx: 12
} as const;
