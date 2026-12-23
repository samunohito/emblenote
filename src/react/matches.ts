/** 全角・半角と大文字・小文字を区別しない部分一致 */
export function matches(text: string, query: string) {
  return normalize(text).includes(normalize(query.trim()))
}

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase()
}
