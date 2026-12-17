// The part of i18n that has no strings: shared with the Cloud Functions (functions/src/mail.ts via src/legal.ts).
export type Lang = 'en' | 'es' | 'de'

/** Replace {name} placeholders: fill('{n} lessons', { n: 3 }). */
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
