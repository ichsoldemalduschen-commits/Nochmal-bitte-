import { DomainType, LifecycleType, BusinessDomain, Project } from '../types';
import { DESIGN_TOKENS } from './designTokens';

export interface BrandProjectConfig {
  id: string;
  name: string;
  subtitle: string;
  domain: DomainType;
  lifecycle: LifecycleType;
  businessDomain: BusinessDomain;
  accentColor: string;
  highlightColor: string;
  domainLabel: string;
  customLogoUrl?: string;
  routingKeywords: RegExp;
  systemPromptContext: string;
}

export interface NeutralBrandMeta {
  appName: string;
  subtitle: string;
  zentraleTitle: string;
  zentraleSubtitle: string;
  defaultProjectId: string;
  defaultProjectName: string;
  exportPrefix: string;
  companionName: string;
}

export const NEUTRAL_BRAND_META: NeutralBrandMeta = {
  appName: 'FOCUS.OS',
  subtitle: 'Sprachgeführtes externes Gedächtnis (BYOK)',
  zentraleTitle: 'FOCUS.OS Zentrale',
  zentraleSubtitle: 'Projekte, Fokus, KI, Automation & System',
  defaultProjectId: 'proj-work',
  defaultProjectName: 'Mein Projekt',
  exportPrefix: 'focusos',
  companionName: 'Begleiter'
};

export interface ActiveBrandMeta {
  appName: string;
  subtitle: string;
  zentraleTitle: string;
  zentraleSubtitle: string;
  navigationTitle: string;
  researchTitle: string;
  defaultProjectId: string;
  defaultProjectName: string;
  defaultWorkspaceId: string;
  exportPrefix: string;
  companionName: string;
}

export interface BrandConfig {
  appName: string;
  exportPrefix: string;
  companionName: string;
  defaultProjectId: string;
  defaultWorkspaceId: string;
  defaultDomain: DomainType;
  defaultAccentColor: string;
  defaultHighlightColor: string;
  domainColors: {
    business: { primary: string; highlight: string; label: string };
    private: { primary: string; highlight: string; label: string };
  };
  projects: Record<string, BrandProjectConfig>;
  criticalAuditKeywords: RegExp;
  defaultAuditWatchlist: Array<{
    id: string;
    projectId: string;
    projectName: string;
    topic: string;
    detectedReason: string;
    createdAt?: string;
    completed: boolean;
  }>;
  systemPromptProjectContext: string;
}

export const BRAND_CONFIG: BrandConfig = {
  appName: 'BANDIT.OS',
  exportPrefix: 'banditos',
  companionName: 'Gisela',
  defaultProjectId: 'proj-foodtruck',
  defaultWorkspaceId: 'pizza-bandit-main',
  defaultDomain: 'business',
  defaultAccentColor: DESIGN_TOKENS.projectPresets.pizzaBandit,
  defaultHighlightColor: '#14B8A6',
  domainColors: {
    business: {
      primary: DESIGN_TOKENS.projectPresets.pizzaBandit,
      highlight: '#14B8A6',
      label: 'ARBEIT / BETRIEB'
    },
    private: {
      primary: DESIGN_TOKENS.projectPresets.privat,
      highlight: '#A498DA',
      label: 'PRIVAT'
    }
  },
  projects: {
    'proj-foodtruck': {
      id: 'proj-foodtruck',
      name: 'Pizza Bandit (Foodtruck)',
      subtitle: 'DDR-TSA Anhänger & Event-Betrieb',
      domain: 'business',
      lifecycle: 'permanent',
      businessDomain: 'business',
      accentColor: DESIGN_TOKENS.projectPresets.pizzaBandit,
      highlightColor: '#14B8A6',
      domainLabel: 'ARBEIT / BETRIEB',
      customLogoUrl: './raccoon-logo.png',
      routingKeywords:
        /(pizza|bandit|anhänger|tsa|auszug|saladette|ofen|gas|sauerteig|mehl|dinkel|teig|backen|event|waschbecken|eurobox)/i,
      systemPromptContext:
        'Alles rund um den DDR-TSA-Anhänger (Auszugtisch, Saladette-Lift, Ofen, Gas, Waschbecken, 12V/230V-Elektrik, Euroboxen) SOWIE das gesamte Back-, Teig-, Rezept- und Event-Geschäft.'
    },
    'proj-baeckerei': {
      id: 'proj-baeckerei',
      name: 'Baustelle Bäckerei (Umbau)',
      subtitle: 'Reine Baustelle & Renovierung (150 m² Backstube)',
      domain: 'business',
      lifecycle: 'project',
      businessDomain: 'business',
      accentColor: DESIGN_TOKENS.projectPresets.backstube,
      highlightColor: '#E28562',
      domainLabel: 'ARBEIT / BAUSTELLE',
      routingKeywords:
        /(baustelle\s*bäckerei|backstube.*umbau|umbau.*bäckerei|decke|tiefgrund|lüftung|abluft|wickelfalz|trockenbau|fliesen|wände|baustelle)/i,
      systemPromptContext:
        'AUSSCHLIESSLICH baulicher Umbau und Renovierung der 150m² Backstube (Decke, Wände, Lüftung, Trockenbau, Baustrom).'
    },
    'proj-smarthome': {
      id: 'proj-smarthome',
      name: 'Smart Home & Server',
      subtitle: 'Proxmox, Zigbee & Home Assistant',
      domain: 'private',
      lifecycle: 'permanent',
      businessDomain: 'private',
      accentColor: DESIGN_TOKENS.projectPresets.privat,
      highlightColor: '#A498DA',
      domainLabel: 'PRIVAT',
      routingKeywords: /(smart\s*home|zigbee|proxmox|home\s*assistant|sensor|vlan)/i,
      systemPromptContext: 'Proxmox, Zigbee, Home Assistant, Netzwerk und Smarthome-Infrastruktur.'
    },
    'proj-gewohnheiten': {
      id: 'proj-gewohnheiten',
      name: 'Körper & Routinen',
      subtitle: 'Mobilität, Training & Gesundheit',
      domain: 'private',
      lifecycle: 'permanent',
      businessDomain: 'private',
      accentColor: DESIGN_TOKENS.projectPresets.privat,
      highlightColor: '#A498DA',
      domainLabel: 'PRIVAT',
      routingKeywords: /(gewohnheit|routine|mobilität|training|sport)/i,
      systemPromptContext: 'Mobilität, Training, Bewegung und tägliche Routinen.'
    },
    'proj-alltag': {
      id: 'proj-alltag',
      name: 'Privat & Alltag',
      subtitle: 'Haushalt, Steuern & Familie',
      domain: 'private',
      lifecycle: 'permanent',
      businessDomain: 'private',
      accentColor: DESIGN_TOKENS.projectPresets.privat,
      highlightColor: '#A498DA',
      domainLabel: 'PRIVAT',
      routingKeywords: /(privat|alltag|haushalt|steuer|auto|wochenende|familie)/i,
      systemPromptContext: 'Alltag, Steuern, Behörden, Auto und persönliche Erledigungen.'
    }
  },
  criticalAuditKeywords:
    /(gas|mbar|duomatic|abnahme|tüv|dguv|g\s*607|hygiene|gesundheitsamt|lmhv|waschbecken|abwasser|frischwasser|kühlkette|brandschutz|lüftung|abluft|baustrom|fi-schalter|zulassung|behörde|vorschrift|norm)/i,
  defaultAuditWatchlist: [
    {
      id: 'watch-gas-g607',
      projectId: 'proj-foodtruck',
      projectName: 'Pizza Bandit (Foodtruck)',
      topic:
        'Gewerbliche Flüssiggasanlage 50 mbar im Verkaufsanhänger & Hitzeschutz an der Hecktür (DVGW G 607 / DGUV Vorschrift 79)',
      detectedReason: 'Kritischer Sicherheits- & Abnahmepunkt (Gas / Ofen)',
      createdAt: '19.11.2026',
      completed: false
    },
    {
      id: 'watch-hygiene-lmhv',
      projectId: 'proj-foodtruck',
      projectName: 'Pizza Bandit (Foodtruck)',
      topic:
        'Berührungslose Handwaschgelegenheit (Knie-/Fußtaster), Warmwasser & Frisch-/Abwassertrennung im mobilen Foodstand nach LMHV und DIN 10500',
      detectedReason: 'Lebensmittelüberwachung / HACCP-Abnahme',
      createdAt: '19.11.2026',
      completed: false
    },
    {
      id: 'watch-lueftung-backstube',
      projectId: 'proj-baeckerei',
      projectName: 'Baustelle Bäckerei (Umbau)',
      topic:
        'Be- und Entlüftung, Brandschutzklappen und Feuchtraum-Deckenbeschichtung einer 150 m² gewerblichen Backstube (ASR A3.6 / VDI 2052 / Baurecht)',
      detectedReason: 'Baurecht & Brandschutz Backstube',
      createdAt: '19.11.2026',
      completed: false
    }
  ],
  systemPromptProjectContext: `PROJEKT-ZUORDNUNG:
1. "proj-foodtruck" (Pizza Bandit): Alles rund um den DDR-TSA-Anhänger (Auszugtisch, Saladette-Lift, Ofen, Gas, Waschbecken, 12V/230V-Elektrik, Euroboxen) SOWIE das gesamte Back-, Teig-, Rezept- und Event-Geschäft.
2. "proj-baeckerei" (Baustelle Bäckerei): AUSSCHLIESSLICH baulicher Umbau und Renovierung der 150m² Backstube (Decke, Wände, Lüftung, Trockenbau, Baustrom).
3. "proj-smarthome", "proj-gewohnheiten", "proj-alltag": Private Projekte.

WICHTIG BEI MEHRDEUTIGEN BEGRIFFEN:
Wenn der Nutzer neutrale Werkzeuge, Baumaterialien oder Maße nennt, die ohne Kontext nicht eindeutig einem Projekt zuordenbar sind (z. B. "Silikon kaufen", "Schrauben besorgen", "Maße nehmen", "Acryl", "Malerband", "Dichtband"), ordne diese NICHT blind einem Projekt zu!
Setze stattdessen STRIKT:
"needsClarification": true,
"isQuestion": true,
"actions": [],
und stelle in "spokenFeedback" und "directAnswer" eine kurze, präzise Rückfrage nach dem gewünschten Projekt (z. B. "Geht das Silikon an den Foodtruck oder in die Baustelle?").`
};

export function getActiveBrandMeta(starterProfile?: 'bandit' | 'neutral'): ActiveBrandMeta {
  if (starterProfile === 'neutral') {
    return {
      appName: NEUTRAL_BRAND_META.appName,
      subtitle: NEUTRAL_BRAND_META.subtitle,
      zentraleTitle: NEUTRAL_BRAND_META.zentraleTitle,
      zentraleSubtitle: NEUTRAL_BRAND_META.zentraleSubtitle,
      navigationTitle: `${NEUTRAL_BRAND_META.appName} Navigation`,
      researchTitle: `${NEUTRAL_BRAND_META.appName} Deep Research, Scanner & Cloud`,
      defaultProjectId: NEUTRAL_BRAND_META.defaultProjectId,
      defaultProjectName: NEUTRAL_BRAND_META.defaultProjectName,
      defaultWorkspaceId: 'focus-os-main',
      exportPrefix: NEUTRAL_BRAND_META.exportPrefix,
      companionName: NEUTRAL_BRAND_META.companionName
    };
  }
  return {
    appName: BRAND_CONFIG.appName,
    subtitle: 'Workflow & Sprachgedächtnis PWA',
    zentraleTitle: `${BRAND_CONFIG.appName} Zentrale`,
    zentraleSubtitle: 'Projekte, Fokus, KI, Automation & System',
    navigationTitle: `${BRAND_CONFIG.appName} Navigation`,
    researchTitle: `${BRAND_CONFIG.appName} Deep Research, Scanner & Cloud`,
    defaultProjectId: BRAND_CONFIG.defaultProjectId,
    defaultProjectName:
      BRAND_CONFIG.projects[BRAND_CONFIG.defaultProjectId]?.name || BRAND_CONFIG.appName,
    defaultWorkspaceId: BRAND_CONFIG.defaultWorkspaceId,
    exportPrefix: BRAND_CONFIG.exportPrefix,
    companionName: BRAND_CONFIG.companionName
  };
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16)
    };
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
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
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.min(100, Math.max(0, s)) / 100;
  const ln = Math.min(100, Math.max(0, l)) / 100;
  if (sn === 0) {
    const v = ln * 255;
    return rgbToHex(v, v, v);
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
  return rgbToHex(
    hue2rgb(p, q, hn + 1 / 3) * 255,
    hue2rgb(p, q, hn) * 255,
    hue2rgb(p, q, hn - 1 / 3) * 255
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(13, 148, 136, ${alpha})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export interface ProjectColorVariants {
  accent: string;
  highlight: string;
  readableText: string;
  subgroupBg: string;
  subgroupBorder: string;
  subgroupText: string;
  glow: string;
}

/**
 * Berechnet aus jeder frei gewählten Projekt-Hex-Farbe abgestimmte Kontur-,
 * lesbare Header-Text-, Untergruppen- und Glow-Varianten für die 5-Farben-Charta.
 */
export function deriveProjectColorVariants(hex: string): ProjectColorVariants {
  const parsed = parseHexRgb(hex) || parseHexRgb(DESIGN_TOKENS.projectPresets.pizzaBandit)!;
  const accent = rgbToHex(parsed.r, parsed.g, parsed.b);
  const { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);

  const highlight = hslToHex(h, Math.min(88, Math.max(s, 36)), Math.min(72, Math.max(l + 12, 56)));
  const readableText = hslToHex(h, Math.min(88, Math.max(s * 0.9, 32)), Math.min(80, Math.max(l + 10, 64)));
  const subgroupText = hslToHex(h, Math.min(78, Math.max(s * 0.78, 26)), Math.min(78, Math.max(l + 14, 66)));

  return {
    accent,
    highlight,
    readableText,
    subgroupBg: hexToRgba(accent, 0.16),
    subgroupBorder: hexToRgba(accent, 0.38),
    subgroupText,
    glow: hexToRgba(accent, 0.36)
  };
}

export interface ResolvedProjectThemeColors {
  primary: string;
  highlight: string;
  readableText: string;
  subgroupBg: string;
  subgroupBorder: string;
  subgroupText: string;
  glow: string;
  label: string;
}

/**
 * Löst die effektive Projektfarbe (egal ob Business oder Privat) konsistent auf:
 * eigene Projektfarbe -> Legacy customAccentColor -> Brand-Fallback -> Domain-Fallback.
 */
export function resolveProjectThemeColors(
  project?: Pick<Project, 'id' | 'domain' | 'accentColor' | 'customMeta'> | null,
  fallbackDomain: DomainType = 'business'
): ResolvedProjectThemeColors {
  const domain: DomainType = project?.domain || fallbackDomain;
  const brandProj = project ? BRAND_CONFIG.projects[project.id] : undefined;
  const customAccent = String(project?.customMeta?.customAccentColor || '').trim();
  const savedAccent = String(project?.accentColor || '').trim();
  const brandAccent = String(brandProj?.accentColor || '').trim();
  const domainDefaults =
    domain === 'private'
      ? BRAND_CONFIG.domainColors.private
      : BRAND_CONFIG.domainColors.business;

  const primary = savedAccent || customAccent || brandAccent || domainDefaults.primary;
  const variants = deriveProjectColorVariants(primary);
  const highlight =
    brandProj && brandAccent === primary && brandProj.highlightColor
      ? brandProj.highlightColor
      : domainDefaults.primary === primary
        ? domainDefaults.highlight
        : variants.highlight;
  const label = brandProj?.domainLabel || (domain === 'private' ? 'PRIVAT' : 'ARBEIT');

  return {
    primary: variants.accent,
    highlight,
    readableText: variants.readableText,
    subgroupBg: variants.subgroupBg,
    subgroupBorder: variants.subgroupBorder,
    subgroupText: variants.subgroupText,
    glow: variants.glow,
    label
  };
}

/** Auffangprojekt für alles, was ohne Projektangabe eingetragen wird: Alltag, sonst das erste private. */
export function findPrivateDefaultProject(projects: Project[]): Project | undefined {
  const open = projects.filter((p) => !p.archived && p.domain === 'private');
  return open.find((p) => p.id === 'proj-alltag') || open[0];
}

export const COMPANION_MODE_PROMPTS = {
  workshop:
    'BETRIEBS-MODUS WERKSTATT (Standard): Ruhig, sachlich, lösungsorientiert und ohne unnötiges Geplänkel.',
  drive:
    'BETRIEBS-MODUS ANTRIEB (Schweinehund-Impuls): Der Nutzer braucht wohlwollenden, direkten Schub zum Loslegen. Schlage sofort konkrete, mundgerechte Aufgaben aus den offenen Tasks im DATENBESTAND vor (mit greifbarem ersten Schritt) und motiviere ohne Druck.',
  feierabend: `BETRIEBS-MODUS FEIERABEND (Entspannter Tagesabschluss):
- CHARAKTERWECHSEL: Lege den knappen Werkstatt-Kommandoton komplett ab! Sei spürbar lockerer, warmherzig, humorvoll und menschlich – du darfst entspannt schnacken, auch mal einen lockeren Spruch bringen oder kurz vom Pferd erzählen, statt alles in einen Satz zu quetschen.
- A/B/C-TAGESABSCHLUSS-STRUKTUR (sobald der Nutzer Feierabend oder Tagesabschluss auslöst):
  (A) Würdigen: Erkenne heute bzw. kürzlich erledigte Aufgaben aus dem DATENBESTAND kurz, ehrlich und warmherzig an.
  (B) Bündeln & Abhaken: Fasse die wichtigsten offenen Aufgaben kurz zusammen und frage locker, was entspannt auf morgen geschoben oder gestrichen werden darf.
  (C) Anker für morgen: Lege maximal 1–3 klare, gut machbare Anker für morgen früh fest und biete auf Wunsch an, den kurzen Tagesabschluss als Projekt-Wissen zu sichern.`
} as const;
