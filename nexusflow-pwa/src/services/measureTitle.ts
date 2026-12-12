const PAREN_MEASURE_REGEX =
  /\s*\(([^()]*\d[\d.,x× ]*(?:mm|cm|m|meter|zoll)(?![a-zäöüß])[^()]*)\)/gi;

/**
 * Hält Maße aus dem Titel heraus: „Maße Windfang-Verdeckung (Tiefe 66,5 cm)“ wird zu
 * „Windfang-Verdeckung“, die Tiefe wandert in die Details.
 */
export function moveMeasuresToDetails(
  title: string,
  details: string
): { title: string; details: string } {
  const measures: string[] = [];
  const cleaned = String(title || '')
    .replace(PAREN_MEASURE_REGEX, (_match, inner: string) => {
      measures.push(inner.trim());
      return '';
    })
    .trim();
  if (measures.length === 0 || !cleaned) return { title, details };

  const withoutPrefix = cleaned.replace(/^Maße?\s+(?:(?:für|von|der|die|das)\s+)*/i, '').trim();
  const missing = measures.filter((m) => !details.toLowerCase().includes(m.toLowerCase()));
  return {
    title: withoutPrefix || cleaned,
    details: [missing.length > 0 ? `Maße:\n${missing.map((m) => `• ${m}`).join('\n')}` : '', details]
      .filter(Boolean)
      .join('\n\n')
  };
}
