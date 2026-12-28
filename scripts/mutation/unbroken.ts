import { type Node, parse } from '../guard/syntax.ts';

/** What Stryker's JSON report says about each file. */
export interface Report {
  files: Record<string, { mutants: unknown[] }>;
}

/** Rules that Stryker found no way to break, so their tests proved nothing. */
export function findUnbroken(files: string[], report: Report): string[] {
  return files.filter((file) => !report.files[file]?.mutants.length);
}

/** Whether a file does anything, rather than only describing types, listing words or passing on other files. */
export function hasRules(source: string): boolean {
  return parse(source, 'rule.ts').some((statement: Node) => {
    if (statement.type === 'ImportDeclaration' || statement.source) return false;
    const declared = (statement.declaration as Node | undefined) ?? statement;
    return !/^TS(Interface|TypeAlias)Declaration$/.test(declared.type) && !isWordList(declared);
  });
}

/** Constants such as `['skin', 'fur'] as const`. Stryker treats them as types, so it never breaks them. */
function isWordList(statement: Node): boolean {
  if (statement.type !== 'VariableDeclaration') return false;
  return (statement.declarations as Node[]).every(({ id, init }) => {
    const value = init as Node | null;
    const type = value?.typeAnnotation as Node | undefined;
    const isConst =
      value?.type === 'TSAsExpression' && (type?.typeName as Node | undefined)?.name === 'const';
    return (id as Node).type === 'Identifier' && isConst && isOnlyWords(value.expression as Node);
  });
}

/** Plain text, or lists and objects of it. Anything else, such as a number or a function, is a rule. */
function isOnlyWords(node: Node | null): boolean {
  switch (node?.type) {
    case 'Literal':
      return typeof node.value === 'string';
    case 'ArrayExpression':
      return (node.elements as (Node | null)[]).every(isOnlyWords);
    case 'ObjectExpression':
      return (node.properties as Node[]).every(
        ({ type, computed, key, value }) =>
          type === 'Property' &&
          !computed &&
          ((key as Node).type === 'Identifier' || isOnlyWords(key as Node)) &&
          isOnlyWords(value as Node),
      );
    default:
      return false;
  }
}
