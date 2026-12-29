import { join } from "node:path";
import { createApi, loadModules } from "./app.ts";

const modules = await loadModules(join(import.meta.dirname, "..", "modules"));
const port = Number(process.env.API_PORT ?? 8787);
createApi(modules).listen(port, "127.0.0.1", () => console.log(`API on http://127.0.0.1:${port}`));
