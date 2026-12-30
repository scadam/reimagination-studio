/** Text as quotes are compared: lower case, plain quotation marks and dashes, single spaces. */
export const normalQuote = (s: string) => s.toLowerCase().replace(/[‘’ʼ`´]/g, "'").replace(/[“”«»„]/g, '"').replace(/[‐-―−]/g, '-').replace(/\s+/g, ' ').trim();

/** A quote is verbatim when every part between ellipses appears in the corpus (made with normalQuote). */
export function verbatim(quote: string, corpus: string): boolean {
  const parts = normalQuote(quote).replace(/^["'\s]+|["'\s]+$/g, '').split(/\s*(?:…|\.\.\.)\s*/).map((p) => p.replace(/^["'\s.,;:]+|["'\s.,;:]+$/g, '')).filter((p) => p.length >= 8);
  return parts.length > 0 && parts.every((p) => corpus.includes(p));
}
