import { Button, Dialog, IconButton } from "@openhiggsfield/ui"
import { PanelLeftIcon, SquarePenIcon } from "lucide-react"
import { type ReactElement, type ReactNode, useState } from "react"
import { SidebarProvider, useSidebar, useStudio } from "./host.ts"
import {
  ConversationRows,
  useOpenConversationId,
} from "./conversation-list.tsx"

export function AgentSidebar(): ReactElement {
  const onNavigate = useSidebar()
  const studio = useStudio()
  const openId = useOpenConversationId()
  return (
    <aside
      data-slot="agent-sidebar"
      aria-label="Chats"
      className="agent-side"
    >
      <div className="row between wrap">
        {!onNavigate && <h2>Chats</h2>}
        <Button size="small" disabled={studio.busy} aria-current={openId === null}
          onClick={() => { studio.open(); onNavigate?.() }}>
          <SquarePenIcon size={15} aria-hidden="true" />New chat
        </Button>
      </div>
      {studio.filters}
      <ConversationRows />
      {studio.jobs(onNavigate)}
    </aside>
  )
}

export function ConversationsDrawer(): ReactElement {
  const [isOpen, setOpen] = useState(false)
  return (
    <>
      <IconButton label="Chats and jobs" onClick={() => setOpen(true)}>
        <PanelLeftIcon aria-hidden="true" />
      </IconButton>
      <Dialog open={isOpen} onClose={() => setOpen(false)} title="Chats and jobs">
        <SidebarProvider value={() => setOpen(false)}>
          <AgentSidebar />
        </SidebarProvider>
      </Dialog>
    </>
  )
}

export function AgentFrame({
  children,
}: {
  children: ReactNode
}): ReactElement {
  return (
    <div data-slot="agent-frame">
      <div data-slot="agent-sidebar-frame">
        <AgentSidebar />
      </div>
      {children}
    </div>
  )
}
