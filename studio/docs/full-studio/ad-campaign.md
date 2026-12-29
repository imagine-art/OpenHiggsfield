# Prepare and review a campaign

Open **Ads Studio → Build a campaign**, or use **Marketing → Campaign**. A saved brand also has a **Review a campaign** link. The editor uses this installation’s Library. It is available to the studio owner.

1. Add a product photo, choose one from Library or use a saved product. Write a product name and a hook. A second hook is optional. The colour and call to action are shared.
2. Review the claims and the rights to the photo. Word and number hints can miss claims. If the editor flags a phrase, add a private note explaining the basis for it or change the wording. You are responsible for the review.
3. Inspect the square, portrait and vertical crops. Choose a layout and approve each version you want to keep. Changing a layout clears that approval. Editing the product, copy or review note reopens the review. Changing the colour clears every visual approval.
4. **Download ZIP** saves only the approved PNGs and an inventory of those versions. Private review notes, local file paths and rejected hooks stay out of the inventory. The images are 1080 × 1080, 1080 × 1350 or 1080 × 1920.
5. **Save vertical clip** cuts the approved 9:16 cards into a silent video, five seconds each. It saves a 720 × 1280 MP4 or WebM to Library. Watch it, download it or choose **Open in Shorts**. A browser without a supported encoder can still export the PNGs.

The draft and review decisions survive a reload in this tab when browser storage is available. **Start over** asks before clearing them. Clearing a draft leaves the original photo and saved clips in Library. **Stop** cancels the export. **Retry export** preserves decisions. A missing or unreadable photo blocks delivery. The review belongs to the person editing, with no separate reviewer account, ad buying, external publication or automatic claim verification.

## Local verification

The browser run used an isolated, illustrated owner installation and a locally drawn lamp. It uploaded an actual PNG and saved an actual clip from the campaign page at both widths. The vertical file is a browser render. This workflow does not run a generative model.

```sh
node_modules/.bin/vitest run tests/ad-campaign.test.ts --maxWorkers=1
node scripts/check-ad-campaign.mjs --run 3451
node scripts/check-ad-campaign.mjs
```

For the replay, set `CHROMIUM_PATH` if the browser is installed outside Playwright. On a shared development server, `FUOBE_DEV_REVIEW=1` suppresses hot refresh messages during this one test. This leaves ordinary requests, initial server state and access checks in place.

The replay refuses remote installations, blocks external requests and disallows generation calls. It writes one photo and one clip per viewport. It covers a required review note, hook edits, independent crop approvals, restoring the draft, an interrupted photo check, retry, a stopped video export, retry, decoded playback and transfer into the real Shorts trimmer. The first three-second test clip opened but was too short for that trimmer. The current check verifies five seconds and rejects a trimmer warning. The repeatable evidence is under `coverage/ad-campaign`, including both ZIPs, MP4 files, sixteen local screenshots and `checks.json`. The offline command opens both ZIPs and verifies dimensions, selection and the absence of rejected copy and private notes.

The editor reuses the existing [Fuobe](https://github.com/workingprototype/Fuobe) ad planner, canvas renderer, ZIP writer, media picker and video encoders (MIT). The verification uses [fflate](https://github.com/101arrowz/fflate) (MIT) to read each archive independently and [sharp](https://github.com/lovell/sharp) (Apache-2.0) to inspect its images. The existing writer handles stored PNGs, so adding [JSZip](https://github.com/Stuk/jszip) would duplicate it.
