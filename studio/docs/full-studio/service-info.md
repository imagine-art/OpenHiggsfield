# Service information for a self-hosted studio

The About, Trust, Enterprise and Team pages link to the installation’s actual controls for connection methods, access, history, storage and licences. The cost tool on Pricing and Team accepts your own rate and fixed costs. A blank price leaves the result unknown. Calculations happen in the browser. The studio sells no subscription or team plan here.

Contact, Partnerships and Grants each create a different plain-text note. No message is delivered and no application is filed. There is no central affiliate programme, grant fund, support inbox or partnership service bundled with this software. The referral page makes the distinction explicit.

The terms and privacy aliases serve the actual studio articles. The browser storage notice covers sessions, device preferences and draft files. Public account retention follows `src/server/account-sweep.ts` and `src/server/account-files.ts`. The owner's files are excluded from that cleanup. The rights checklist points to applicable terms and avoids blanket promises of commercial rights.

The studio reuses [Fuobe](https://github.com/workingprototype/Fuobe) (MIT), including its [account system](https://github.com/workingprototype/Fuobe/blob/main/docs/public-signup.md), operator settings, licences and legal page components. A local cost calculation and downloadable notes meet the needs of an installation with no operator billing or application service.

## Side-by-side review

Each row records the phone and desktop heading origin in CSS pixels. The local copy uses the same hierarchy, with original wording affecting line breaks. The public team, partnership and grant pages had commercial programmes. Local controls provide budgeting and editable planning documents. No commercial entitlements are implied.

| Route | Public at 390 and 1440 | Local comparison |
| --- | --- | --- |
| About | 16,262 and 208,272 | Matched both, 28 and 64 px type |
| Contact | 88,112 and 530,112 | Matched both, support note below |
| Creator partnerships | 16,376 and 369,426 | Matched both, adjusted title length to wrap at the same widths |
| Enterprise | 40,142 and 48,344 | Matched mobile, desktop initially 8 px lower beside administration cards |
| Grants | 16,293 and 40,368 | Same x and y, regular text heading in place of decorative lettering |
| Pricing | Mobile shell and 192,76 | Added usable mobile cost controls. Desktop matched. |
| Team | 33,282 and 357,292 | Matched both, simplified self-hosted controls |
| Trust | 16,372 and 373,414 | Matched phone, desktop rounds to x374 |
| Referral terms, privacy, terms | 32,112 or centred on phone and 424,112 on desktop | The first review caught an additional 49 px desktop toolbar. Enabled the same compact header as the main policy pages. |
| Cookie notice | Centred y112 on both | Uses the studio policy layout with the shared table of contents. |

Run `node scripts/check-service-info.mjs && node scripts/check-reading-pages.mjs` to verify 38 saved captures, navigation and six downloaded notes. For the source checks run `node_modules/.bin/vitest run tests/service-tools.test.ts tests/reading-pages.test.ts tests/nav.test.ts --maxWorkers=1`. To refresh browser checks set CHROMIUM_PATH and use a credential-free local installation with `node scripts/check-service-info.mjs --disposable 3435` then `node scripts/check-reading-pages.mjs 3435`.
