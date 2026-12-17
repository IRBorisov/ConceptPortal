import { type AstNode, getNodeText, visitAstDFS } from '../../parsing';
import { TokenID } from '../../rslang';
import { extractGlobals, parseRSLangExpression } from '../../rslang/api';

import { type TransformedConstituent } from './engine';

interface Candidate {
  name: string;
  arity: number;
  blockedBy: Set<string>;
  forwardedTo: Set<string>;
}

interface Edit {
  from: number;
  to: number;
  text: string;
  requires: Candidate;
}

function local(node: AstNode, name: string) {
  return node.typeID === TokenID.ID_LOCAL && getNodeText(node) === name;
}

/** Only the original first parameter immediately following the generated context is eligible. */
function candidateFor(ast: AstNode | null, context: string): Candidate | undefined {
  if (!ast || ast.hasError || ast.typeID !== TokenID.NT_FUNC_DEFINITION) return;
  const args = ast.children[0].children;
  const [first, second] = args;
  if (!second || !local(first.children[0], context)) return;
  const [parameter, domain] = second.children;
  if (
    parameter.typeID !== TokenID.ID_LOCAL ||
    domain.typeID !== TokenID.NT_ENUMERATION ||
    domain.children.length !== 1 ||
    !local(domain.children[0], context)
  )
    return;
  return { name: getNodeText(parameter), arity: args.length, blockedBy: new Set(), forwardedTo: new Set() };
}

/** Plan edits on the projected schema only. No call is changed until every use has been checked. */
export function reduceSingletonParameters(
  rows: TransformedConstituent[],
  context: string,
  invalidAliases: () => Set<string>
): Map<string, string[]> {
  const candidates = new Map<string, Candidate>();
  const roots = new Map<string, AstNode>();
  for (const row of rows) {
    if (row.role !== 'callable') continue;
    const root = parseRSLangExpression(row.definition_formal);
    if (root) roots.set(row.alias, root);
    const candidate = candidateFor(root, context);
    if (candidate) candidates.set(row.alias, candidate);
  }
  const blocked = new Map<string, string[]>();
  if (!candidates.size) return blocked;

  const invalid = invalidAliases();
  const plans = new Map<TransformedConstituent, Edit[]>();
  for (const row of rows) {
    const { alias, definition_formal } = row;
    const own = candidates.get(alias);
    const references = [...extractGlobals(definition_formal)].filter(name => candidates.has(name));
    if (!own && !references.length) continue;
    const root = roots.get(alias) ?? parseRSLangExpression(definition_formal);
    // Unparsed or untouched references must not silently acquire a different arity.
    if (!root || root.hasError || invalid.has(alias) || row.role === 'preserved') {
      own?.blockedBy.add(alias);
      for (const name of references) candidates.get(name)!.blockedBy.add(alias);
      continue;
    }
    const edits: Edit[] = [];
    plans.set(row, edits);
    if (own) {
      const [first, second] = root.children[0].children;
      edits.push({ from: first.to, to: second.to, text: '', requires: own });
    }
    visitAstDFS(root, node => {
      // The analyzer rejects shadowing, and the context name is fresh across all affected rows.
      if (own && local(node, own.name) && node.from >= root.children[0].children[1].to) {
        edits.push({ from: node.from, to: node.to, text: context, requires: own });
      }
      if (node.typeID !== TokenID.NT_FUNC_CALL) return;
      const [head, first, second] = node.children;
      const name = getNodeText(head);
      const callee = candidates.get(name);
      if (!callee) return;
      if (node.children.length !== callee.arity + 1 || !local(first, context)) {
        callee.blockedBy.add(alias);
        return;
      }
      if (!local(second, context)) {
        // F[c, α] is safe only if this caller's own α will be eliminated.
        if (!own || !local(second, own.name)) {
          callee.blockedBy.add(alias);
          return;
        }
        own.forwardedTo.add(name);
      }
      edits.push({ from: first.to, to: second.to, text: '', requires: callee });
    });
  }

  // Propagate failures through chains of forwarded parameters, independently of row order.
  const queue = [...candidates.keys()].filter(name => candidates.get(name)!.blockedBy.size);
  for (const alias of queue) {
    const caller = candidates.get(alias)!;
    for (const name of caller.forwardedTo) {
      const callee = candidates.get(name)!;
      if (!callee.blockedBy.size) queue.push(name);
      callee.blockedBy.add(alias);
    }
  }
  for (const name of queue) blocked.set(name, [...candidates.get(name)!.blockedBy]);
  for (const [row, edits] of plans) {
    const expression = row.definition_formal;
    const parts: string[] = [];
    let cursor = 0;
    for (const edit of edits.sort((a, b) => a.from - b.from)) {
      // A removed argument also removes the substitution nested inside it.
      if (edit.requires.blockedBy.size || edit.from < cursor) continue;
      parts.push(expression.slice(cursor, edit.from), edit.text);
      cursor = edit.to;
    }
    row.definition_formal = parts.join('') + expression.slice(cursor);
  }
  return blocked;
}
