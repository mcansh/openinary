import type { Handle, RemixNode } from "remix/component";
import { css, navigate, on } from "remix/component";
import { can, type Action } from "shared/permissions";

import { api, clearSession, type SessionUser } from "./api.ts";
import { Icon, type IconName, Mark } from "./icons.tsx";
import { Onboarding } from "./onboarding.tsx";
import { t } from "./theme.ts";

type NavItem = { href: string; label: string; icon: IconName; children?: NavItem[] };

const NAV: NavItem[] = [
  { href: "/get-started", label: "Home", icon: "home" },
  { href: "/", label: "Assets", icon: "folder" },
  {
    href: "/get-started/integrate",
    label: "Build",
    icon: "plug",
    children: [
      { href: "/get-started/integrate", label: "Integrate", icon: "plug" },
      { href: "/get-started/images", label: "Images", icon: "image" },
      { href: "/get-started/videos", label: "Videos", icon: "video" },
      { href: "/get-started/uploader", label: "Uploader", icon: "upload" },
    ],
  },
];

const SETTINGS: { href: string; label: string; icon: IconName; requires?: Action }[] = [
  { href: "/settings/profile", label: "Profile", icon: "user" },
  { href: "/settings/appearance", label: "Appearance", icon: "eye" },
  { href: "/settings/general", label: "General", icon: "settings", requires: "settings:manage" },
  { href: "/settings/members", label: "Members", icon: "users", requires: "users:manage" },
  { href: "/settings/buckets", label: "Buckets", icon: "bucket" },
  { href: "/settings/activity", label: "Activity", icon: "activity" },
  { href: "/settings/api-keys", label: "API keys", icon: "key", requires: "apiKeys:manage" },
  { href: "/settings/log-export", label: "Log export", icon: "log", requires: "settings:manage" },
  { href: "/settings/instance", label: "Instance", icon: "server", requires: "settings:manage" },
];

function active(path: string, href: string) {
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
}

export function Shell(handle: Handle<{ path: string; bare?: boolean; children?: RemixNode }>) {
  let user: SessionUser | null = null;
  let workspace = "Openinary";
  let open = false;
  let accountOpen = false;
  let gate = false;

  handle.queueTask(() => {
    void (async () => {
      const [session, state] = await Promise.all([
        import("./api.ts").then((mod) => mod.getSession()),
        api<{ completed: boolean; workspace: { name: string } | null }>("/api/onboarding"),
      ]);
      user = session;
      if (state.ok && state.data.workspace?.name) workspace = state.data.workspace.name;
      gate = state.ok && !state.data.completed;
      await handle.update();
    })();
  });

  return () => {
    const { path, bare, children } = handle.props;
    const role = user?.role;
    const settings = SETTINGS.filter((item) => !item.requires || can(role, item.requires));
    if (bare) {
      return (
        <div mix={css({ minHeight: "100vh", background: t.color.panel, color: t.color.text, fontFamily: t.font.sans })}>
          {children}
        </div>
      );
    }
    return (
      <div
        mix={css({
          minHeight: "100vh",
          display: "grid",
          gridTemplateColumns: "232px 1fr",
          background: t.color.panel,
          color: t.color.text,
          fontFamily: t.font.sans,
          "@media (max-width: 800px)": { gridTemplateColumns: "1fr" },
        })}
      >
        <aside
          data-open={open ? "true" : "false"}
          mix={css({
            display: "flex",
            flexDirection: "column",
            padding: t.spacing(3),
            gap: t.spacing(4),
            minHeight: "100vh",
            "@media (max-width: 800px)": {
              display: "none",
              "&[data-open=true]": {
                display: "flex",
                position: "fixed",
                inset: 0,
                zIndex: 20,
                background: t.color.panel,
              },
            },
          })}
        >
          <a href="/" mix={css({ display: "flex", alignItems: "center", justifyContent: "space-between" })}>
            <Mark />
          </a>
          <nav mix={css({ display: "grid", gap: t.spacing(0.5) })}>
            {NAV.map((item) => (
              <div key={item.label}>
                <a
                  href={item.href}
                  mix={[
                    css({
                      display: "flex",
                      alignItems: "center",
                      gap: t.spacing(2),
                      padding: `${t.spacing(1.5)} ${t.spacing(2)}`,
                      borderRadius: t.radius.sm,
                      color: active(path, item.href) && !item.children ? t.color.text : t.color.secondary,
                      background: active(path, item.href) && !item.children ? t.color.frame : "transparent",
                      fontWeight: active(path, item.href) ? 600 : 500,
                    }),
                    on("click", () => {
                      open = false;
                    }),
                  ]}
                >
                  <Icon name={item.icon} />
                  {item.label}
                </a>
                {item.children ? (
                  <div mix={css({ display: "grid", gap: t.spacing(0.5), margin: `${t.spacing(0.5)} 0 ${t.spacing(1)} ${t.spacing(4)}` })}>
                    {item.children.map((child) => (
                      <a
                        key={child.href}
                        href={child.href}
                        mix={css({
                          display: "flex",
                          alignItems: "center",
                          gap: t.spacing(2),
                          padding: `${t.spacing(1)} ${t.spacing(2)}`,
                          borderRadius: t.radius.sm,
                          color: active(path, child.href) ? t.color.text : t.color.muted,
                          background: active(path, child.href) ? t.color.frame : "transparent",
                        })}
                      >
                        <Icon name={child.icon} size={14} />
                        {child.label}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            <a
              href="https://openinary.dev/docs"
              mix={css({
                display: "flex",
                alignItems: "center",
                gap: t.spacing(2),
                padding: `${t.spacing(1.5)} ${t.spacing(2)}`,
                color: t.color.muted,
              })}
            >
              <Icon name="log" />
              Docs
            </a>
          </nav>
          <div mix={css({ marginTop: "auto", position: "relative" })}>
            <button
              type="button"
              mix={[
                css({
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: t.spacing(2),
                  padding: t.spacing(2),
                  border: `1px solid ${t.color.border}`,
                  borderRadius: t.radius.md,
                  background: t.color.frame,
                  textAlign: "left",
                }),
                on("click", () => {
                  accountOpen = !accountOpen;
                  void handle.update();
                }),
              ]}
            >
              <span
                mix={css({
                  width: "28px",
                  height: "28px",
                  borderRadius: t.radius.full,
                  background: t.color.hover,
                  display: "grid",
                  placeItems: "center",
                  overflow: "hidden",
                })}
              >
                {user?.image ? <img src={user.image} alt="" width="28" height="28" /> : <Icon name="user" />}
              </span>
              <span mix={css({ minWidth: 0 })}>
                <span mix={css({ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" })}>
                  {user?.name || "Account"}
                </span>
                <span mix={css({ display: "block", color: t.color.muted, fontSize: "12px" })}>
                  {user?.email || workspace}
                </span>
              </span>
            </button>
            {accountOpen ? (
              <div
                mix={css({
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: "calc(100% + 8px)",
                  background: t.color.frame,
                  border: `1px solid ${t.color.border}`,
                  borderRadius: t.radius.md,
                  boxShadow: t.shadow.pop,
                  padding: t.spacing(2),
                  display: "grid",
                  gap: t.spacing(0.5),
                  zIndex: 5,
                })}
              >
                <p mix={css({ margin: `${t.spacing(1)} ${t.spacing(2)}`, color: t.color.faint, fontSize: "11px" })}>
                  Settings
                </p>
                {settings.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    mix={css({
                      display: "flex",
                      gap: t.spacing(2),
                      alignItems: "center",
                      padding: `${t.spacing(1.5)} ${t.spacing(2)}`,
                      borderRadius: t.radius.sm,
                      background: path === item.href ? t.color.hover : "transparent",
                    })}
                  >
                    <Icon name={item.icon} size={14} />
                    {item.label}
                  </a>
                ))}
                <button
                  type="button"
                  mix={[
                    css({
                      marginTop: t.spacing(1),
                      border: 0,
                      background: "transparent",
                      textAlign: "left",
                      padding: `${t.spacing(1.5)} ${t.spacing(2)}`,
                      color: t.color.muted,
                    }),
                    on("click", () => {
                      clearSession();
                      void fetch("/api/auth/sign-out", { method: "POST", credentials: "include" }).finally(() => {
                        void navigate("/login");
                      });
                    }),
                  ]}
                >
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </aside>
        <main mix={css({ padding: t.spacing(3), minWidth: 0, "@media (max-width: 800px)": { padding: t.spacing(2) } })}>
          <div
            mix={css({
              background: t.color.frame,
              minHeight: "calc(100vh - 24px)",
              borderRadius: t.radius.md,
              boxShadow: t.shadow.card,
              padding: t.spacing(5),
              "@media (max-width: 800px)": { padding: t.spacing(3), minHeight: "calc(100vh - 16px)" },
            })}
          >
            <button
              type="button"
              aria-label="Open menu"
              mix={[
                css({
                  display: "none",
                  marginBottom: t.spacing(3),
                  border: `1px solid ${t.color.border}`,
                  background: t.color.frame,
                  borderRadius: t.radius.sm,
                  padding: t.spacing(1.5),
                  "@media (max-width: 800px)": { display: "inline-flex" },
                }),
                on("click", () => {
                  open = !open;
                  void handle.update();
                }),
              ]}
            >
              <Icon name={open ? "close" : "menu"} />
            </button>
            {children}
          </div>
        </main>
        {gate && user ? (
          <Onboarding
            name={user.name}
            onDone={() => {
              gate = false;
              void handle.update();
            }}
          />
        ) : null}
      </div>
    );
  };
}

export function Missing(handle: Handle) {
  return () => (
    <p mix={css({ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", color: t.color.muted })}>
      404 · This page could not be found.
    </p>
  );
}
