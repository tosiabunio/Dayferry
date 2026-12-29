import type { Rule, Todo, Settings } from '@dayferry/domain';
import { createContext } from 'react';

/** What any row on the board may need from the board itself. */
export interface BoardContextValue {
  gestures: boolean;
  animation: string;
  lastToday: string;
  activeTask: string;
  focus: boolean;
  openRule: (rule: Rule, task: Todo) => void;
  bulletStyle: Settings['bulletStyle'];
  /** The repeating to-dos by id, for the marker that says what a row repeats. */
  rules: ReadonlyMap<string, Rule>;
  /** Opens the details of a to-do: its notes, and the rest. */
  openDetails: (id: string) => void;
  /** Whether done to-dos are shown, as the preferences say. */
  showCompleted: boolean;
  /** The server is out of reach: days not kept on the device cannot be shown. */
  offline: boolean;
}

export const BoardContext = createContext<BoardContextValue>({
  gestures: false,
  animation: 'off',
  lastToday: '',
  activeTask: '',
  focus: false,
  openRule: () => {},
  bulletStyle: 'plain',
  rules: new Map(),
  openDetails: () => {},
  showCompleted: true,
  offline: false,
});
