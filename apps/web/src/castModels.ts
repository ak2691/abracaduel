// The two networks a class casts with: its hand signs and its shapes. A camera start gets only the class you're playing;
// another class's come when you switch to it, with the camera still running.
import type { ClassId } from './classes'
import { loadEnchanterRecognizer, loadRecognizer, loadSummonRecognizer, type Recognizer } from './recognition'
import { loadEnchanterShapeModel, loadShapeModel, loadSummonShapeModel, type ShapeModel } from './shapes'

export interface CastModels { signs: Recognizer; shapes: ShapeModel }
const LOAD: Record<ClassId, [() => Promise<Recognizer>, () => Promise<ShapeModel>]> = {
  elementalist: [loadRecognizer, loadShapeModel],
  summoner: [loadSummonRecognizer, loadSummonShapeModel],
  enchanter: [loadEnchanterRecognizer, loadEnchanterShapeModel],
}
const RETRY_MS = 2000 // after a failed download, castModels waits this long before the next try

const here: Partial<Record<ClassId, CastModels>> = {}
const asked: Partial<Record<ClassId, number>> = {}

export async function loadCastModels(cls: ClassId): Promise<CastModels> {
  const [signs, shapes] = await Promise.all([LOAD[cls][0](), LOAD[cls][1]()])
  return (here[cls] = { signs, shapes })
}

/** A class's networks if they're here. If not: null, and they're on their way. Cheap enough to ask on every frame. */
export function castModels(cls: ClassId): CastModels | null {
  const got = here[cls]
  if (got) return got
  const now = performance.now()
  if (now - (asked[cls] ?? -Infinity) > RETRY_MS) {
    asked[cls] = now
    loadCastModels(cls).catch(() => {}) // tried again on a later frame
  }
  return null
}
