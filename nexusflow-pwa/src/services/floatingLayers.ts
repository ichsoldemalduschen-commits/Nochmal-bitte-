/**
 * Offene schwebende Fenster melden sich hier an, damit die Zurück-Taste sie zuerst schließt.
 * Die App liest die Liste und hängt sie oben auf ihre eigenen Ebenen.
 */
export interface FloatingLayer {
  id: string;
  onClose: () => void;
}

let layers: FloatingLayer[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

/** Meldet ein Fenster an; die Rückgabe meldet es wieder ab. */
export function pushFloatingLayer(id: string, onClose: () => void): () => void {
  layers = [...layers.filter((l) => l.id !== id), { id, onClose }];
  emit();
  return () => {
    layers = layers.filter((l) => l.id !== id);
    emit();
  };
}

export function subscribeFloatingLayers(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getFloatingLayers(): FloatingLayer[] {
  return layers;
}
