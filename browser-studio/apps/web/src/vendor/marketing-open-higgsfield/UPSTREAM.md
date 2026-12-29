# Marketing aspect ratio picker

[TechBeme/open-higgsfield](https://github.com/TechBeme/open-higgsfield/tree/4444c7fcd9e7e8df2a2261be148813ee90313cab)
at `4444c7fcd9e7e8df2a2261be148813ee90313cab` is distributed under the [MIT license](LICENSE).

To update, copy the root `LICENSE` and
`src/features/studio/components/command-bar/AspectRatioPill.tsx` from that
revision into this folder. Apply `patch -p1 < studio.patch` here. The checked-in
component already includes the patch.

The patch uses the studio popover, theme colors and text supplied by
`features/studios/aspect-pill.tsx`. It accepts the composer's supported ratios,
including automatic sizing only when offered. The adapter imports the scoped
styles in `studio.css`. No upstream app shell, translations, accounts, model
providers, media or network services are included.
