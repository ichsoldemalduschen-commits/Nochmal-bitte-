import type {
  GoogleCalendarCacheState,
  Project,
  RoundsState,
  TaskItem,
  WeekChange,
  WeeklyPlanBlock
} from '../../../types';
import type { InboxListProps } from '../InboxSheet';

export interface TaskPatch {
  projectId: string;
  taskId: string;
  patch: Partial<TaskItem>;
}

/** Was Sonntagsrunde und Tagesabschluss an der App auslösen dürfen */
export interface RoundActions {
  state: RoundsState;
  inbox: InboxListProps;
  userApiKey: string;
  onPatchTasks: (patches: TaskPatch[]) => void;
  onApplyThemes: (themes: Array<{ projectId: string; taskId: string; theme: string }>) => void;
  onToggleTask: (projectId: string, taskId: string) => void;
  onCaptureThought: (text: string) => void;
  onFinishWeek: (weekKey: string) => void;
  onCloseDay: (quietUntilMorning: boolean) => void;
}

export interface RoundViewProps {
  projects: Project[];
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  onUpdateChanges: (changes: WeekChange[]) => void;
  googleCalendarCache?: GoogleCalendarCacheState;
  onSyncGoogleEvents?: () => Promise<boolean | void>;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onNotify: (msg: string) => void;
  /** Zurück zur vorherigen Ansicht */
  onLeave: () => void;
  actions: RoundActions;
}
