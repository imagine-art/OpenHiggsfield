# Image and video workspace links

The four addresses below render the same project, model catalogue, uploads and result history as their primary studio. There is no separate generation endpoint for a public link. The desktop video workspaces use a 332 px control column and a separate preview and result area. On a phone the form and results use the available width. An existing project can change what appears in the results area.

| Address | Primary workspace | Checks |
| --- | --- | --- |
| `/ai/image` | `/image` | Image composer, pixel art link, prompt and reload |
| `/ai/video` | `/video` | Shot composer, prompt, controls, results and reload |
| `/ai/video/edit` | `/video-edit` | Source clip slot, reference media, model and edit controls |
| `/ai/video/reframe` | `/reframe` | Trim and crop access, source clip slot and shape settings |

## Comparison

The anonymous image address displayed a centered message under a 52 px header, with no editor accessible. The local owner gets the editor immediately. The video addresses showed two panels at 1440 px. Their public mobile shells loaded without accessible inner controls. We compared the shell geometry and used the studio workflows for controls behind sign-in. The local mobile form includes a bottom tool menu.

The first local desktop check showed a second navigation row, pushing the control panel down by 49 px. Reframe also used a full extra row for the browser crop control. The compact header and inline action place the panel directly under the workspace heading. Local previews use the owner’s work. Empty workspaces show editable suggestions.

Use `node scripts/check-ai-workspaces.mjs --run 3435` on the private production test server. The browser allows local reads and blocks model submissions. Run `node scripts/check-ai-workspaces.mjs` to check the eight saved states in `coverage/ai-workspaces`.
