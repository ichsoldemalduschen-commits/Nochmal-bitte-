import React from 'react';
import { BookOpen, Puzzle, ShoppingCart } from 'lucide-react';
import { Project } from '../../types';
import { countProjectOpen } from '../../services/shopping';

type TileTab = 'cart' | 'knowledge' | 'extras';

const TILES = {
  cart: { label: 'Einkauf', icon: ShoppingCart },
  knowledge: { label: 'Wissen', icon: BookOpen },
  extras: { label: 'Extras', icon: Puzzle }
} as const;

interface ProjectTilesProps {
  project: Project;
  tabs: TileTab[];
  onOpen: (tab: TileTab) => void;
}

/** Was ein Projekt außer Aufgaben noch hat, je eine Kachel. */
export const ProjectTiles: React.FC<ProjectTilesProps> = ({ project, tabs, onOpen }) => {
  if (tabs.length === 0) return null;
  const counts: Record<TileTab, number> = {
    cart: countProjectOpen(project),
    knowledge: project.knowledge.length,
    extras: 0
  };
  return (
    <div className="flex gap-2.5">
      {tabs.map((tab) => {
        const { label, icon: Icon } = TILES[tab];
        return (
          <button
            key={tab}
            type="button"
            data-testid={`project-tile-${tab}`}
            onClick={() => onOpen(tab)}
            className="flex-1 min-w-0 min-h-[52px] px-3 rounded-2xl bg-[#1C2028] hover:bg-[#252A34] border border-white/[0.07] flex items-center gap-2 active:scale-95 transition cursor-pointer"
          >
            <Icon className="w-[18px] h-[18px] text-[#3B8B9E] shrink-0" aria-hidden="true" />
            <span className="text-[15px] font-semibold text-[#F1F5F9] truncate">{label}</span>
            {counts[tab] > 0 && (
              <span className="ml-auto text-sm tabular-nums text-[#94A3B8]">{counts[tab]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
};
