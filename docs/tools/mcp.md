# Local MCP server

[Open the MCP screen](https://imagine-art.github.io/OpenHiggsfield/#/mcp) · [All tools](README.md)

Connect a trusted desktop assistant to the studio through Model Context Protocol. The assistant can read Library, edit films and request generations.

1. Start the [local web helper](../api.md#web-helper) with `npm start` from `browser-studio`. In the page it opens, go to **MCP** and wait for **Connected to the local helper**.
2. Select your client. Copy the displayed settings into its personal configuration. The settings contain a private token. Keep them out of shared files, screenshots and commits.
3. Leave **Ask before each picture or clip** enabled. Try asking the assistant to list available models before requesting a generation. Review provider charges before approving.
4. Keep the studio tab open. The last connected tab handles requests. Copy fresh settings after restarting the helper.

Under **App permissions**, grant only the access you need. The same permissions apply to all connected apps. **Disconnect all apps** blocks new calls. Jobs already accepted may continue. After reconnecting, copy the new settings into your clients.

The hosted screen alone cannot supply local credentials. Replicate is unavailable through these assistant tools. For the **Command line** and **API** tabs, see [calling tools from scripts](../api.md#call-tools-from-a-script).
