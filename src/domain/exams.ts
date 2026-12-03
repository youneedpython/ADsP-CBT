import type { SubjectId } from '../data/types';
export interface Exam {
  id: 'adsp' | 'sqld' | 'bigdata'; name: string; fullName: string; path: string;
  description: readonly string[]; subjectCount: number; hasPDF: boolean; hasSets: boolean; hasMock: boolean; hasNotes: boolean; math: boolean; topicPattern: RegExp; timeLimitMinutes: number; mockSubjectsFile?: string; mockSetsFile?: string;
  downloadsFile: string; topicsFile: string; roundsFile: string; recordPrefix: string;
  subjects: readonly { id: SubjectId; name: string; questionCount: number }[];
  examples: readonly { correctCounts: readonly number[]; reason: string }[];
}
export const exams: readonly Exam[] = [{
  id: 'adsp', name: 'ADsP', fullName: '데이터분석 준전문가', path: '/adsp',
  description: ['총점 60점 이상, 과목별 40% 이상이면 합격', 'PDF 자료와 핵심 요약 제공'],
  subjectCount: 3, hasPDF: true, hasSets: true, hasMock: true, hasNotes: true, math: true, topicPattern: /^T\d{3}$/, timeLimitMinutes: 90,
  downloadsFile: 'data/downloads.json', topicsFile: 'data/topics.json', roundsFile: 'data/rounds.json', recordPrefix: 'adsp-cbt:v1',
  subjects: [{ id: 1, name: '데이터 이해', questionCount: 10 }, { id: 2, name: '데이터 분석 기획', questionCount: 10 }, { id: 3, name: '데이터 분석', questionCount: 30 }],
  examples: [
    { correctCounts: [8, 5, 17], reason: '총점 60점이고 세 과목 모두 최소 정답을 넘었습니다.' },
    { correctCounts: [9, 3, 21], reason: '총점은 넘었지만 2과목이 3문항이라 과락입니다.' },
    { correctCounts: [4, 4, 12], reason: '과락은 없지만 총점이 60점에 못 미칩니다. 최소 정답만으로는 합격할 수 없습니다.' },
  ],
}, {
  id: 'sqld', name: 'SQLD', fullName: 'SQL 개발자', path: '/sqld',
  description: ['총점 60점 이상, 과목별 40% 이상이면 합격', '회차별 PDF 문제지 제공'],
  subjectCount: 2, hasPDF: true, hasSets: true, hasMock: true, hasNotes: false, math: false, topicPattern: /^S\d{3}$/, timeLimitMinutes: 90,
  downloadsFile: 'data/sqld/downloads.json', topicsFile: 'data/sqld/topics.json', roundsFile: 'data/sqld/rounds.json', recordPrefix: 'cbt:v1:sqld',
  subjects: [{ id: 1, name: '데이터 모델링의 이해', questionCount: 10 }, { id: 2, name: 'SQL 기본 및 활용', questionCount: 40 }],
  examples: [
    { correctCounts: [5, 25], reason: '총점 60점이고 두 과목 모두 최소 정답을 넘었습니다.' },
    { correctCounts: [3, 30], reason: '총점은 넘었지만 1과목이 3문항이라 과락입니다.' },
    { correctCounts: [4, 16], reason: '과락은 없지만 총점이 60점에 못 미칩니다. 최소 정답만으로는 합격할 수 없습니다.' },
  ],
}, {
  id: 'bigdata', name: '빅분기', fullName: '빅데이터분석기사', path: '/bigdata',
  description: ['총점 60점 이상, 과목별 40% 이상이면 합격', '회차별 PDF 문제지 제공'],
  subjectCount: 4, hasPDF: true, hasSets: true, hasMock: true, hasNotes: false, math: true, topicPattern: /^B\d{3}$/, timeLimitMinutes: 120, mockSubjectsFile: 'data/bigdata/mock-subjects.json', mockSetsFile: 'data/bigdata/mocks.json',
  downloadsFile: 'data/bigdata/downloads.json', topicsFile: 'data/bigdata/topics.json', roundsFile: 'data/bigdata/rounds.json', recordPrefix: 'cbt:v1:bigdata',
  subjects: [{ id: 1, name: '빅데이터 분석 기획', questionCount: 20 }, { id: 2, name: '빅데이터 탐색', questionCount: 20 }, { id: 3, name: '빅데이터 모델링', questionCount: 20 }, { id: 4, name: '빅데이터 결과 해석', questionCount: 20 }],
  examples: [
    { correctCounts: [10, 12, 13, 13], reason: '총점 60점이고 네 과목 모두 최소 정답을 넘었습니다.' },
    { correctCounts: [7, 18, 18, 18], reason: '총점은 넘었지만 1과목이 7문항이라 과락입니다.' },
    { correctCounts: [8, 8, 8, 8], reason: '과락은 없지만 총점이 60점에 못 미칩니다. 최소 정답만으로는 합격할 수 없습니다.' },
  ],
}];
export function examById(id: string) {
  return exams.find(exam => exam.id === id);
}
export function examAtPath(path: string) {
  return exams.find(exam => path === exam.path || path.startsWith(`${exam.path}/`));
}
