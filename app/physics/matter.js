let engine;

export function loadMatter() {
  engine ??= import('matter-js').then(({ default: Matter }) => Matter).catch((error) => {
    engine = undefined;
    throw error;
  });
  return engine;
}
