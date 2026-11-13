import { useCallback } from 'react'
import { useProgress } from '../progress.ts'
import { translate } from './index.ts'

/** Translator bound to the learner's course language. */
export function useT() {
  const { lang } = useProgress()
  return useCallback((s: string) => translate(lang, s), [lang])
}
