import React from 'react';
import { DESIGN_TOKENS } from '../config/designTokens';
import { downloadStoredBackup } from '../services/storage';

const RELOAD_STAMP_KEY = 'nf_chunk_reload_at';
let reloadPending = false;

/**
 * Nach einem Update fehlen offenen Fenstern alte Programmteile: einmal neu laden.
 * Höchstens einmal pro Minute, damit ein dauerhafter Fehler keine Schleife auslöst.
 */
export function installUpdateReload(): void {
  window.addEventListener('vite:preloadError', () => {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_STAMP_KEY) || '0');
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOAD_STAMP_KEY, String(Date.now()));
    } catch {
      return;
    }
    reloadPending = true;
    window.location.reload();
  });
}

interface AppErrorBoundaryState {
  failed: boolean;
  backupNotice: string;
}

/** Auffangseite statt weißem Bildschirm, wenn die Anzeige abstürzt. */
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { failed: false, backupNotice: '' };

  static getDerivedStateFromError(): Partial<AppErrorBoundaryState> {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[App] Anzeige abgestürzt:', error);
  }

  handleBackup = async () => {
    try {
      await downloadStoredBackup();
      this.setState({ backupNotice: 'Backup wurde gespeichert.' });
    } catch {
      this.setState({ backupNotice: 'Backup war nicht möglich. Bitte zuerst neu laden.' });
    }
  };

  render() {
    if (!this.state.failed) return this.props.children;
    if (reloadPending) return null;
    return (
      <div
        role="alert"
        data-testid="app-crash-screen"
        className="min-h-screen flex items-center justify-center p-6 bg-[#14171D]"
      >
        <div className="w-full max-w-[360px] space-y-4 text-center">
          <div className="text-base font-bold text-[#F1F5F9]">Da ist etwas schiefgelaufen</div>
          <div className="text-sm text-[#CBD5E1] leading-relaxed">
            Deine gespeicherten Daten sind noch da. Lade die App neu. Passiert es wieder, sichere
            zuerst ein Backup.
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[48px] px-4 rounded-2xl text-sm font-bold text-white active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            Neu laden
          </button>
          <button
            type="button"
            data-testid="app-crash-backup"
            onClick={() => void this.handleBackup()}
            className="w-full min-h-[48px] px-4 rounded-2xl text-sm font-bold text-[#F1F5F9] bg-[#1C2028] border border-white/10 active:scale-95 transition cursor-pointer"
          >
            Backup speichern
          </button>
          {this.state.backupNotice && (
            <div className="text-xs text-[#E5A93C]">{this.state.backupNotice}</div>
          )}
        </div>
      </div>
    );
  }
}
