import { Button, Dialog, MenuItem, Pop } from "@openhiggsfield/ui"
import { EllipsisIcon } from "lucide-react"
import { type FormEvent, type ReactElement, useState } from "react"
import { type Conversation, useChange, useStudio } from "./host.ts"

export type ConversationDialog = "rename" | "delete" | null

const titleMax = 120

function RenameDialog({
  conversation,
  open,
  onOpenChange,
}: {
  conversation: Conversation
  open: boolean
  onOpenChange: (open: boolean) => void
}): ReactElement {
  const [title, setTitle] = useState(conversation.title ?? "")
  const [isEmpty, setEmpty] = useState(false)
  const update = useChange(conversation.id)
  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (title.trim() === "") {
      setEmpty(true)
      return
    }
    update.mutate(
      { title: title.trim() },
      { onSuccess: () => onOpenChange(false) }
    )
  }
  const message = isEmpty ? "Enter a name for this chat." : update.error
  return (
    <Dialog
      open={open}
      onClose={() => onOpenChange(false)}
      title="Rename chat"
    >
      <form onSubmit={save} className="stack">
        <label className="stack small">
          Chat name
          <input
            data-focus
            aria-invalid={!!message}
            value={title}
            maxLength={titleMax}
            onChange={(event) => {
              setEmpty(false)
              setTitle(event.target.value)
            }}
            className="input"
          />
          {message === null ? null : <span role="alert">{message}</span>}
        </label>
        <div className="row">
          <Button type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" tone="lime" busy={update.isPending}>
            Save name
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function DeleteDialog({
  conversationId,
  open,
  onOpenChange,
}: {
  conversationId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}): ReactElement {
  const remove = useChange(conversationId)
  const { archived } = useStudio()
  return (
    <Dialog open={open} onClose={() => onOpenChange(false)} title={archived ? "Restore chat?" : "Archive chat?"}>
      <div className="stack">
        <p>{archived ? "Move this chat back to your inbox." : "Find this chat again in Archive. Your files stay in Library."}</p>
        {remove.error && <p role="alert">{remove.error}</p>}
        <div className="row">
          <Button data-focus onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            tone="lime"
            busy={remove.isPending}
            onClick={() =>
              remove.mutate(undefined, { onSuccess: () => onOpenChange(false) })
            }
          >
            {archived ? "Restore" : "Archive"}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

export function ConversationDialogs({
  conversation,
  dialog,
  onDialogChange,
}: {
  conversation: Conversation
  dialog: ConversationDialog
  onDialogChange: (dialog: ConversationDialog) => void
}): ReactElement {
  return (
    <>
      {dialog === "rename" ? (
        <RenameDialog
          conversation={conversation}
          open={true}
          onOpenChange={(open) => onDialogChange(open ? "rename" : null)}
        />
      ) : null}
      <DeleteDialog
        conversationId={conversation.id}
        open={dialog === "delete"}
        onOpenChange={(open) => onDialogChange(open ? "delete" : null)}
      />
    </>
  )
}

export function ConversationMenu({
  place = "header",
  onDialogChange,
}: {
  place?: "header" | "row"
  onDialogChange: (dialog: ConversationDialog) => void
}): ReactElement {
  const { busy, archived } = useStudio()
  return (
    <Pop className="icon-btn" disabled={busy} label="Chat options" width={160}
      face={<EllipsisIcon aria-hidden="true" size={place === "row" ? 16 : 20} />}>
      {close => <>
        <MenuItem onClick={() => { close(); onDialogChange("rename") }}>Rename</MenuItem>
        <MenuItem onClick={() => { close(); onDialogChange("delete") }}>{archived ? "Restore" : "Archive"}</MenuItem>
      </>}
    </Pop>
  )
}
