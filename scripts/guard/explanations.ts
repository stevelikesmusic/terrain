import type { ChangedTest } from './changed-tests.ts';

/** Changes without a line of their own under "Changed tests" that names them and gives a reason. */
export function findUnexplained(changes: ChangedTest[], pullRequestBody: string): ChangedTest[] {
  const lines = changedTestsSection(pullRequestBody);
  return changes.filter(({ title }) => {
    const line = lines.findIndex((text) => text.includes(title) && hasReason(text, title));
    if (line >= 0) lines.splice(line, 1);
    return line < 0;
  });
}

function changedTestsSection(body: string): string[] {
  const visible = body.replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const section = /^##\s*Changed tests\s*$([\s\S]*?)(?=^#{1,2}\s|(?![\s\S]))/im.exec(visible);
  return section?.[1]?.split('\n') ?? [];
}

/** A few real words beyond the title. Whether the reason is a good one is for the reviewer. */
function hasReason(line: string, title: string): boolean {
  const words = line.replace(title, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.length >= 4;
}
