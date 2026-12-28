import type { Change } from './changed-tests.ts';

type Heading = 'Changed tests' | 'Changed checks';

/** Changes without a line of their own under the heading that names them and gives a reason. */
export function findUnexplained(changes: Change[], body: string, heading: Heading): Change[] {
  const lines = section(body, heading);
  return changes.filter(({ title }) => {
    const line = lines.findIndex((text) => text.includes(title) && hasReason(text, title));
    if (line >= 0) lines.splice(line, 1);
    return line < 0;
  });
}

function section(body: string, heading: Heading): string[] {
  const visible = body.replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const parts = visible.split(/^##[ \t]+/m).slice(1);
  const part = parts.find((text) => text.split('\n')[0]?.trim() === heading);
  return part?.split('\n').slice(1) ?? [];
}

/** A few real words beyond the title. Whether the reason is a good one is for the reviewer. */
function hasReason(line: string, title: string): boolean {
  const words = line.replace(title, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.length >= 4;
}
