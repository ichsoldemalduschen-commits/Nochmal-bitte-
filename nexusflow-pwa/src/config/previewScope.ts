/**
 * Die Vorschau-App liegt auf derselben Adresse wie die echte App. Browser trennen
 * gespeicherte Daten nur nach Adresse, nicht nach Unterordner: Deshalb bekommt in der
 * Vorschau jeder Speicherschlüssel einen eigenen Vorsatz.
 */
export const IS_PREVIEW: boolean = __IS_PREVIEW__;

const PREVIEW_PREFIX = 'vorschau__';

export function scopedKey<T extends string>(key: T): T {
  return (IS_PREVIEW ? `${PREVIEW_PREFIX}${key}` : key) as T;
}

export function scopeKeys<T extends Record<string, string>>(keys: T): T {
  return Object.fromEntries(
    Object.entries(keys).map(([name, key]) => [name, scopedKey(key)])
  ) as T;
}
