# Editing Room source

[walterlow/freecut](https://github.com/walterlow/freecut/tree/5ceeeb388eef5423640b7db157706274bf1b8165) at `5ceeeb388eef5423640b7db157706274bf1b8165`, MIT. See LICENSE.

The editor, renderer, export, local storage, media, shared components, translations and styles come from src. The standalone application, homepage, router, project picker, workspace gate, install flow, remote catalogue, public assets, headless tools, development tools, tests and model downloads are omitted. The private workspace manifest retains the browser dependencies, shares React with the host and omits inference packages. The studio owns Tailwind and Vite configuration. Keep changes to upstream behavior in patches. The studio mounts only the editor document, with its own local project directory, when the Editing Room opens.
