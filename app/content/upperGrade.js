function questionFrom([prompt, options, correct]) {
  return { prompt, options, correct };
}

export function upperUnit({ grade, term, key, quests, ...unit }) {
  return {
    ...unit,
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
