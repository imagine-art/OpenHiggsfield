import {
  FeedStacks,
  feedColumnsOf,
  packStacks,
  SizedStacks,
} from "./media-feed-stacks.tsx"
import type { MediaFeedLayout } from "./media-feed.generated.ts"
import { edgeMaskOf, useScrollEnds } from "./use-scroll-ends.ts"
import { IconButton } from "@openhiggsfield/ui"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import {
  Children,
  type ReactElement,
  type ReactNode,
  useRef,
} from "react"

type MediaFeedContent = "media" | "presets"

type RowLabels = {
  previous: string
  next: string
}

const rowFade = "var(--spacing-s12)"

function FeedRow({
  labels,
  cellWidth,
  children,
}: {
  labels: RowLabels | undefined
  cellWidth: number | undefined
  children: ReactNode
}): ReactElement {
  const row = useRef<HTMLDivElement>(null)
  const { ends, update } = useScrollEnds(row)
  const items = Children.toArray(children)
  const move = (direction: 1 | -1): void => {
    const element = row.current
    const first = element?.firstElementChild
    const step = first instanceof HTMLElement ? first.offsetWidth : 0
    element?.scrollBy({
      left: direction * step,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    })
  }
  return (
    <div className="relative">
      <div
        ref={row}
        data-slot="media-feed-items"
        data-stacks="row"
        onScroll={update}
        style={edgeMaskOf(ends, rowFade)}
      >
        {items.map((item, place) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: a tile's place in the row is its identity
            key={place}
            data-slot="media-feed-cell"
            className="min-w-0"
            style={cellWidth === undefined ? undefined : { width: cellWidth }}
          >
            {item}
          </div>
        ))}
      </div>
      {labels === undefined ? null : (
        <>
          <RowStep
            end="start"
            label={labels.previous}
            isShown={ends.start}
            onPress={() => move(-1)}
          />
          <RowStep
            end="end"
            label={labels.next}
            isShown={ends.end}
            onPress={() => move(1)}
          />
        </>
      )}
    </div>
  )
}

function RowStep({
  end,
  label,
  isShown,
  onPress,
}: {
  end: "start" | "end"
  label: string
  isShown: boolean
  onPress: () => void
}): ReactElement {
  return (
    <span
      data-slot={end === "start" ? "media-feed-previous" : "media-feed-next"}
      hidden={!isShown}
    >
      <IconButton label={label} onClick={onPress}>
        {end === "start" ? (
          <ChevronLeftIcon aria-hidden="true" />
        ) : (
          <ChevronRightIcon aria-hidden="true" />
        )}
      </IconButton>
    </span>
  )
}

type MediaFeedProps = {
  label: string
  layout?: MediaFeedLayout
  header?: ReactNode
  viewAll?: ReactNode
  content?: MediaFeedContent
  rowLabels?: RowLabels
  cellWidth?: number
  isClipped?: boolean
  children: ReactNode
  className?: string
}

function FeedItems({
  layout,
  content,
  rowLabels,
  cellWidth,
  children,
}: Pick<MediaFeedProps, "rowLabels" | "cellWidth" | "children"> & {
  layout: MediaFeedLayout
  content: MediaFeedContent
}): ReactElement {
  if (content === "presets") {
    return <FeedStacks form="presets">{children}</FeedStacks>
  }
  if (layout === "row") {
    return (
      <FeedRow labels={rowLabels} cellWidth={cellWidth}>
        {children}
      </FeedRow>
    )
  }
  if (cellWidth !== undefined) {
    return <SizedStacks cellWidth={cellWidth}>{children}</SizedStacks>
  }
  return <FeedStacks form="masonry">{children}</FeedStacks>
}

function MediaFeed({
  label,
  layout = "masonry",
  content = "media",
  header,
  viewAll,
  rowLabels,
  cellWidth,
  isClipped = false,
  children,
  className,
}: MediaFeedProps): ReactElement {
  const isWindowed =
    layout === "masonry" && (viewAll !== undefined || isClipped)
  return (
    <section
      aria-label={label}
      data-slot="media-feed"
      data-layout={layout}
      data-content={content}
      className={className}
    >
      {header === undefined ? null : (
        <div data-slot="media-feed-header" className="mb-s6">
          {header}
        </div>
      )}
      <div
        data-slot="media-feed-window"
        data-windowed={isWindowed ? "" : undefined}
      >
        <FeedItems
          layout={layout}
          content={content}
          {...(rowLabels === undefined ? {} : { rowLabels })}
          {...(cellWidth === undefined ? {} : { cellWidth })}
        >
          {children}
        </FeedItems>
        {isWindowed ? (
          <div
            data-slot="media-feed-fade"
            className="pointer-events-none absolute inset-x-0 bottom-0 flex h-feed-fade items-end justify-center bg-linear-to-t from-(--ground) to-transparent pb-s12"
          >
            {viewAll}
          </div>
        ) : null}
      </div>
      {viewAll !== undefined && !isWindowed ? (
        <div data-slot="media-feed-foot" className="mt-s6 flex justify-center">
          {viewAll}
        </div>
      ) : null}
    </section>
  )
}

export type { MediaFeedContent, MediaFeedProps, RowLabels }
export { FeedStacks, feedColumnsOf, MediaFeed, packStacks }
