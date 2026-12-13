import { caseFold } from 'unicode-case-folding';

/** Map the first case-insensitive match to UTF-16 offsets in the original text. */
export function findContextMatch(text: string, query: string) {
  const needle = caseFold(query.trim());
  if (!needle) return null;
  const index = caseFold(text).indexOf(needle);
  if (index < 0) return null;

  // A folded match may start or end inside an expansion such as ß → ss.
  let start = 0;
  let end = 0;
  let foldedOffset = 0;
  for (const char of text) {
    foldedOffset += caseFold(char).length;
    end += char.length;
    if (foldedOffset <= index) start = end;
    if (foldedOffset >= index + needle.length) return { start, end };
  }
  return null;
}
