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
}

export const NEUTRAL_BRAND_META: NeutralBrandMeta = {
  appName: 'FOCUS.OS',
  subtitle: 'Sprachgeführtes externes Gedächtnis (BYOK)',
  zentraleTitle: 'FOCUS.OS Zentrale',
  zentraleSubtitle: 'Projekte, Fokus, KI, Automation & System',
  defaultProjectId: 'proj-work',
  defaultProjectName: 'Mein Projekt'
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
}

export interface BrandConfig {
  appName: string;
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
      defaultWorkspaceId: 'focus-os-main'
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
    defaultWorkspaceId: BRAND_CONFIG.defaultWorkspaceId
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = String(hex || '').trim().replace(/^#/, '');
  let r = 13;
  let g = 148;
  let b = 136;
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (/^[0-9a-f]{6}$/i.test(clean)) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else {
    return `rgba(13, 148, 136, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ResolvedProjectThemeColors {
  primary: string;
  highlight: string;
  glow: string;
  label: string;
}

/**
 * Löst die effektive Projektfarbe (egal ob Business oder Privat) konsistent auf:
 * eigene Projektfarbe -> customAccentColor -> Brand-Fallback -> Domain-Fallback.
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

  const primary = customAccent || savedAccent || brandAccent || domainDefaults.primary;
  const highlight =
    brandProj && brandAccent === primary && brandProj.highlightColor
      ? brandProj.highlightColor
      : domainDefaults.primary === primary
        ? domainDefaults.highlight
        : primary;
  const label = brandProj?.domainLabel || (domain === 'private' ? 'PRIVAT' : 'ARBEIT');

  return {
    primary,
    highlight,
    glow: hexToRgba(primary, 0.38),
    label
  };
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
