// Shapes of the data the Node API returns. Only the fields the UI reads are listed.
export type Status = 'Not started' | 'In progress' | 'Completed' | 'Canceled';
export type View = 'rating' | 'tree' | 'calendar' | 'settings';

export interface Topic {
  id: string; title: string; description: string; areas: string[]; icon: string;
  x: number; y: number; order: number; status: Status; notes: string; repo: string;
  resources: { title: string; url: string }[];
  core?: boolean; scope: 'core' | 'personal' | 'shared'; owner?: number;
}
export interface Task {
  id: string; topicId: string; title: string; status: Status; priority: string;
  estimate: number; dueDate: string; plannedDate: string; completedAt: string | null; order: number;
}
export interface CalEvent { id: string; title: string; date: string; start: string; end: string; note: string; kind?: 'personal' | 'shared' }
export interface State {
  topics: Topic[]; tasks: Task[]; dependencies: { from: string; to: string }[];
  courses: { topicIds: string[] }[]; logs: { topicId: string }[]; events: CalEvent[];
  settings: { trees: string[]; treeStart: Record<string, string> };
}
export interface TreeRating {
  treeId: string; score: number; level: number; next: number | null; remaining: number; percent: number; done: boolean;
  todayPoints: number; weekPoints: number; streak: number; idleDays: number | null;
  modulesDone: number; modulesTotal: number; skillsDone: number; skillsTotal: number;
  breakdown: Record<'modules' | 'bonuses' | 'penalties' | 'treeBonus', number>;
  heatmap: Record<string, number>; todayCount: number; skills: Record<string, number>;
}
export interface FeedItem { at: string; title: string; skill: string; trees: string[]; points: Record<string, number> }
export interface Player {
  id: number; active: boolean; displayName: string; username: string; avatar?: string | null;
  trees: string[]; ratings: Record<string, TreeRating>; feed?: FeedItem[];
}
export interface Ranking { day: string; players: Player[] }
export interface User { id: number; username: string; displayName: string }
