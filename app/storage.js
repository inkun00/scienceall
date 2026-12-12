export function newProgress() {
  return {
    last: null, demoLast: null, records: {}, demoRecords: {}, activities: {},
    notebook: [], demoNotebook: [], pdfMode: 'analysis', demo: false,
  };
}

// Capture the originating view's mode. A later IndexedDB transaction may
// otherwise write to a different notebook after a mode change in another tab.
const notebookKey = mode => mode === 'demoRecords' ? 'demoNotebook' : 'notebook';
export const notesFor = (progress, mode) => progress[notebookKey(mode)] ?? [];

export function addNotebookEntry(progress, mode, entry) {
  const notes = notesFor(progress, mode);
  const text = entry.text.trim();
  if (!text || notes.some(note => note.text.trim() === text)) return progress;
  return { ...progress, [notebookKey(mode)]: [{ ...entry, text }, ...notes] };
}

export function removeNotebookEntry(progress, mode, id) {
  const notes = notesFor(progress, mode);
  if (!notes.some(note => note.id === id)) return progress;
  return { ...progress, [notebookKey(mode)]: notes.filter(note => note.id !== id) };
}

// Existing gas observations belong to the original lab. Practice sessions
// keep their own observations across the pilot, free lab and quest screens.
export function gasPilotKey(mode, unitId, questId) {
  const path = unitId + '/' + questId;
  return mode === 'demoRecords' ? 'demoRecords/' + path + '/gas-pilot' : 'lab/' + path;
}

export function newRecordId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, '0')).join('');
}

export function restartExperiment(current, experimentRunId, mixing = false) {
  // The mixing and freezing apparatus share a quest but have separate observations.
  if (mixing || current?.waterExperiment === 'mixing') {
    return { ...current, experimentRunId, waterMixture: {} };
  }
  const next = { experimentRunId };
  if (current?.waterMixture) next.waterMixture = current.waterMixture;
  if (Array.isArray(current?.tools)) next.tools = current.tools;
  return next;
}

export function updateExperiment(current, sourceRunId, update) {
  // A running instrument may flush on unmount, or a different tab may still
  // be saving. Check the run inside the IndexedDB transaction as well as React.
  if (sourceRunId !== current?.experimentRunId) return current;
  let next = typeof update === 'function' ? update(current) : update;
  // Instruments can replace their record. The field note belongs to the same run.
  if(current?.fieldStarted && next && !next.fieldStarted &&
      (!next.experimentRunId || next.experimentRunId===sourceRunId))next={...next,fieldStarted:true};
  if (current?.fieldObservation && next && !next.fieldObservation &&
      (!next.experimentRunId || next.experimentRunId === sourceRunId)) {
    next = { ...next, fieldObservation:current.fieldObservation };
  }
  return sourceRunId && !next?.experimentRunId ? { ...next, experimentRunId: sourceRunId } : next;
}

let opening;

function openDatabase() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open('scienceall', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('progress');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('학습 기록 저장소를 열 수 없어요.'));
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

export async function readProgress() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('progress').objectStore('progress').get('student');
    request.onsuccess = () => resolve({ ...newProgress(), ...request.result });
    request.onerror = () => reject(request.error);
  });
}

export async function updateProgress(update) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('progress', 'readwrite');
    const store = tx.objectStore('progress');
    const current = store.get('student');
    let next;
    current.onsuccess = () => {
      try {
        next = update({ ...newProgress(), ...current.result });
        store.put(next, 'student');
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(tx.error);
  });
}
