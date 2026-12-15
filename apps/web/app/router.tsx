import { createRouter } from "remix/router";
import { redirect } from "remix/response/redirect";
import { render as spaRender } from "remix/spa";

import { Assets } from "./assets.tsx";
import { Invite, Login, Setup } from "./auth.tsx";
import { getSession } from "./api.ts";
import { Queue } from "./queue.tsx";
import { isSettingsTab, renamedTab } from "./routes.ts";
import { Settings } from "./settings.tsx";
import { Missing, Shell } from "./shell.tsx";
import { Frame } from "./ui.tsx";
import { Home, Images, Integrate, Uploader, Videos } from "./started.tsx";

async function signedIn() {
  return (await getSession()) !== null;
}

const router = createRouter({
  middleware: [
    spaRender((node, context) => {
      const path = context.url.pathname;
      const bare = path.startsWith("/debug");
      const pub = path === "/login" || path === "/setup" || path.startsWith("/invite/");
      return (
        <Frame>
          {pub || path === "/404" ? node : <Shell path={path} bare={bare}>{node}</Shell>}
        </Frame>
      );
    }),
  ],
});

router.get("/login", ({ render }) => render(<Login />));
router.get("/setup", ({ render }) => render(<Setup />));
router.get("/invite/:token", ({ params, render }) => render(<Invite token={params.token ?? ""} />));
router.get("/uploader-demo", () => redirect("/get-started/uploader"));

router.get("/", async ({ render: draw, url }) => {
  if (!(await signedIn())) return redirect("/login");
  const tab = url.searchParams.get("settings");
  if (tab && /^[a-z-]+$/.test(tab)) return redirect(`/settings/${tab}`);
  return draw(<Assets path={url.searchParams.get("path") ?? ""} />);
});

router.get("/get-started", async ({ render: draw }) => {
  if (!(await signedIn())) return redirect("/login");
  return draw(<Home />);
});
router.get("/get-started/images", async ({ render: draw }) => (await signedIn()) ? draw(<Images />) : redirect("/login"));
router.get("/get-started/videos", async ({ render: draw }) => (await signedIn()) ? draw(<Videos />) : redirect("/login"));
router.get("/get-started/uploader", async ({ render: draw }) => (await signedIn()) ? draw(<Uploader />) : redirect("/login"));
router.get("/get-started/integrate", async ({ render: draw }) => (await signedIn()) ? draw(<Integrate />) : redirect("/login"));

router.get("/settings", () => redirect("/settings/profile"));
router.get("/settings/:tab", async ({ params, render: draw }) => {
  if (!(await signedIn())) return redirect("/login");
  const raw = params.tab ?? "";
  const renamed = renamedTab(raw);
  if (renamed) return redirect(`/settings/${renamed}`);
  if (!isSettingsTab(raw)) return draw(<Missing />, { status: 404 });
  return draw(<Settings tab={raw} />);
});

router.get("/debug/queue", async ({ render: draw }) => {
  if (!(await signedIn())) return redirect("/login");
  return draw(<Queue />);
});

router.route("ANY", "/*path", async ({ render }) => {
  if (!(await signedIn())) return redirect("/login");
  return render(<Missing />, { status: 404 });
});

export { router };
