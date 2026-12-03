import type { Exam } from '../domain/exams';
import { MOCK_SET_BASE, type SubjectOverrides } from '../domain/mockExam';
import type { RoundSummary } from './types';
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** 고정 모의고사 세트 목록. 회차 목록과 같은 모양이고 round는 9001부터다. */
export function isMockSetList(value: unknown, exam: Exam): value is RoundSummary[] {
  return Array.isArray(value) && value.every(s => object(s) && Object.keys(s).every(k => ['round', 'year', 'title', 'questionCount', 'timeLimitMinutes', 'file'].includes(k))
    && Number.isSafeInteger(s.round) && (s.round as number) > MOCK_SET_BASE && Number.isSafeInteger(s.year) && typeof s.title === 'string' && !!s.title.trim()
    && Number.isSafeInteger(s.questionCount) && (s.questionCount as number) > 0 && s.timeLimitMinutes === exam.timeLimitMinutes
    && typeof s.file === 'string' && new RegExp(`^${exam.id}/mock/[1-9]\\d*\\.json$`).test(s.file))
    && new Set(value.map(s => (s as RoundSummary).round)).size === value.length;
}
export function isSubjectOverrides(value: unknown, exam: Exam): value is { formatVersion: 1; questions: SubjectOverrides } {
  return object(value) && value.formatVersion === 1 && object(value.questions) && Object.entries(value.questions).every(([round, list]) =>
    /^[1-9]\d*$/.test(round) && object(list) && Object.entries(list).every(([number, subject]) => /^[1-9]\d*$/.test(number) && exam.subjects.some(s => s.id === subject)));
}
async function json(file: string, signal?: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}${file}`, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('모의고사 자료 HTTP 오류');
  return response.json() as Promise<unknown>;
}
export async function loadMockSets(signal: AbortSignal | undefined, exam: Exam): Promise<RoundSummary[]> {
  if (!exam.mockSetsFile) return [];
  const data = await json(exam.mockSetsFile, signal);
  if (!isMockSetList(data, exam)) throw new Error('모의고사 목록 형식 오류');
  return data;
}
export async function loadSubjectOverrides(signal: AbortSignal | undefined, exam: Exam): Promise<SubjectOverrides | undefined> {
  if (!exam.mockSubjectsFile) return undefined;
  const data = await json(exam.mockSubjectsFile, signal);
  if (!isSubjectOverrides(data, exam)) throw new Error('모의고사 과목 형식 오류');
  return data.questions;
}
