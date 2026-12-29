# Scene coverage

Use the Coverage tab on a shot. The two markers represent its first two cast members or stand-ins. They face each other on a fixed line, two metres apart. The starting master puts A on the left. The diagrams show approximate positions using perspective projection and a fixed 16 by 9 frame.

Pick a view, adjust the camera angle and height, then add it to the plan. Queue views in cut order. To change the order remove a setup and add it again. The overhead map shows the current camera and horizontal viewing cone. Check any change of side before inserting. A camera on the action axis is marked separately. Crossing the line can be intentional.

Insert creates fresh storyboard entries directly after the selected shot. Each retains the cast, duration and action, with a new camera note. Source pictures, videos, performances and other module state are left on the source. Select an inserted shot to reopen its angle. Insert before switching shots or tabs, which clears the temporary queue.

These diagrams do not infer positions from images, simulate moving actors or generate footage. Extremely oblique angles can obscure a subject. No model or network request is needed.

![Three queued setups and an axis crossing](preview.png)

While #1 is pending, copy this folder into src/modules/coverage in a checkout of #1. Run npm ci, npm run typecheck, npm test and npm run build.
