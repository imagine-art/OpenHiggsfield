Studio Inbox for Slack

Save one message or attachment on your computer. Studio can use the text
as a prompt or the file as a reference. Sharing the result is optional.
You need permission to install a Slack app and Node.js 22 or later.

Set up once

1. Unzip this kit into a private folder on your computer. Keep this folder
   for later exports. The inbox will contain private Slack content.
2. Open https://api.slack.com/apps and choose Create New App, then From a
   manifest. Choose the workspace and paste the contents of manifest.json
   into the JSON editor. Review and create the app.
3. Install the app to that workspace. It uses commands for the message
   shortcut, files:read for selected attachments, and files:write to post
   and delete your uploads. Invite Studio Inbox to the channel. Anyone in
   that channel may see a returned file, including external members.
4. In Basic Information, generate an app-level token with connections:write.
   Get the bot user token from OAuth & Permissions. In your Slack profile
   open the More menu and copy your member ID.
5. Open a terminal in the original setup folder. Install the connector
   before setting any tokens.

   npm install --ignore-scripts

6. Use your local secrets manager or private shell environment to set

   SLACK_APP_TOKEN     app-level token
   SLACK_BOT_TOKEN     bot user token
   STUDIO_MEMBER_ID    your member ID

   Keep tokens out of Studio, files, command arguments and shared logs.
   Only the configured member can use this connector. Run one listener per
   Slack app. Socket Mode needs an internet connection and no public URL.

   node studio.cjs listen

Bring in a brief

Open the menu on a Slack message and choose Select for Studio. Pick the
text, one file or both. Save locally within five minutes. Files can be
PNG, JPEG, WebP or MP4 up to 100 MiB. If a private attachment fails, check
the bot's channel access or save it directly from Slack.

The terminal prints the selection ID and folder inside inbox. Open the
source file in Studio or paste the text of prompt.txt into your prompt.
Keep thread.json private and unchanged. It identifies the original thread.
Press Ctrl+C in the terminal to stop listening.

Share an export

Unzip your exported package separately. Return to the original setup
folder with its inbox and the same environment variables. Replace ID with
the saved selection ID and use the full path to artwork.png or artwork.mp4.

   node studio.cjs send ID "/path/to/artwork.png"

Check the workspace and open the link to the original thread shown in the
terminal. Check who can see that channel, including external members.
Open the local review copy shown in the terminal. An MP4 keeps its original
sound and metadata. Only type the confirmation if this exact file should
be posted there. Press Enter to cancel. The connector sends no prompt text.
Keep your file ID for undo. If Slack does not confirm, inspect the thread
before retrying.

Remove an upload or disconnect

From the same folder, replace ID and FILE_ID with the printed values.
The file ID is also the name of the F-prefixed receipt inside the
selection folder, without its .json extension.

   node studio.cjs undo ID FILE_ID

Confirm only if you want to delete that file across Slack. This cannot
remove copies others already saved. To clear local content, delete its
selection folder after any undo. Delete exported packages separately.

To disconnect, stop the listener with Ctrl+C. Then run

   node studio.cjs revoke

Confirm to revoke the bot token. In Basic Information revoke the app-level
token too. Remove the app in Slack's app management and clear your local
environment variables. After revocation the connector cannot undo uploads.

Uses Slack Bolt JS 5.2.1 from
https://github.com/slackapi/bolt-js/tree/177d9df50445ddb731d54eb0b3d75c369fc745d3
The MIT notice is in bolt-LICENSE.txt.
