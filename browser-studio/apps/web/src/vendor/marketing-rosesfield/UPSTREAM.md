# Product photo and ad composer

[rossaai/rosesfield](https://github.com/rossaai/rosesfield/tree/790d0dc6f145892810ec60580867cfcde9d1fd02) at 790d0dc6f145892810ec60580867cfcde9d1fd02, MIT. See LICENSE.

The composer uses packages/ui/src/components/prompt-bar.tsx, the form rules from apps/platform/src/studio/ads/ads-rules.ts and the ad prompt assembly and values from packages/catalog/src/ads. The upstream form inputs are the scene, headline and second line from app.ts. studio.patch shows the changes against those source paths. Flatten the files into this directory after applying it.

The studio supplies its own controls, library, model bindings, progress, download, account and storage. Hosted runs, workflow installation, remote media, site chrome, analytics and sign-in are excluded. Only the photo-studio adapter imports this module.
