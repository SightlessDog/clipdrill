import { XP_PER_LESSON, XP_PER_STEP, type Lesson } from './lessons.ts'

// A higher grade always wins, including when two devices sync.
export const SHOWN = 1, ASSISTED = 2, MASTERED = 3
export type Grades = Record<string, number>
type RecordBook = { done: string[]; grades?: Grades }
export const stepKey = (lesson: Lesson, index: number) => lesson.id + '-' + (lesson.steps[index].key ?? index)
export function grade(p: RecordBook, lesson: Lesson, index: number) {
  return p.grades?.[stepKey(lesson, index)] ?? (p.done.includes(lesson.id) ? MASTERED : 0)
}
export function recordStep(p: RecordBook, lesson: Lesson, index: number, result: number) {
  const prior = grade(p, lesson, index)
  const grades = { ...p.grades, [stepKey(lesson, index)]: Math.max(prior, result) }
  const fresh = prior < ASSISTED && result >= ASSISTED
  const xp = fresh ? (result === ASSISTED ? XP_PER_STEP / 2 : XP_PER_STEP) : 0
  const complete = !p.done.includes(lesson.id) && lesson.steps.every((_, i) => grades[stepKey(lesson, i)] >= ASSISTED)
  const done = complete ? [...p.done, lesson.id] : p.done
  return { grades, done, fresh, xp, complete, gain: xp + (complete ? XP_PER_LESSON : 0) }
}
