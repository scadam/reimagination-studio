/** Hebrew and Arabic letters, with their presentation forms. */
const RTL_LETTER = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

/**
 * The direction a piece of content (a name, a paragraph a model wrote, a step on the map) reads in, for its dir attribute, when it is not the
 * direction around it: text with a Hebrew or Arabic letter reads right to left, even when it starts with a product name ("Cowork …");
 * any other text left to right. Undefined when it reads like its surroundings, so they carry on.
 */
export function ownDirection(text: string | undefined, around: 'ltr' | 'rtl'): 'ltr' | 'rtl' | undefined {
  const dir = text && RTL_LETTER.test(text) ? 'rtl' : 'ltr';
  return dir === around ? undefined : dir;
}
