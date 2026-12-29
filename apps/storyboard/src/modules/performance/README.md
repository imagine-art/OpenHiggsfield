# Performance cues

A storyboard module for the proposed app in imagine-art/OpenHiggsfield#1.
It uses the board's React store and needs no additional packages or API key.

1. Select a shot with a cast member. Open Performance and choose who to direct.
2. Scrub to a moment and choose a feeling. Set its intensity and write a visible action, or keep the suggested gesture.
3. Switch actors to layer a second reaction. Copy direction produces plain text ordered by time for the selected shot.
4. On the next shot, optionally carry the same actor's last feeling and intensity to the opening. The prior gesture stays behind. The option disappears if an opening cue already exists.

For example, on a six-second shot place the guard's alarm at 25% and the traveler's relief at 75%. They appear at 1.5 s and 4.5 s. Stretch the shot to eight seconds and they move to 2 s and 6 s.

The board saves cues in `shot.extras.performance`. Each cue is keyed by character ID and whole percentage of shot duration. Changing the feeling at an occupied position edits that cue. Reassigning the cast hides absent actors from the output without deleting their work. Intensity maps to three verbal strengths. The line between points is an editing guide, not an animation or a guarantee of model behavior.

To test while #1 is pending, check out #1 in a separate worktree, copy this directory to `src/modules/performance`, then run `npm ci`, `npm run typecheck`, `npm test` and `npm run build` there.

![Two performers with independently timed reactions](preview.png)
