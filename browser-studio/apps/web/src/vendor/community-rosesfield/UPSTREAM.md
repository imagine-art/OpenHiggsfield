# Community discovery

[Rosesfield](https://github.com/rossaai/rosesfield/tree/790d0dc6f145892810ec60580867cfcde9d1fd02)
at `790d0dc6f145892810ec60580867cfcde9d1fd02` is distributed under the [MIT license](LICENSE).

The Community page loads the Explore showcase and media feed through
`apps/web/src/features/community/explore.tsx`. The studio supplies the cards,
links, labels, controls and CSS. Each shot keeps its original index when the
showcase distributes shots from the same film across the feed.

## Updating

Copy the following files from the pinned revision into this directory, keeping
the base names. Line ranges are inclusive. Apply `patch -p1 < studio.patch`
here after copying. The checked-in files already include the patch.

| Path in Rosesfield | Lines copied |
| --- | --- |
| `LICENSE` | All |
| `apps/platform/src/screens/explore/explore-sections.tsx` | 13, 60–81, 281–360 |
| `apps/platform/src/screens/explore/explore-view.ts` | 4, 6–26 |
| `apps/platform/src/screens/library/tile-columns.ts` | 2 and the entire `useAvailableWidth` export |
| `apps/platform/src/pieces/view/tile-scale.ts` | All |
| `packages/ui/src/components/media-feed.tsx` | 4–136, 169–272 |
| `packages/ui/src/components/media-feed-stacks.tsx` | All |
| `packages/ui/src/contracts/media-feed.generated.ts` | All |
| `packages/ui/src/hooks/use-in-view.ts` | All |
| `packages/ui/src/hooks/use-scroll-ends.ts` | All |

The patch redirects package imports, replaces Tailwind and the animated tile
wrapper with studio styles and buttons, and accepts cards grouped by film.
All matching examples stay visible. The upstream gateway, account, app catalog,
model execution, showcase assets and history links are omitted. The upstream
curated feed does not handle this studio's self-hosted profiles, following,
bookmarks, moderation, backups, project files or credited storyboard remixes.
Those continue to use the existing studio services and permission checks.
