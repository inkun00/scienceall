export function newProgress() {
  return { last: null, records: {}, demoRecords: {}, activities: {}, notebook: [], pdfMode: 'analysis', demo: false };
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
  const next = typeof update === 'function' ? update(current) : update;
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
