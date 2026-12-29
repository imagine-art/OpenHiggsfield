import { tileGap, tileStepOf } from "./tile-scale.ts"

export type ExploreCells = { card: number; feed: number }

export function exploreCellsOf(
  available: number,
  size: number,
  isRegular: boolean
): ExploreCells {
  const step = tileStepOf(size)
  if (isRegular) {
    return { card: step.width, feed: step.width }
  }
  const room = Math.max(0, available)
  return {
    card: room === 0 ? step.width : Math.min(step.width, room),
    feed: Math.max(
      1,
      Math.floor((room + tileGap) / step.phoneColumns - tileGap)
    ),
  }
}
