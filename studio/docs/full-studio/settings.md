# Settings, connections and account screens

## Owner settings and GPU setup

Open **Settings** and use the **Go to section** menu to return to a saved connection. A URL ending in #cloud, #colab or #about opens that section even after it was folded. The studio reports failed reads and offers **Try again** before showing the configuration panel. Failed saves use the shared settings error handler.

**Models & licences** filters by model or licence. **Accounts’ runs** keeps filters in the URL. An unavailable run offers a retry and a route back to the list. **Workers** accepts a name and requires a separate action to add a machine.

**Connect** reports what this machine can run. A failed readiness check offers a retry. The pairing screen opens with a blank code field even after a reload. **Not now** returns to the original studio. Only enter a code you can see on your own computer.

## What was compared and tested

The review used the illustrated production build at 1440 × 900 and 390 × 844 on 29 December 2026. The public account guide informed the account flow. There was no visible private reference workspace without signing in. Public routes /settings, /connect and /link returned missing pages. Local configuration, GPU readiness and app approvals are specific to this installation. No claim of a visual match to hidden screens is intended.

| Route | Control or issue | Browser result |
| --- | --- | --- |
| /settings | A failed read previously looked like an empty installation. | A simulated 503 showed a retry control. A retry returned to the requested section. The cloud and Colab sections reopened from the URL. |
| /settings/models and /settings/licences | Search and return from credits | Searching for a missing model showed the empty state. Searching for Z-Image found ten results. The credits link reopened About in Settings. |
| /settings/workers | Incomplete worker | The add control was disabled when empty, enabled after typing a name and disabled again after clearing it. No worker was created. |
| /settings/runs and /settings/runs/[id] | Empty list and removed run | The failed filter survived reload. A missing detail returned 404 again on retry. The link returned to the list. No private account was needed. |
| /connect | Waiting indefinitely for a failed request | A failed readiness request returned a retry prompt and then the studio’s local readiness report. The read-only preflight was restricted to loopback. The local inventory listed 63 studios and filtering to Ready showed exactly the three marked ready. The pairing field stayed blank after reload. Leaving resumed Image. |
| /login | A failed account read used to display the owner form. The public login URL exposed an anonymous shell only. | A temporary failure now has a retry. The blank login, signup and owner forms were centered, 384 px wide on desktop and 358 px on a phone. Show and hide worked with an empty field. The signup view survived reload. |
| /link/allow and /link/code | A malformed application reply could reach an approval screen. | Incomplete and unavailable replies offered a retry. A refused request showed no Allow action. The blank code view explained the risk, kept Continue disabled and stayed blank after reload. |
| /privacy and /terms | The public privacy screen (`/privacy-policy`) and terms screen (`/terms-of-use-agreement`) had a desktop reading column and centered phone heading. Local pages had a short text column or a two-column card grid. | At 1440 the title line starts at (424, 112), spans 880 px and uses 48 px text with 56 px leading. At 390 the centered line starts at y112, with 30 px text and 36 px leading. Desktop jump links and a phone contents menu reach every section. Section URLs survived reload and returning from the opposite page. Existing studio policy wording was retained. |

The account check first confirmed the actual local gates. A private installation with no password redirects login to the requested local page and returns 404 for both app-link pages. The test then used the same build’s static HTML in a separate browser context with controlled read responses to inspect the disabled views. No sign-in, credentials, code entry, linking, model submission or configuration write took place.

## Running the checks

Use a disposable private owner installation on loopback with public signup off, no credentials, no account runs and a local ComfyUI connection. Run from the same checkout that supplied the production build. Set CHROMIUM_PATH if Playwright needs the local Chrome executable.

```sh
node scripts/check-settings-screens.mjs PORT
node scripts/check-account-screens.mjs PORT
node scripts/check-reading-pages.mjs PORT
node_modules/.bin/vitest run tests/settings-section.test.ts tests/settings-read.test.ts tests/settings-summary.test.ts tests/settings-links.test.ts tests/connect-card-studios.test.ts tests/login-failure.test.ts tests/link-v1-lines.test.ts tests/reading-pages.test.ts --maxWorkers=1
```

Omit PORT to recheck facts, screenshot dimensions and PNG digests under coverage/studio-settings, coverage/studio-account or coverage/studio-reading without starting a server. Only the browser run requires Chrome. The screens reuse [Fuobe](https://github.com/workingprototype/Fuobe), [Radix](https://github.com/radix-ui/primitives) and [TanStack Query](https://github.com/TanStack/query), each licensed under MIT.
