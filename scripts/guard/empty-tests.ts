import {
  asTestCall,
  children,
  descendants,
  isExpectCall,
  meaning,
  type Node,
  parse,
} from './syntax.ts';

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
  if (node.type === 'CallExpression') {
    // A helper such as expectFed, whether called here or handed to something that calls it.
    const used = [node.callee as Node, ...(node.arguments as Node[])];
    if (used.some(({ type, name }) => type === 'Identifier' && /^expect[A-Z]/.test(String(name)))) {
      return true;
    }
    const subject = descendants(node.callee as Node).find((inner) => isExpectCall(inner));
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
