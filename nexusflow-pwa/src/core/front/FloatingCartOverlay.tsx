import React, { useState } from 'react';
import { Maximize2, Minus, ShoppingCart, X } from 'lucide-react';
import { CartItem, Project } from '../../types';
import { CartView } from './CartView';
import { ModalPresence } from '../../components/ModalPresence';

export interface FloatingCartOverlayProps {
  open: boolean;
  onClose: () => void;
  onSwitchToFullScreen: () => void;
  activeProject: Project;
  allProjects: Project[];
  /** Projekt, aus dem der Einkauf geöffnet wurde; ohne Angabe (Startseite, App-Deck) werden alle gezeigt. */
  scopedProjectId?: string;
  highlightedItemId?: string | null;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onDeleteCartItem: (projectId: string, cartId: string) => void;
  onClearBoughtCartItems?: (items: Array<{ projectId: string; cartId: string }>) => void;
  onRestoreCartItems?: (projectId: string, items: CartItem[]) => void;
  onAddCartItems: (
    projectId: string,
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
  onUpdateCartItem?: (projectId: string, cartId: string, patch: Partial<CartItem>) => void;
  onMoveCartItem?: (fromProjectId: string, toProjectId: string, cartId: string) => void;
  onConfirmRedDot: (
    projectId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => void;
  onOpenSettings?: () => void;
  onNotify: (msg: string) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onConfigMissing?: (msg: string) => void;
}

export const FloatingCartOverlay: React.FC<FloatingCartOverlayProps> = ({
  open,
  onClose,
  onSwitchToFullScreen,
  activeProject,
  allProjects,
  scopedProjectId,
  highlightedItemId,
  onToggleCartItem,
  onDeleteCartItem,
  onClearBoughtCartItems,
  onRestoreCartItems,
  onAddCartItems,
  onUpdateCartItem,
  onMoveCartItem,
  onConfirmRedDot,
  onOpenSettings,
  onNotify,
  onRegisterUndo,
  onConfigMissing
}) => {
  const [isParkedAsPill, setIsParkedAsPill] = useState(false);

  if (!open) return <ModalPresence open={false} />;

  const openCount = (allProjects.length > 0 ? allProjects : [activeProject])
    .filter((p) => !p.archived && (!scopedProjectId || p.id === scopedProjectId))
    .flatMap((p) => p.cart || [])
    .filter((c) => !c.completed).length;

  if (isParkedAsPill) {
    const pill = (
      <div className="fixed top-[calc(env(safe-area-inset-top)+3.5rem)] right-3 z-[45] pointer-events-auto bandit-panel">
        <button
          type="button"
          onClick={() => setIsParkedAsPill(false)}
          className="min-h-[44px] px-3.5 py-2 rounded-full border shadow-2xl flex items-center gap-2 active:scale-95 transition cursor-pointer select-none"
          style={{
            backgroundColor: '#1C2028',
            borderColor: 'rgba(59, 139, 158, 0.45)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 12px rgba(15, 76, 92, 0.28)'
          }}
          aria-label="Einkaufswagen Pill wiederherstellen"
        >
          <ShoppingCart className="w-4 h-4 text-[#3B8B9E]" />
          <span className="text-xs font-bold text-white font-mono">
            🛒 {openCount} offen
          </span>
        </button>
      </div>
    );
    return <ModalPresence open>{pill}</ModalPresence>;
  }

  const dialog = (
    <div
      role="dialog"
      aria-label="Schwebender Einkaufswagen"
      className="fixed inset-0 z-[45] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-[2px] bandit-overlay bandit-safe"
    >
      {/* Klick außerhalb schließt */}
      <div
        className="absolute inset-0 cursor-pointer"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative w-full max-w-[480px] h-[75vh] max-h-[660px] rounded-2xl border border-white/10 shadow-2xl flex flex-col overflow-hidden bandit-panel"
        style={{
          backgroundColor: 'rgba(28, 32, 40, 0.96)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.8), 0 0 30px rgba(255, 255, 255, 0.03)'
        }}
      >
        {/* Kopfzeile mit 3 ruhigen Kontrollen (44×44 px) */}
        <div className="p-3 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0 bg-[#14171D]/85">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-[#163A44] border border-[#3B8B9E]/45">
              <ShoppingCart className="w-4 h-4 text-[#3B8B9E]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                Einkauf (Schwebend)
              </div>
              <div className="text-xs text-[#94A3B8] truncate">
                {activeProject.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* 1. — (Minimieren/Parken als Pill) */}
            <button
              type="button"
              onClick={() => setIsParkedAsPill(true)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-white border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="Als Pill parken"
              aria-label="Einkaufswagen minimieren"
            >
              <Minus className="w-4 h-4" />
            </button>

            {/* 2. ⤢ (Vollbild umschalten) */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToFullScreen();
              }}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-white border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="In Vollbild öffnen"
              aria-label="Einkaufswagen Vollbild"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            {/* 3. ✕ (Schließen) */}
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-white border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="Schließen"
              aria-label="Einkaufswagen schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inhalt: Reale CartView ohne Duplikation */}
        <div className="flex-1 overflow-y-auto p-3">
          <CartView
            key={scopedProjectId || 'ALL'}
            activeProject={activeProject}
            allProjects={allProjects}
            initialProjectFilter={scopedProjectId}
            searchQuery=""
            highlightedItemId={highlightedItemId || null}
            compact
            onToggleCartItem={onToggleCartItem}
            onDeleteCartItem={onDeleteCartItem}
            onClearBoughtCartItems={onClearBoughtCartItems}
            onRestoreCartItems={onRestoreCartItems}
            onAddCartItems={onAddCartItems}
            onUpdateCartItem={onUpdateCartItem}
            onMoveCartItem={onMoveCartItem}
            onConfirmRedDot={onConfirmRedDot}
            onOpenSettings={onOpenSettings}
            onNotify={onNotify}
            onRegisterUndo={onRegisterUndo}
            onConfigMissing={onConfigMissing}
          />
        </div>
      </div>
    </div>
  );

  return <ModalPresence open>{dialog}</ModalPresence>;
};
