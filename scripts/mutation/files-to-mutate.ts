/** The rules in `shared` whose code or tests changed. Their tests must notice when they break. */
export function whatToMutate(
  changed: string[],
  existing: string[],
  _changedLines: (file: string) => string[],
): string[] {
  const rules = changed
    .filter((file) => file.startsWith('shared/') && file.endsWith('.ts'))
    .map((file) => file.replace(/\.(test|spec)\.ts$/, '.ts'))
    .filter((file) => existing.includes(file));
  return [...new Set(rules)];
}
