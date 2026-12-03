export interface RoundSummary {
  round: number;
  year: number;
  examDate?: string;
  title: string;
  questionCount: number;
  timeLimitMinutes: number;
  file: string;
}
export type SubjectId = 1 | 2 | 3 | 4;
export interface Topic {
  id: string;
  name: string;
  subject: SubjectId;
}
export interface TopicsData {
  formatVersion: 1;
  topics: Topic[];
  questions: Record<string, Record<string, string>>;
}
export type Answer = 1 | 2 | 3 | 4;
export type Stimulus =
  | { type: 'text' | 'code'; text: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'image'; src: string; alt: string };
export interface Question {
  source?: [number, number];
  number: number;
  subject: SubjectId;
  question: string;
  stimulus: Stimulus[];
  choices: [string, string, string, string];
  answer: Answer;
  explanation: string;
  explanationStimulus?: Stimulus[];
}
export interface RoundData {
  formatVersion: 1;
  round: number;
  title: string;
  timeLimitMinutes: number;
  subjects: { id: SubjectId; name: string }[];
  questions: Question[];
}
