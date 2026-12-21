import { limits } from '@/utils/constants';

/** Keep result metadata editable while avoiding a mandatory naming step. */
export function resultAlias(source: string, used: readonly string[] = []) {
  const taken = new Set(used);
  for (let number = 1; ; number++) {
    const suffix = number === 1 ? '-R' : '-R' + number;
    const alias = source.slice(0, limits.len_alias - suffix.length) + suffix;
    if (!taken.has(alias)) return alias;
  }
}
