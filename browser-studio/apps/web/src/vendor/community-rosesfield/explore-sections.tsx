import { type ReactElement, type ReactNode, useRef, useState } from "react"
import { useInView } from "./use-in-view.ts"
import { MediaFeed } from "./media-feed.tsx"

type VisualEntry = { group: string; card: ReactElement }

export function Reveal({ children }: { children: ReactNode }): ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const [isShown, setShown] = useState(
    () => typeof IntersectionObserver === "undefined"
  )
  useInView(box, (isInView) => {
    if (isInView) {
      setShown(true)
    }
  })
  return (
    <div
      ref={box}
      data-slot="explore-reveal"
      data-arrival={isShown ? "shown" : "waiting"}
    >
      {children}
    </div>
  )
}

const sourceGap = 6

function groupsAround(placed: readonly VisualEntry[], at: number): Set<string> {
  return new Set(
    placed
      .slice(Math.max(0, at - sourceGap + 1), at + sourceGap - 1)
      .map((entry) => entry.group)
  )
}

function placeApart(placed: VisualEntry[], entry: VisualEntry): boolean {
  const group = entry.group
  for (let at = placed.length; at >= 0; at -= 1) {
    if (!groupsAround(placed, at).has(group)) {
      placed.splice(at, 0, entry)
      return true
    }
  }
  return false
}

function spreadSources(entries: readonly VisualEntry[]): VisualEntry[] {
  const placed: VisualEntry[] = []
  const deferred: VisualEntry[] = []
  for (const entry of entries) {
    const near = groupsAround(placed, placed.length)
    if (near.has(entry.group)) {
      deferred.push(entry)
    } else {
      placed.push(entry)
    }
  }
  for (const entry of deferred) {
    if (!placeApart(placed, entry)) {
      placed.push(entry)
    }
  }
  return placed
}

type SizedFeedProps = {
  label: string
  header: ReactNode
  entries: readonly VisualEntry[]
  cellWidth?: number
}

export function ShowcaseFeed({
  entries,
  cellWidth,
  label,
  header,
}: SizedFeedProps): ReactNode {
  const examples = spreadSources(entries)
  if (examples.length === 0) {
    return null
  }
  return (
    <Reveal>
      <MediaFeed
        label={label}
        {...(cellWidth === undefined ? {} : { cellWidth })}
        header={header}
      >
        {examples.map((entry) => entry.card)}
      </MediaFeed>
    </Reveal>
  )
}
