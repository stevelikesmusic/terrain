import {
  asTestCall,
  children,
  descendants,
  isExpectCall,
  isPoll,
  type Node,
  parse,
} from './syntax.ts';

const testNames = /^(test|it|describe|suite)$/;
const playwrightSettings = /^((before|after)(Each|All)|use|setTimeout)$/;

/** Ways a test can hide from the guard or pass whatever happens. */
export function findUnsafeTests(source: string, file = 'a.test.ts'): string[] {
  const program = parse(source, file);
  const everything = program.flatMap(descendants);
  const problems: string[] = [];

  if (!program.every((statement) => isReadable(statement, source))) {
    problems.push('the guard cannot read these tests: write test(...) or test.each(...) directly');
  }
  if (everything.some(swallowsFailure)) {
    problems.push('a failing expectation would be caught and ignored');
  }
  if (everything.some((node) => /Snapshot$|^toHaveScreenshot$/.test(propertyOf(node)))) {
    problems.push('snapshots are not allowed: name the behavior you expect');
  }
  return problems;
}

/** Whether every test in a statement is one the guard can find and compare. */
function isReadable(statement: Node, source: string): boolean {
  if (statement.type === 'ImportDeclaration') {
    return (statement.specifiers as Node[]).every((name) => !hidesTests(name, statement));
  }
  const found = asTestCall(statement, source);
  if (found?.kind === 'test') return true;
  if (found) return found.body.every((inner) => isReadable(inner, source));
  return !mentionsTests(statement);
}

function hidesTests({ type, imported, local }: Node, { source }: Node): boolean {
  if (type === 'ImportNamespaceSpecifier') {
    return /^(vitest|@playwright\/test)$/.test(String((source as Node).value));
  }
  const name = String((imported as Node | undefined)?.name);
  return testNames.test(name) && (local as Node).name !== name;
}

function mentionsTests(node: Node): boolean {
  if (node.type === 'CallExpression') {
    const { object, property } = node.callee as Node;
    const isSetting = playwrightSettings.test(String((property as Node | undefined)?.name));
    if ((object as Node | undefined)?.name === 'test' && isSetting) return false;
  }
  if (node.type === 'Identifier') return testNames.test(String(node.name));
  // In { test: 1 } and settings.test, the word is only a label.
  const label = node.computed ? undefined : (node.key ?? node.property);
  return children(node).some((inner) => inner !== label && mentionsTests(inner));
}

function swallowsFailure(node: Node): boolean {
  if (node.type === 'TryStatement') return Boolean(node.handler) && expects(node.block as Node);
  const handler = propertyOf(node.callee as Node | undefined);
  const catches =
    handler === 'catch' || (handler === 'then' && (node.arguments as Node[]).length > 1);
  return catches && expects(node.callee as Node);
}

const expects = (node: Node) =>
  descendants(node).some((inner) => isExpectCall(inner) || isPoll(inner));

const propertyOf = (node: Node | undefined) =>
  node?.type === 'MemberExpression' ? String((node.property as Node).name) : '';
