/**
 * Welche Gemini-Modelle die App nutzt (Stand Dezember 2026).
 *
 * Die alten 2.5-Namen (außer Flash-Lite) und Gemini 4 Argon hat Google ausgemustert und leitet
 * sie nur noch um. Argon landet dabei auf dem teuersten Modell. Deshalb fragt die App die
 * aktuellen Namen direkt an und begrenzt das Mitdenken selbst.
 */

/** Günstig und schnell: kurze Befehle, Einsortieren, Abschriften */
export const MODEL_LITE = 'gemini-3.5-flash-lite';
/** Alltag: normale Fragen und Fotos */
export const MODEL_FLASH = 'gemini-3.8-flash';
/** Tief: nur wenn ausdrücklich gewünscht */
export const MODEL_DEEP = 'gemini-4-neon';
/** Ersatz, falls die neuen Namen auf einem Schlüssel noch fehlen */
export const MODEL_LITE_FALLBACK = 'gemini-2.5-flash-lite';

export type ThinkingDepthLevel = 'blitz' | 'standard' | 'deep';

/** Ausgemustert: nur noch Umleitung, oft auf ein teureres Modell */
export function isRetiredModel(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!lower) return false;
  if (lower.includes('argon')) return true;
  if (/gemini-(?:1(?:\.\d+)?|2\.0)(?:-|$)/.test(lower)) return true;
  if (/gemini-2\.5-(?:pro|flash)/.test(lower) && !lower.includes('lite')) return true;
  if (/gemini-3\.[57]-flash/.test(lower) && !lower.includes('lite')) return true;
  return false;
}

/** Starke Denkmodelle: nie für kurze Befehle oder das Einsortieren */
export function isExpensiveModel(name: string): boolean {
  return /(?:pro|ultra|argon|carbon|neon)/i.test(name);
}

/** Direktwahl, die nicht mehr gelten soll: ausgemustert oder ein teures Denkmodell */
export function isOutdatedDirectModel(mode: string | undefined | null): boolean {
  const clean = (mode || '').trim();
  if (!clean || ['SMART_PRO', 'ALWAYS_PRO', 'ALWAYS_FLASH'].includes(clean)) return false;
  return isRetiredModel(clean) || isExpensiveModel(clean);
}

/** Günstigstes zuerst: für den Notfall, wenn kein bekanntes Modell antwortet */
export function costRank(name: string): number {
  const lower = name.toLowerCase();
  if (lower.includes('lite')) return 0;
  if (lower.includes('flash') || lower.includes('hydrogen')) return 1;
  if (isExpensiveModel(lower)) return 3;
  return 2;
}

/**
 * Wie viel das Modell vor der Antwort nachdenken darf. Gedanken kosten Ausgabe-Tokens,
 * deshalb so wenig wie möglich. `null`: das Modell nimmt seine Voreinstellung.
 */
export function thinkingConfigFor(
  modelName: string,
  depth: ThinkingDepthLevel
): Record<string, unknown> | null {
  const lower = modelName.toLowerCase();
  // Gemini 2.5 Flash-Lite: Gedanken nur über ein Budget, 0 = aus
  if (lower.includes('2.5-flash')) {
    if (depth === 'blitz') return { thinkingBudget: 0 };
    if (depth === 'standard' && !lower.includes('lite')) return { thinkingBudget: 512 };
    return null;
  }
  // Ab Gemini 3: Stufen statt Budget
  if (lower.includes('flash-lite')) {
    return { thinkingLevel: depth === 'deep' ? 'medium' : depth === 'standard' ? 'low' : 'minimal' };
  }
  if (lower.includes('flash') || /gemini-4-/.test(lower)) {
    return { thinkingLevel: depth === 'deep' ? 'medium' : 'low' };
  }
  if (lower.includes('pro')) {
    return { thinkingLevel: depth === 'deep' ? 'high' : 'low' };
  }
  return null;
}
