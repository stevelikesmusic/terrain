import { parseSync } from 'vite';

export interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'type' in value;

/** Everything in the comments of a file. */
export const comments = (source: string, file: string) =>
  parseSync(file, source)
    .comments.map(({ value }) => value)
    .join('\n');

export function parse(source: string, file: string): Node[] {
  const { program, errors } = parseSync(file, source);
  if (errors.length > 0) throw new Error(errors.map(({ message }) => message).join('\n'));
  return program.body as unknown as Node[];
}

export function children(node: Node): Node[] {
  return Object.values(node).flat().filter(isNode);
}

export function descendants(node: Node): Node[] {
  return [node, ...children(node).flatMap(descendants)];
}

/** The meaning of some code, ignoring position, formatting, quotes and comments. */
export function meaning(value: unknown): string {
  const ignored = new Set(['start', 'end', 'raw']);
  return JSON.stringify(value, (key, inner) => {
    if (ignored.has(key)) return undefined;
    return typeof inner === 'bigint' ? `${inner}n` : inner;
  });
}

export interface TestCall {
  kind: 'test' | 'group';
  title: string;
  call: Node;
  /** What is being called, such as `test`, `test.skip` or `test.each(...)`, without any table. */
  callee: string;
  /** The rows of `test.each([...])`. */
  rows: Node[];
  /** The statements inside the test or group. */
  body: Node[];
}

/** Reads a statement such as `test('title', () => { ... })` or `describe(...)`. */
export function asTestCall(statement: Node, source: string): TestCall | undefined {
  const call = statement.expression as Node | undefined;
  if (statement.type !== 'ExpressionStatement' || call?.type !== 'CallExpression') return undefined;

  const callee = call.callee as Node;
  const base = descendants(callee).find(({ type }) => type === 'Identifier')?.name as string;
  if (!['test', 'it', 'describe', 'suite'].includes(base)) return undefined;

  const isGroup =
    base === 'describe' || base === 'suite' || (callee.property as Node)?.name === 'describe';

  const [title, ...rest] = call.arguments as Node[];
  const body = rest.find(({ type }) => /Function/.test(type))?.body as Node | undefined;
  if (isGroup && !body) return undefined;
  // Playwright has calls such as test.beforeEach(() => ...) and test.use({ ... }), which have no title.
  if (!title || /Function|ObjectExpression/.test(title.type)) return undefined;

  const table = callee.type === 'CallExpression' ? (callee.arguments as Node[])[0] : undefined;
  const rows = table ? unwrap(table) : undefined;
  const hasRows = rows?.type === 'ArrayExpression';
  return {
    kind: isGroup ? 'group' : 'test',
    title: title.type === 'Literal' ? String(title.value) : source.slice(title.start, title.end),
    call,
    callee: meaning(hasRows ? callee.callee : callee),
    rows: hasRows ? (rows.elements as Node[]) : [],
    body: body?.type === 'BlockStatement' ? (body.body as Node[]) : body ? [body] : [],
  };
}

/** Removes `as const` and similar from around an expression. */
function unwrap(node: Node): Node {
  return node.type.startsWith('TS') && isNode(node.expression) ? unwrap(node.expression) : node;
}

export function isExpectCall(node: Node): boolean {
  const callee = node.callee as Node | undefined;
  return node.type === 'CallExpression' && callee?.name === 'expect';
}

/** `expect.poll(() => value)`, which asks again and again until the matcher after it passes. */
export function isPoll(node: Node): boolean {
  const callee = node.callee as Node | undefined;
  return (
    node.type === 'CallExpression' &&
    callee?.type === 'MemberExpression' &&
    (callee.object as Node).name === 'expect' &&
    (callee.property as Node).name === 'poll'
  );
}
