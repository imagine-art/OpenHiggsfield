import { Button, IconButton } from "@openhiggsfield/ui"
import { PlusIcon, SquareIcon, XIcon } from "lucide-react"
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
} from "react"

type PromptAttachment = {
  id: string
  src: string
  alt: string
  caption?: string
}

type PromptSlot = {
  id: string
  label: string
  note?: string
  items: ReadonlyArray<PromptAttachment>
  addLabel: string
  onAdd?: (() => void) | undefined
}

type PromptStop = {
  label: string
  onStop: () => void
}

type PromptBarProps = {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  label: string
  placeholder: string
  submitLabel: string
  removeLabel: string
  attachments?: ReadonlyArray<PromptAttachment>
  onRemoveAttachment?: (id: string) => void
  slots?: ReadonlyArray<PromptSlot> | undefined
  leading?: ReactNode
  chips?: ReactNode
  tray?: ReactNode
  notices?: ReactNode
  price?: ReactNode
  submitValue?: ReactNode
  submitName?: string | undefined
  submitIcon?: ReactNode
  busy?: boolean
  stop?: PromptStop | undefined
  placement?: "inline" | "dock"
  prompt?: "shown" | "none"
  className?: string
}

const fieldClass = "input"
const bodyClass = "stack"
const placements = { inline: "stack", dock: "stack dock" }
const cn = (...parts:(string | undefined)[]) => parts.filter(Boolean).join(" ")

function Composer({children, className}: {children: ReactNode; className: string; floating:boolean}) {
  return <div className={className}>{children}</div>
}

function ComposerToolbar({children}: {children: ReactNode; className?: string}) {
  return <div className="row wrap">{children}</div>
}
const ComposerChips = ComposerToolbar

function GenerateButton(props: {
  label: string; icon?: ReactNode; busy?: boolean; onClick: () => void; price?: ReactNode;
  form: string; className: string; priceKind?: string; "aria-label"?: string
}) {
  return <Button tone="lime" aria-label={props["aria-label"]} onClick={props.onClick} disabled={props.busy}>
    {props.icon}{props.label}{props.price}
  </Button>
}

function AttachmentThumb({
  attachment,
  removeLabel,
  onRemove,
}: {
  attachment: PromptAttachment
  removeLabel: string
  onRemove?: ((id: string) => void) | undefined
}): ReactElement {
  return (
    <li className="relative flex shrink-0 flex-col gap-s1">
      <img
        src={attachment.src}
        alt={attachment.alt}
        className="size-thumb rounded-dense bg-(--tint) object-cover"
      />
      {attachment.caption === undefined ? null : (
        <span className="max-w-thumb truncate text-caption text-ink-muted">
          {attachment.caption}
        </span>
      )}
      {onRemove === undefined ? null : (
        <IconButton
          label={removeLabel}
          className="absolute top-s1 right-s1"
          onClick={() => onRemove(attachment.id)}
        >
          <XIcon aria-hidden="true" />
        </IconButton>
      )}
    </li>
  )
}

function isSubmitKey(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return (
    event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
  )
}

function PromptTray({
  attachments,
  removeLabel,
  onRemoveAttachment,
}: PromptBarProps): ReactNode {
  if (attachments === undefined || attachments.length === 0) {
    return null
  }
  return (
    <ul
      data-slot="composer-attachments"
      className="flex gap-s2 overflow-x-auto"
    >
      {attachments.map((attachment) => (
        <AttachmentThumb
          key={attachment.id}
          attachment={attachment}
          removeLabel={removeLabel}
          onRemove={onRemoveAttachment}
        />
      ))}
    </ul>
  )
}

function SlotAdd({
  label,
  onAdd,
}: {
  label: string
  onAdd: () => void
}): ReactElement {
  return (
    <li className="flex shrink-0">
      <IconButton
        label={label}
        className="size-thumb rounded-dense bg-(--tint) hover:text-ink in-data-[density=composer]:size-thumb"
        onClick={onAdd}
      >
        <PlusIcon aria-hidden="true" />
      </IconButton>
    </li>
  )
}

function SlotGroup({
  slot,
  removeLabel,
  onRemoveAttachment,
}: {
  slot: PromptSlot
  removeLabel: string
  onRemoveAttachment?: ((id: string) => void) | undefined
}): ReactElement {
  return (
    <section
      aria-label={slot.label}
      data-slot="composer-slot"
      className="flex min-w-0 flex-col gap-s1_5 rounded-cell bg-(--well) p-s2"
    >
      <span className="flex min-w-0 gap-s1 text-caption">
        <span className="truncate text-ink">{slot.label}</span>
        {slot.note === undefined ? null : (
          <span className="shrink-0 text-ink-muted">{slot.note}</span>
        )}
      </span>
      <ul className="flex gap-s2 overflow-x-auto">
        {slot.items.map((attachment) => (
          <AttachmentThumb
            key={attachment.id}
            attachment={attachment}
            removeLabel={removeLabel}
            onRemove={onRemoveAttachment}
          />
        ))}
        {slot.onAdd === undefined ? null : (
          <SlotAdd label={slot.addLabel} onAdd={slot.onAdd} />
        )}
      </ul>
    </section>
  )
}

function PromptSlots({
  slots,
  removeLabel,
  onRemoveAttachment,
}: PromptBarProps): ReactNode {
  if (slots === undefined || slots.length === 0) {
    return null
  }
  return (
    <div data-slot="composer-slots" className="flex flex-wrap gap-s2">
      {slots.map((slot) => (
        <SlotGroup
          key={slot.id}
          slot={slot}
          removeLabel={removeLabel}
          onRemoveAttachment={onRemoveAttachment}
        />
      ))}
    </div>
  )
}

function Toolbar({ leading, chips }: PromptBarProps): ReactElement {
  return (
    <ComposerToolbar className="mt-auto ps-s2 [grid-area:tools]">
      {leading}
      {chips === undefined ? null : <ComposerChips>{chips}</ComposerChips>}
    </ComposerToolbar>
  )
}

function useGrowingField(
  field: RefObject<HTMLTextAreaElement | null>,
  value: string
): void {
  useLayoutEffect(() => {
    const element = field.current
    if (element === null || element.value !== value) {
      return
    }
    const from = element.style.height
    element.style.height = "auto"
    const to = `${element.scrollHeight}px`
    element.style.height = from === "" ? to : from
    if (from !== "" && from !== to) {
      void element.offsetHeight
      element.style.height = to
    }
  }, [field, value])
}

function PromptField({
  props,
  onSubmit,
}: {
  props: PromptBarProps
  onSubmit: () => void
}): ReactElement {
  const field = useRef<HTMLTextAreaElement>(null)
  useGrowingField(field, props.value)
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (isSubmitKey(event)) {
      event.preventDefault()
      onSubmit()
    }
  }
  return (
    <div data-slot="composer-prompt" className="flex items-start">
      <textarea
        ref={field}
        rows={1}
        aria-label={props.label}
        placeholder={props.placeholder}
        value={props.value}
        onChange={(event) => props.onValueChange(event.target.value)}
        onKeyDown={onKeyDown}
        className={fieldClass}
      />
    </div>
  )
}

const submitPlace = "self-center [grid-area:send] @regular:self-end"

function Submit({
  props,
  busy,
  onSubmit,
}: {
  props: PromptBarProps
  busy: boolean
  onSubmit: () => void
}): ReactElement {
  if (props.stop !== undefined) {
    return (
      <GenerateButton
        form="tile"
        className={submitPlace}
        label={props.stop.label}
        icon={<SquareIcon aria-hidden="true" className="fill-current" />}
        onClick={props.stop.onStop}
      />
    )
  }
  return (
    <GenerateButton
      form="tile"
      className={submitPlace}
      label={props.submitLabel}
      icon={props.submitIcon}
      price={props.submitValue ?? props.price}
      priceKind={props.submitValue === undefined ? "note" : "figure"}
      busy={busy}
      onClick={onSubmit}
      aria-label={props.submitName}
    />
  )
}

function PromptBar(props: PromptBarProps): ReactElement {
  const busy = props.busy === true
  const placement = props.placement ?? "inline"
  const submit = (): void => {
    if (!busy && props.stop === undefined) {
      props.onSubmit()
    }
  }
  return (
    <Composer
      data-bar="prompt"
      data-placement={placement}
      floating={placement === "dock"}
      className={cn(placements[placement], props.className)}
    >
      {props.tray === undefined ? null : (
        <div data-slot="composer-tray">{props.tray}</div>
      )}
      <div data-slot="prompt-body" className={bodyClass}>
        <div className="flex min-w-0 flex-col gap-s2 [grid-area:content]">
          {props.slots === undefined ? (
            <PromptTray {...props} />
          ) : (
            <PromptSlots {...props} />
          )}
          {props.prompt === "none" ? null : (
            <PromptField props={props} onSubmit={submit} />
          )}
          {props.notices === undefined ? null : (
            <div data-slot="composer-notices">{props.notices}</div>
          )}
        </div>
        <Toolbar {...props} />
        <Submit props={props} busy={busy} onSubmit={submit} />
      </div>
    </Composer>
  )
}

export type { PromptAttachment, PromptBarProps, PromptSlot, PromptStop }
export { PromptBar }
