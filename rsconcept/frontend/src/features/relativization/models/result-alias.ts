import { limits } from '@/utils/constants';

/** HTML maxlength counts UTF-16 units. Keep the last character whole. */
export function truncateMetadata(value: string, limit: number) {
  const last = value.charCodeAt(limit - 1);
  return value.slice(0, last >= 0xd800 && last <= 0xdbff ? limit - 1 : limit);
}

/** Keep result metadata editable while avoiding a mandatory naming step. */
export function resultAlias(source: string, used: readonly string[] = []) {
  const taken = new Set(used);
  for (let number = 1; ; number++) {
    const suffix = number === 1 ? '-R' : '-R' + number;
    const alias = truncateMetadata(source, limits.len_alias - suffix.length) + suffix;
    if (!taken.has(alias)) return alias;
  }
}
