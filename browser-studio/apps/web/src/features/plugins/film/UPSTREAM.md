# Film host handoffs

* [Blender Skills](https://github.com/Rwijngaarden/blender_skills/blob/b1b21dfb73bc40b874ebf2aa12645931bfed3523/skills/blender-video-editing/scripts/vse_edit.py)
  (MIT). The sequencer import runs in a separate scene, with the selected
  movie or still, an optional audio strip and media dimensions. The add-on
  calls Blender's plane importer and render saver directly. No agent,
  command-line workflow, preset edit or music assets are included.
* [DaVinci Resolve MCP](https://github.com/samuelgursky/davinci-resolve-mcp/tree/4014767b00cbcf9d2133353722a17bd6afa9aa5b/src/granular)
  (MIT). The media pool and timeline calls from `media_pool.py` and
  `timeline.py` run in Lua through Resolve's built-in scripting interface.
  The scripts use a local file chooser, save the current frame or open an
  isolated timeline and omit the Python server, model tools and network.

Both adapters bundle their MIT notice and append it to each installed script.
