import { readFileSync } from 'node:fs';

import { projectRelativization } from '../src/library/relativization';
import { analyzeConstituentType, buildFormalDependencyGraph } from '../src/library/rsform-api';
import { RSLangAnalyzer } from '../src/rslang';

type Row = Parameters<typeof analyzeConstituentType>[0] & { id: number };
interface ProjectionRequest {
  source: Parameters<typeof projectRelativization>[0];
  options: Parameters<typeof projectRelativization>[1];
}
interface RefreshCheck {
  before: Row[];
  after: Row[];
  local: number[];
}

function validDefinitions(rows: Row[]) {
  const analyzer = new RSLangAnalyzer();
  const byID = new Map(rows.map(row => [row.id, row]));
  const valid = new Set<number>();
  for (const id of buildFormalDependencyGraph(rows).topologicalOrder()) {
    const { parse, isManualMismatch } = analyzeConstituentType(byID.get(id)!, analyzer);
    if (parse.success && !isManualMismatch) valid.add(id);
  }
  return valid;
}

function brokenReferences({ before, after, local }: RefreshCheck) {
  const previous = validDefinitions(before);
  const current = validDefinitions(after);
  return local.filter(id => previous.has(id) && !current.has(id));
}

const request = JSON.parse(readFileSync(0, 'utf8')) as ProjectionRequest | RefreshCheck;
const started = performance.now();
const projection =
  'before' in request ? brokenReferences(request) : projectRelativization(request.source, request.options);
if (process.argv.includes('--profile')) {
  process.stderr.write(JSON.stringify({ nodeMs: performance.now() - started, peakRSSKiB: process.resourceUsage().maxRSS }));
}
process.stdout.write(JSON.stringify(projection));
