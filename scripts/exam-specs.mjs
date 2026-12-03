// 시험별 데이터 규칙. 앱의 src/domain/exams.ts와 같은 값을 쓴다.
export const examSpecs = {
  adsp: { label: 'ADsP', dir: '', ids: [1, 2, 3], counts: [10, 10, 30], names: null, time: 90, math: true, topic: /^T\d{3}$/ },
  sqld: { label: 'SQLD', dir: 'sqld', ids: [1, 2], counts: [10, 40], names: ['데이터 모델링의 이해', 'SQL 기본 및 활용'], time: 90, math: false, topic: /^S\d{3}$/ },
  bigdata: { label: '빅분기', dir: 'bigdata', ids: [1, 2, 3, 4], counts: [20, 20, 20, 20], names: ['빅데이터 분석 기획', '빅데이터 탐색', '빅데이터 모델링', '빅데이터 결과 해석'], time: 120, math: true, topic: /^B\d{3}$/, mockSets: true },
};
export const subExams = ['sqld', 'bigdata'];
