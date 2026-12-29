# OpenHiggsfield Storyboard

Plan a film shot by shot. This small app is separate from the full studio and keeps your project in your browser.

```bash
cd apps/storyboard
npm install
npm start
```

Open `http://127.0.0.1:5173`. It needs Node 22.13 or newer.

| Tab | What it does |
| --- | --- |
| **Scene to shots** | Turn a written scene into a shot list. |
| **Camera** | Direct each shot and reuse director presets. |
| **Characters** | Keep people and wardrobe the same across shots. |
| **Animatic** | Play the board and export it as a video. |
| **Takes** | Compare takes of one shot without touching the others. |
| **Coverage** | Compare nine camera setups and spot axis crossings. |
| **Performance** | Time each character's reactions within a shot. |
| **Prompts** | Copy a consistent prompt for every shot and export the list. |
| **Continuity** | Catch mistakes before you generate. |
| **Generate video** | Make a shot with your own ImagineArt API key. ImagineArt charges your account. |
| **Project file** | Save a whole project as one file and open it again. |

## Add a tab

Each folder in `src/modules/` with an `index.tsx` appears in the app. It exports a `UiModule` (see [the type](src/modules.ts)). Run `npm run typecheck && npm test` before you open a pull request.

Licensed under [Apache-2.0](../../LICENSE).
