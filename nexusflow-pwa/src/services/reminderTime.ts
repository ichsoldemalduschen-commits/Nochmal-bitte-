/** Liest alle Zeitformate, in denen Erinnerungen gespeichert sein können. */
export function parseReminderDate(
  reminderAt?: string,
  referenceNow: Date = new Date()
): Date | null {
  const raw = (reminderAt || '').trim();
  if (!raw) return null;

  // Format 1: "HH:mm" (Seed-Daten ohne Datum -> heute)
  const hhmmMatch = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (hhmmMatch) {
    const h = parseInt(hhmmMatch[1], 10);
    const m = parseInt(hhmmMatch[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return new Date(
        referenceNow.getFullYear(),
        referenceNow.getMonth(),
        referenceNow.getDate(),
        h,
        m,
        0,
        0
      );
    }
    return null;
  }

  // Format 2: "YYYY-MM-DDTHH:mm" (lokaler datetime-local Wert)
  const localMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (localMatch) {
    const y = parseInt(localMatch[1], 10);
    const mo = parseInt(localMatch[2], 10) - 1;
    const d = parseInt(localMatch[3], 10);
    const h = parseInt(localMatch[4], 10);
    const mi = parseInt(localMatch[5], 10);
    const s = localMatch[6] ? parseInt(localMatch[6], 10) : 0;
    const dt = new Date(y, mo, d, h, mi, s, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Format 3: Vollständiger ISO-Timestamp mit Zeitzone
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toLocalDateTimeInputValue(date: Date): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}T${h}:${mi}`;
}
