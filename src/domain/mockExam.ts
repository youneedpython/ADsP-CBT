import type { Question, RoundData, SubjectId } from '../data/types';
import type { Exam } from './exams';

export type QuestionSource = [number, number];
export interface MockQuestion extends Question { source: QuestionSource }
export interface MockData extends RoundData { questions: MockQuestion[] }
/** 출제기준이 바뀌어 과목이 달라진 문항: round → number → 새 과목. 없으면 원래 과목. */
export type SubjectOverrides = Record<string, Record<string, SubjectId>>;
const subjectOf = (round: number, question: Question, overrides?: SubjectOverrides) => overrides?.[round]?.[question.number] ?? question.subject;
export function restoreMock(rounds: RoundData[], sources: QuestionSource[], exam: Exam, overrides?: SubjectOverrides): MockData | null {
  const questions: MockQuestion[] = [];
  const seen = new Set<string>();
  for (const source of sources) {
    const original = rounds.find(r => r.round === source[0])?.questions.find(q => q.number === source[1]);
    if (!original || seen.has(source.join(':'))) return null;
    seen.add(source.join(':'));
    questions.push({ ...original, subject: subjectOf(source[0], original, overrides), number: questions.length + 1, source });
  }
  return { formatVersion: 1, round: 0, title: '실전 모의고사', timeLimitMinutes: exam.timeLimitMinutes,
    subjects: exam.subjects.map(({ id, name }) => ({ id, name })), questions };
}
export function mockPool(rounds: RoundData[], exam: Exam, overrides?: SubjectOverrides) {
  return exam.subjects.map(subject => rounds.flatMap(r => r.questions.filter(q => subjectOf(r.round, q, overrides) === subject.id).map(q => [r.round, q.number] as QuestionSource)));
}
export function createMock(rounds: RoundData[], exam: Exam, random = Math.random, overrides?: SubjectOverrides): MockData {
  const sources = mockPool(rounds, exam, overrides).flatMap((pool, index) => {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, exam.subjects[index].questionCount);
  });
  return restoreMock(rounds, sources, exam, overrides)!;
}
/** 고정 모의고사 세트는 회차 번호 9001부터를 쓴다(기록 Key가 기출 회차와 겹치지 않게). */
export const MOCK_SET_BASE = 9000;
export const isMockSet = (round: number) => round > MOCK_SET_BASE;
export function roundLabel(round: number) {
  return round === 0 ? '실전 모의고사' : isMockSet(round) ? `모의고사 ${round - MOCK_SET_BASE}회` : `${round}회`;
}
export function roundBase(exam: Exam, round: number) {
  return round === 0 ? `${exam.path}/mock` : isMockSet(round) ? `${exam.path}/mock/sets/${round - MOCK_SET_BASE}` : `${exam.path}/rounds/${round}`;
}
