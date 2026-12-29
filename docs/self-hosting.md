# Self-host OpenHiggsfield

The web studio runs in the browser. You can edit a photo, plan a storyboard or cut a video with just the static site. Some tools download models on first use. For local generation, [pair a local runner](#pair-a-local-runner). For paid models, [connect a provider in Sources](provider.md#choose-from-a-providers-models).

## Start with Docker Compose

From the root of a full checkout, run the following with Docker Compose v2 installed.

```sh
docker compose up --build
```

Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/) and choose **Use browser tools**. Compose publishes the port only on this computer. The [Dockerfile](../Dockerfile) builds the studio with Node.js 24, then serves the finished files with NGINX. You can leave all settings at their defaults.

- To change the port, put `STUDIO_PORT=8081` in a file named `.env` next to [compose.yaml](../compose.yaml). Run the command again and open `http://127.0.0.1:8081/`.
- To stop and remove the container, run `docker compose down` in another terminal in the same directory.
- After updating the checkout, run `docker compose up --build` again.

**Keep the same address to see your projects.** Your browser stores local work separately for each protocol, hostname and port. Switching between `localhost` and `127.0.0.1` opens a different library. Export important projects before changing hosts or clearing site data. Backing up the container won’t save browser data.

## Publish to a static host

Use Node.js 24 and npm. Keep the checkout intact because the [Vite build](../browser-studio/apps/web/vite.config.ts) reads the notebook and its licence files from the sibling `runtime/` and `licenses/` directories.

```sh
cd browser-studio
npm ci --ignore-scripts
npm run build
```

Publish the contents of `browser-studio/apps/web/dist/` at a site root or a subdirectory such as `/studio/`. Keep the directory layout and serve `index.html` as the default file. Use the trailing slash in the site URL so relative asset links resolve correctly. Routes like `#/storyboard-generator` work without a rewrite rule.

Use HTTPS for remote access. If the page opens without its interface, check that the server returns the requested JavaScript files with a JavaScript content type and serves WebAssembly files as `application/wasm`. Opening `index.html` directly from disk can block module loading.

## Pair a local runner

The Docker image serves only the web files. To connect a model, run the [local runner](../runtime/README.md) on the computer **where you use the browser**. For local images, start ComfyUI there first. With Node.js 24 installed, open a second terminal at the repository root.

```sh
npm ci --prefix runtime --ignore-scripts
node runtime/server.mjs
```

Open **Sources → Advanced**. Under **Find a model for my computer**, paste the private **Pairing token** from the terminal and choose **Check computer**. Keep that terminal open while you work. Press Ctrl+C to revoke the token.

The runner listens on `127.0.0.1:8789`. It accepts the local Compose address by default. For a trusted site at `https://studio.example.org/studio/`, set `STUDIO_ORIGIN` to `https://studio.example.org` in the runner’s shell before starting it. Keep the runner and ComfyUI on loopback.

Only `STUDIO_PORT` in [.env.example](../.env.example) affects Compose. The other names document options for separate local processes. Those processes read their settings from the shell. Keep provider keys out of the web build and use the [private launcher prompt](../runtime/README.md#provider-keys-and-static-hosting) for a one-session connection.

## Share a room between browser profiles

[Live Canvas](tools/live-canvas.md) and [Write together](tools/live-script.md) can connect tabs in the same browser profile directly. For separate profiles on one computer, open the studio in both profiles at a local HTTP address such as `http://127.0.0.1:8080/`. The [room relay](../browser-studio/scripts/rooms.mjs) runs separately from Compose.

With Node.js 24 and npm installed, open another terminal at the repository root. Skip the install step if you already installed the web dependencies.

```sh
cd browser-studio
npm ci --ignore-scripts
npm run rooms
```

Choose **Local relay** in Canvas or **Use local relay** in Cinema Studio on both sides. Start a room in one profile and join with its code in the other. Anyone with the code and relay access can edit. Save a copy before leaving.

The relay listens on `127.0.0.1:1234` and keeps no project history. To work across computers, each editor needs a local studio page and a connection to the same relay, for example through an SSH tunnel forwarding local port 1234. Leave the relay on loopback. Stop it with Ctrl+C when everyone has saved.
