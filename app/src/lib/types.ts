export type Accent = 'us' | 'uk';
export type Skill = 'read' | 'listen' | 'spell';
export type Mode = 'learn' | 'en2zh' | 'zh2en' | 'listen' | 'dictation' | 'cloze';
export type Grade = 1 | 2 | 3 | 4;

export interface FsrsCard {
  stability: number;
  difficulty: number;
  state: number;
  scheduleStatus: string;
  dueAt: string;
  lastReviewAt: string | null;
  cardId: string;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
  [k: string]: unknown;
}

export interface Word {
  id: string;
  text: string;
  teacher: string;
  pos: string;
  teacherIpa?: string;
  note?: string;
  favorite: boolean;
  batchIds: string[];
  createdAt: number;
  updatedAt: number;
  learnedAt?: number;
  variant?: string;
  dict?: DictEntry | null;
}

export interface Batch {
  id: string;
  date: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  wordIds: string[];
}

export interface Card {
  id: string;
  wordId: string;
  skill: Skill;
  fsrs: FsrsCard;
  due: number;
  updatedAt: number;
}

export interface ReviewLog {
  id: string;
  wordId: string;
  skill: Skill;
  mode: Mode | 'quiz-dictation' | 'quiz-en2zh' | 'quiz-zh2en';
  at: number;
  day: string;
  grade: Grade;
  correct: boolean;
  first: boolean;
  scheduled: boolean;
  ms: number;
  answer?: string;
  sessionId: string;
  revlog?: unknown;
  nextDue?: number;
}

export interface StudyTime { day: string; ms: number }

export interface Settings {
  accent: Accent;
  retention: number;
  groupSize: number;
  autoPlay: boolean;
  repeat: number;
  order: 'review' | 'new';
  theme: 'system' | 'light' | 'dark';
  reduceMotion: boolean;
  tts: 'auto' | 'neural' | 'system';
  dailyNew: number;
  dailyReview: number;
  clozeInReview: boolean;
}

export interface DictEntry {
  t: [string, string][];
  r?: number;
  u?: string | Record<string, string>;
  b?: string | Record<string, string>;
  ps?: string;
  x?: Record<string, string>;
  g?: string;
  e?: [number, string];
  ex?: [string, string, number, string];
  c?: [string, string][];
  d?: [string, string][];
  h?: Variant[];
  ev?: string;
  f?: [string, string][];
  m?: string;
}

export interface Variant { id: string; pos: string; label: string; kw: string; us: string; uk: string }

export interface SessionItem {
  key: string;
  wordId: string;
  mode: Mode;
  skill: Skill;
  attempt: number;
  scheduled: boolean;
  isNew?: boolean;
}

export interface Session {
  id: string;
  kind: 'daily' | 'practice' | 'new' | 'review';
  title: string;
  queue: SessionItem[];
  pos: number;
  done: number;
  correct: number;
  wrong: string[];
  startedAt: number;
  updatedAt: number;
  finished?: boolean;
  revealed?: boolean;
}

export interface QuizResult {
  id: string;
  at: number;
  total: number;
  correct: number;
  seconds: number;
  batches: string[];
  items: { wordId: string; text: string; meaning: string; mode: string; answer: string; correct: boolean }[];
}
