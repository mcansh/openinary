import { run } from "remix/spa";

import { router } from "./router.tsx";
import { Loading } from "./ui.tsx";

const app = run(router, { fallback: <Loading /> });
await app.ready();
