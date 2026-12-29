# Agent entry points

* `/chat-intro` and `/supercomputer-intro` introduce the planning workflow. Type a brief or adapt an example. Continuing copies the brief into a Chat draft. Review it there before sending. The draft uses a query parameter, so keep secrets out of it and avoid sharing the address if the brief is private.
* `/start/agent` takes you to `/supercomputer`. The side rail groups project history, memory, schedules and collections. Small screens use the same navigation horizontally. Guests cannot change the owner's skills or access owner-only controls.
* `/supercomputer/marketplace/apps` searches the existing introductions and opens their actual editors through those pages. `/supercomputer/marketplace/skills` searches the current studio’s enabled skills, including installed recipes. Read instructions, then open the draft or form. `/supercomputer/marketplace/games` offers a pair-matching puzzle and a timed target game.
* `/mcp` offers a local discovery check for the owner. **Find tools** performs a handshake and requests a list. It never invokes any tool. Search the returned list and clear results when finished. Connection details under Advanced show the current server and a configuration snippet without a secret. If connecting an external assistant, require approval in that client before granting it any action. Existing studio tokens are not narrowly scoped by this page.

## Implementation

The [Fuobe](https://github.com/workingprototype/Fuobe) agents, app destinations, skills and MCP route are reused under MIT. The [TypeScript SDK examples](https://github.com/modelcontextprotocol/typescript-sdk/tree/main/examples) were reviewed for tool discovery. The studio already has a stateless HTTP server and needs just two read-only JSON requests for the owner check. The page uses a small local adapter restricted to those two methods. No external server, SDK dependency or hosted account is required.

A browser now compares its Origin against the host received by the server. This allows a page opened on the numeric loopback address even when the framework internally normalizes the URL to localhost. Origin and host still need to agree, including the port. Cross-site headers and unparseable origins are rejected.

Run `node scripts/check-agent-directory.mjs` to verify the 28 stored phone and desktop captures. Run `node_modules/.bin/vitest run tests/agent-directory.test.ts tests/mcp.test.ts --maxWorkers=1` against the sources. To refresh captures set CHROMIUM_PATH and append `--disposable 3435` to the browser command against a private loopback installation. The test filters 15 apps and 22 skills, opens a skill’s instructions and transfers an unsent brief. The first connection returns a forced failure and the retry discovers 28 actual tools. External traffic, chat submissions and all tool invocations stay blocked.

## Side-by-side checks

The table records x, y, width and height in CSS pixels. Both sides were observed in fresh Chromium profiles. Reference reads retained only geometry and navigation data. The local profile used original text and illustrations.

| Destination and anchor | 390 public / local | 1440 public / local |
| --- | --- | --- |
| Chat introduction heading | 12,126,366,144 on both | 92,150,1256,72 on both |
| Connection heading | 41,170,308,108 on both | 45,194,419,72 on both |
| Agent heading, also after start redirect | 40,145,310,41 on both | 496,213,688,41 on both |
| Agent collection tray | 24,454,342,254 on both | 488,522,704,254 on both |
| Project introduction brief | 32,414,326,64 on both | 380,528,680,90 on both |
| Game collection heading | 24,120,342,40 on both | 264,120,1152,40 on both |
| Game collection start | x24 y672 w342 on both | x292 y672 w1096 on both |

Apps exposed only a workspace shell in the public review. The public Skills screen showed a search icon and a partial list. Both local collections keep the full-width shell or 240 px desktop rail and use searchable lists of this installation’s actual entries. Public Games and Skills shortened their URLs. Local routes keep the documented addresses. Differences below the fold include shorter guidance, locally installed content and owner-gated discovery.
