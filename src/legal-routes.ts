export const TERMS_VERSION = '2026-11-17'
export type DocId = 'imprint' | 'privacy' | 'terms'
export const isDocId = (s: string | undefined): s is DocId => s === 'imprint' || s === 'privacy' || s === 'terms'
