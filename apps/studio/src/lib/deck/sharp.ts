import type SharpFn from 'sharp';

type Sharp = typeof SharpFn;
let loading: Promise<Sharp> | undefined;

/**
 * sharp, loaded when it is first needed. Only server code asks for it, and no module that the browser bundle reaches
 * imports this file.
 */
export function loadSharp(): Promise<Sharp> {
  loading ??= import('sharp').then((m) => ((m as unknown as { default?: Sharp }).default ?? (m as unknown as Sharp)));
  loading.catch(() => { loading = undefined; });
  return loading;
}
