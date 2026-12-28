import { asTestCall, children, descendants, meaning, type Node, parse } from './syntax.ts';

/** Tests that cannot fail, because nothing they check comes from the code under test. */
export function findEmptyTests(source: string, file = 'test.ts'): { title: string }[] {
  return findIn(parse(source, file));

  function findIn(statements: Node[]): { title: string }[] {
    return statements.flatMap((statement) => {
      const found = asTestCall(statement, source);
      if (!found) return [];
      if (found.kind === 'group') return findIn(found.body);
      return found.body.some(checksSomething) ? [] : [{ title: found.title }];
    });
  }
}

function checksSomething(node: Node): boolean {
  if (isCallTo(node, /^expect.+/)) return true; // A helper such as expectFed(creature).
  if (node.type === 'CallExpression') {
    const subject = descendants(node.callee as Node).find((inner) => isCallTo(inner, /^expect$/));
    if (subject) {
      const [actual] = subject.arguments as Node[];
      const [expected] = node.arguments as Node[];
      return (
        actual !== undefined &&
        actual.type !== 'Literal' &&
        (expected === undefined || meaning(actual) !== meaning(expected))
      );
    }
  }
  return children(node).some(checksSomething);
}

function isCallTo(node: Node, name: RegExp): boolean {
  const callee = node.callee as Node | undefined;
  return node.type === 'CallExpression' && name.test(String(callee?.name));
}
