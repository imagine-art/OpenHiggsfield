import { Button, Spinner } from "@openhiggsfield/ui"
import { type ReactElement, type ReactNode, useState } from "react"
import { type Conversation, useSidebar, useStudio } from "./host.ts"
import {
  type ConversationDialog,
  ConversationDialogs,
  ConversationMenu,
} from "./conversation-menu.tsx"

export function useOpenConversationId(): string | null {
  return useStudio().current
}

type Opened = { conversation: Conversation; dialog: ConversationDialog }

function ConversationRow({
  conversation,
  isOpen,
  onDialog,
}: {
  conversation: Conversation
  isOpen: boolean
  onDialog: (dialog: ConversationDialog) => void
}): ReactElement {
  const onNavigate = useSidebar()
  const studio = useStudio()
  return (
    <li>
      <button
        type="button"
        disabled={studio.busy}
        aria-current={isOpen ? "page" : undefined}
        onClick={() => { studio.open(conversation.id); onNavigate?.() }}
        className="agent-job"
        title={conversation.title}
      >
        <span className="cut">
          {conversation.title}
        </span>
        <small>{conversation.summary}</small>
      </button>
      <div>
        <ConversationMenu place="row" onDialogChange={onDialog} />
      </div>
    </li>
  )
}

export function ConversationRows(): ReactNode {
  const list = useStudio()
  const openId = useOpenConversationId()
  const [opened, setOpened] = useState<Opened | null>(null)
  if (list.isPending) {
    return <Spinner />
  }
  if (list.error) {
    return (
      <div className="stack">
        <p role="alert">{list.error}</p>
        <Button size="small" onClick={() => void list.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  return (
    <>
      <ul data-slot="conversation-rows" aria-label="Saved chats">
        {list.data.map((conversation) => (
          <ConversationRow
            key={conversation.id}
            conversation={conversation}
            isOpen={conversation.id === openId}
            onDialog={(dialog) =>
              setOpened(dialog === null ? null : { conversation, dialog })
            }
          />
        ))}
      </ul>
      {opened === null ? null : (
        <ConversationDialogs
          conversation={opened.conversation}
          dialog={opened.dialog}
          onDialogChange={(dialog) =>
            setOpened(dialog === null ? null : { ...opened, dialog })
          }
        />
      )}
    </>
  )
}
