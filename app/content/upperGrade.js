// 각 학기 지도서 5쪽에 제시된 각론 범위. 보완 자료와 출처는 제외한다.
const pagesByUnit = {
  strata: '116–207', light: '208–301', solutions: '302–391', 'human-body': '392–485',
  mixtures: '116–205', weather: '206–307', heat: '308–415', resources: '416–497',
  acids: '116–219', motion: '220–311', 'plant-structures': '312–401', 'earth-motion': '402–499',
  seasons: '116–205', combustion: '206–305', electricity: '306–399', careers: '400–477',
};

function questionFrom([prompt, options, correct]) {
  return { prompt, options, correct };
}

export function upperUnit({ grade, term, key, quests, ...unit }) {
  return {
    ...unit,
    source: { file: '초_과학' + grade + '-' + term + '(정용재)_지도서.pdf', pages: pagesByUnit[key] },
    id: 'g' + grade + '-' + term + '-' + key,
    grade,
    term,
    lessons: quests.map(({ id, concept }) => ({
      id,
      title: concept,
      questIds: [id],
    })),
    quests: quests.map(({ question, transfer, remedy, recheck, ...quest }) => ({
      ...quest,
      activity: { kind: 'observe', prompt: quest.mission },
      question: questionFrom(question),
      transfer: questionFrom(transfer),
      remedy: questionFrom(remedy),
      recheck: questionFrom(recheck),
    })),
  };
}
