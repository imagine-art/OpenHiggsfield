# Agent conversation navigation

Copied from [rossaai/rosesfield](https://github.com/rossaai/rosesfield/tree/790d0dc6f145892810ec60580867cfcde9d1fd02/apps/platform/src/screens/agent)
at commit `790d0dc6f145892810ec60580867cfcde9d1fd02`. The MIT notice is in [LICENSE](LICENSE).

The three React sources include the applied patches. To update, copy
`agent-frame.tsx`, `conversation-list.tsx` and `conversation-menu.tsx`
from `apps/platform/src/screens/agent/` and apply each corresponding patch
from this directory with `patch -p1`. Refresh the license from the same commit.

* `agent-frame.patch` connects the sidebar and phone drawer to the studio's
  controls and leaves room for the active queue.
* `conversation-list.patch` selects persisted threads and drafts from the
  current browser instead of querying a gateway.
* `conversation-menu.patch` connects rename and removal to local storage.
  Removal archives a chat so the person can recover the transcript and files.

`host.ts` defines the UI contract. The sole studio adapter is
`../../features/agent/conversations.tsx`, loaded with the Agent page.
It derives conversations from existing jobs without copying transcripts.

Excluded the platform shell, hosted gateway, authentication, model runtime,
Comfy credit system, media, prompts and tests. The studio retains its own
composer, receipts, local memory, schedules, spending limits, approval and
retry flow because those use the browser queue and its per-tab connections.
