import type { Handle } from "remix/component";
import { on } from "remix/component";
import { css } from "remix/component";
import { can } from "shared/permissions";

import { api, formatBytes, formatWhen, getSession, type SessionUser } from "./api.ts";
import { applyAppearance, readAppearance, type Appearance } from "./theme.ts";
import { Button, Card, Notice, PageTitle } from "./ui.tsx";
import { t } from "./theme.ts";
import type { SettingsTab } from "./routes.ts";

const TABS: { id: SettingsTab; label: string; group: string }[] = [
  { id: "profile", label: "Profile", group: "Account" },
  { id: "appearance", label: "Appearance", group: "Account" },
  { id: "general", label: "General", group: "Workspace" },
  { id: "members", label: "Members", group: "Workspace" },
  { id: "buckets", label: "Buckets", group: "Workspace" },
  { id: "activity", label: "Activity", group: "Workspace" },
  { id: "api-keys", label: "API keys", group: "Developers" },
  { id: "log-export", label: "Log export", group: "Workspace" },
  { id: "instance", label: "Instance", group: "Workspace" },
];

function inputStyle() {
  return css({
    width: "100%",
    maxWidth: "360px",
    border: `1px solid ${t.color.border}`,
    background: t.color.field,
    color: t.color.text,
    borderRadius: t.radius.sm,
    padding: t.spacing(2),
  });
}

export function Settings(handle: Handle<{ tab: SettingsTab }>) {
  let user: SessionUser | null = null;
  handle.queueTask(() => {
    void getSession().then(async (session) => {
      user = session;
      await handle.update();
    });
  });

  return () => {
    const tab = handle.props.tab;
    const role = user?.role;
    const hidden =
      (tab === "general" || tab === "log-export" || tab === "instance") && user && !can(role, "settings:manage")
        ? true
        : tab === "members" && user && !can(role, "users:manage")
          ? true
          : tab === "api-keys" && user && !can(role, "apiKeys:manage");
    const groups = [...new Set(TABS.map((item) => item.group))];
    return (
      <div>
        <div mix={css({ display: "flex", gap: t.spacing(4), alignItems: "flex-start", "@media (max-width: 800px)": { display: "block" } })}>
          <nav mix={css({ width: "160px", flex: "none", display: "grid", gap: t.spacing(3), "@media (max-width: 800px)": { width: "auto", marginBottom: t.spacing(4) } })}>
            {groups.map((group) => (
              <div key={group}>
                <p mix={css({ margin: `0 0 ${t.spacing(1)}`, color: t.color.faint, fontSize: "11px" })}>{group}</p>
                {TABS.filter((item) => item.group === group).map((item) => (
                  <a
                    key={item.id}
                    href={`/settings/${item.id}`}
                    mix={css({
                      display: "block",
                      padding: `${t.spacing(1)} ${t.spacing(2)}`,
                      borderRadius: t.radius.sm,
                      marginBottom: "2px",
                      background: tab === item.id ? t.color.hover : "transparent",
                      fontWeight: tab === item.id ? 600 : 450,
                    })}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <div mix={css({ flex: 1, minWidth: 0 })}>
            {hidden ? <p>404 · This page could not be found.</p> : null}
            {!hidden && tab === "profile" ? <Profile name={user?.name ?? ""} email={user?.email ?? ""} /> : null}
            {!hidden && tab === "appearance" ? <AppearanceScreen /> : null}
            {!hidden && tab === "general" ? <General /> : null}
            {!hidden && tab === "members" ? <Members you={user?.email ?? ""} /> : null}
            {!hidden && tab === "buckets" ? <Buckets /> : null}
            {!hidden && tab === "activity" ? <Activity /> : null}
            {!hidden && tab === "api-keys" ? <ApiKeys /> : null}
            {!hidden && tab === "log-export" ? <LogExport /> : null}
            {!hidden && tab === "instance" ? <Instance /> : null}
          </div>
        </div>
      </div>
    );
  };
}

function Profile(handle: Handle<{ name: string; email: string }>) {
  let name = "";
  let seen = false;
  let message = "";
  let error = "";
  return () => {
    if (!seen && handle.props.name) {
      name = handle.props.name;
      seen = true;
    }
    if (!handle.props.email) return <p mix={css({ color: t.color.muted })}>Loading your account</p>;
    return (
    <div>
      <PageTitle title="Profile" detail={handle.props.email || "Your account on this instance."} />
      <label mix={css({ display: "grid", gap: t.spacing(1), color: t.color.muted, fontSize: "12px" })}>
        Name
        <input
          defaultValue={handle.props.name}
          mix={[
            inputStyle(),
            on("input", (event) => {
              if (event.currentTarget instanceof HTMLInputElement) name = event.currentTarget.value;
            }),
          ]}
        />
      </label>
      <div mix={css({ marginTop: t.spacing(3), display: "grid", gap: t.spacing(2), justifyItems: "start" })}>
        <Button
          kind="primary"
          label="Save"
          onClick={() => {
            void fetch("/api/auth/update-user", {
              method: "POST",
              credentials: "include",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ name: name.trim() }),
            }).then(async (res) => {
              if (!res.ok) error = "Couldn't save your name.";
              else {
                error = "";
                message = "Saved.";
              }
              await handle.update();
            });
          }}
        />
        <Notice tone={error ? "error" : "ok"}>{error || message}</Notice>
      </div>
    </div>
    );
  };
}

function AppearanceScreen(handle: Handle) {
  let mode = readAppearance();
  const choices: Appearance[] = ["light", "dark", "system"];
  return () => (
    <div>
      <PageTitle title="Appearance" detail="Applies on this browser." />
      <div mix={css({ display: "flex", gap: t.spacing(2) })}>
        {choices.map((choice) => (
          <Button
            key={choice}
            kind={mode === choice ? "primary" : "ghost"}
            label={choice[0]!.toUpperCase() + choice.slice(1)}
            onClick={() => {
              mode = choice;
              applyAppearance(choice);
              void handle.update();
            }}
          />
        ))}
      </div>
    </div>
  );
}

function General(handle: Handle) {
  let name = "";
  let ready = false;
  let message = "";
  let error = "";
  handle.queueTask(() => {
    void api<{ workspace: { name: string; logo: string | null } | null }>("/api/onboarding").then(async (res) => {
      if (res.ok) name = res.data.workspace?.name ?? "Openinary";
      ready = true;
      await handle.update();
    });
  });
  const save = async (logo: string | null | undefined) => {
    const current = await api<{ workspace: { name: string; logo: string | null } | null }>("/api/onboarding");
    const previous = current.ok ? current.data.workspace : null;
    const res = await api("/api/onboarding/workspace", {
      method: "PUT",
      body: JSON.stringify({ name: (name || previous?.name || "Openinary").trim(), logo: logo === undefined ? (previous?.logo ?? null) : logo }),
    });
    if (!res.ok) error = res.error;
    else {
      error = "";
      message = "Saved.";
    }
    await handle.update();
  };
  return () => ready ? (
    <div>
      <PageTitle title="General" detail="The name and logo everyone on this instance sees." />
      <label mix={css({ display: "grid", gap: t.spacing(1), color: t.color.muted, fontSize: "12px" })}>
        Workspace name
        <input
          defaultValue={name}
          mix={[
            inputStyle(),
            on("input", (event) => {
              if (event.currentTarget instanceof HTMLInputElement) name = event.currentTarget.value;
            }),
          ]}
        />
      </label>
      <div mix={css({ display: "flex", gap: t.spacing(2), marginTop: t.spacing(3), flexWrap: "wrap" })}>
        <Button kind="primary" label="Save" onClick={() => void save(undefined)} />
        <label mix={css({ display: "inline-flex", alignItems: "center" })}>
          <span mix={css({ position: "absolute", width: "1px", height: "1px", overflow: "hidden" })}>Logo</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            mix={[
              css({ fontSize: "12px" }),
              on("change", (event) => {
                const input = event.currentTarget;
                const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
                if (!file) return;
                void squareLogo(file).then((logo) => save(logo));
              }),
            ]}
          />
        </label>
      </div>
      <div mix={css({ marginTop: t.spacing(3) })}>
        <Notice tone={error ? "error" : "ok"}>{error || message}</Notice>
      </div>
    </div>
  ) : (
    <p mix={css({ color: t.color.muted })}>Loading</p>
  );
}

async function squareLogo(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 128, 128);
  return canvas.toDataURL("image/png");
}

type Member = { id: string; name: string; email: string; role?: string };
type Invite = { id: string; email: string; role: string; state: string };

function Members(handle: Handle<{ you: string }>) {
  let members: Member[] = [];
  let invites: Invite[] = [];
  let email = "";
  let role = "member";
  let link = "";
  let error = "";

  const load = async () => {
    const [people, pending] = await Promise.all([
      fetch("/api/auth/admin/list-users?limit=100", { credentials: "include" }).then(async (res) =>
        res.ok ? ((await res.json()) as { users?: Member[] }) : null,
      ),
      api<{ invitations: Invite[] }>("/api/invitations"),
    ]);
    members = people?.users ?? [];
    invites = pending.ok ? pending.data.invitations : [];
    if (!pending.ok) error = pending.error;
    await handle.update();
  };
  handle.queueTask(() => {
    void load();
  });

  return () => (
    <div>
      <PageTitle title="Members" detail="People who can sign in to this instance." />
      <div mix={css({ display: "flex", gap: t.spacing(2), flexWrap: "wrap", marginBottom: t.spacing(3) })}>
        <input
          placeholder="Email"
          mix={[
            inputStyle(),
            on("input", (event) => {
              if (event.currentTarget instanceof HTMLInputElement) email = event.currentTarget.value;
            }),
          ]}
        />
        <select
          mix={[
            inputStyle(),
            on("change", (event) => {
              if (event.currentTarget instanceof HTMLSelectElement) role = event.currentTarget.value;
            }),
          ]}
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
          <option value="viewer">Viewer</option>
        </select>
        <Button
          kind="primary"
          label="Invite"
          onClick={() => {
            void api<{ token: string }>("/api/invitations", {
              method: "POST",
              body: JSON.stringify({ email: email.trim(), role }),
            }).then(async (res) => {
              if (!res.ok) error = res.error;
              else {
                error = "";
                link = `${location.origin}/invite/${res.data.token}`;
                await load();
              }
              await handle.update();
            });
          }}
        />
      </div>
      {link ? (
        <p mix={css({ fontFamily: t.font.mono, fontSize: "12px" })}>
          Invite link: {link}
        </p>
      ) : null}
      <Notice>{error}</Notice>
      <div mix={css({ marginTop: t.spacing(3), display: "grid", gap: t.spacing(2) })}>
        {members.map((member) => (
          <div key={member.id} mix={css({ display: "flex", justifyContent: "space-between", gap: t.spacing(2), borderBottom: `1px solid ${t.color.border}`, paddingBottom: t.spacing(2) })}>
            <span>
              <strong>{member.name || member.email}</strong>
              {member.email === handle.props.you ? " (you)" : ""}
              <span mix={css({ display: "block", color: t.color.muted })}>{member.email}</span>
            </span>
            <span mix={css({ color: t.color.muted })}>{member.role || "member"}</span>
          </div>
        ))}
        {invites.map((invite) => (
          <div key={invite.id} mix={css({ display: "flex", justifyContent: "space-between", gap: t.spacing(2) })}>
            <span>
              {invite.email}
              <span mix={css({ color: t.color.muted })}> · invited · {invite.role}</span>
            </span>
            <Button
              label="Revoke"
              kind="danger"
              onClick={() => {
                void api(`/api/invitations/${invite.id}`, { method: "DELETE" }).then(() => load());
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

type Bucket = { id: string; name: string; source: string; provider: string | null; isDefault: boolean; bucketName: string };

function Buckets(handle: Handle) {
  let buckets: Bucket[] = [];
  let error = "";
  handle.queueTask(() => {
    void api<{ buckets: Bucket[] }>("/api/buckets").then(async (res) => {
      if (!res.ok) error = res.error;
      else buckets = res.data.buckets;
      await handle.update();
    });
  });
  return () => (
    <div>
      <PageTitle title="Buckets" detail={`${buckets.length} connected`} />
      <Notice>{error}</Notice>
      <div mix={css({ display: "grid", gap: t.spacing(2) })}>
        {buckets.map((bucket) => (
          <Card key={bucket.id}>
            <div mix={css({ display: "flex", justifyContent: "space-between", gap: t.spacing(2), alignItems: "center" })}>
              <div>
                <strong>{bucket.name}</strong>
                {bucket.isDefault ? <span mix={css({ color: t.color.green })}> · default</span> : null}
                <p mix={css({ margin: `${t.spacing(1)} 0 0`, color: t.color.muted })}>
                  {bucket.source === "env" ? "From the server environment" : bucket.provider || "Dashboard"} · {bucket.bucketName || bucket.id}
                </p>
              </div>
              {bucket.source === "dashboard" && !bucket.isDefault ? (
                <Button
                  label="Make default"
                  onClick={() => {
                    void api(`/api/buckets/${bucket.id}/default`, { method: "POST" }).then(async (res) => {
                      if (!res.ok) error = res.error;
                      else {
                        const again = await api<{ buckets: Bucket[] }>("/api/buckets");
                        if (again.ok) buckets = again.data.buckets;
                      }
                      await handle.update();
                    });
                  }}
                />
              ) : null}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

type Delivery = { t: number; p: string; k: string; s: number; c?: string; ms?: number };

function Activity(handle: Handle) {
  let rows: Delivery[] = [];
  let error = "";
  handle.queueTask(() => {
    void api<{ deliveries: Delivery[] }>("/api/activity").then(async (res) => {
      if (!res.ok) error = res.error;
      else rows = res.data.deliveries.slice(0, 40);
      await handle.update();
    });
  });
  return () => (
    <div>
      <PageTitle title="Activity" detail="Recent deliveries kept on this server.">
        <Button
          label="Export CSV"
          onClick={() => {
            const lines = ["time,path,kind,bytes,cache,ms", ...rows.map((row) => `${row.t},"${row.p.replaceAll('"', '""')}",${row.k},${row.s},${row.c ?? ""},${row.ms ?? ""}`)];
            const blob = new Blob([lines.join("\n")], { type: "text/csv" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "deliveries.csv";
            link.click();
            URL.revokeObjectURL(url);
          }}
        />
      </PageTitle>
      <Notice>{error}</Notice>
      {rows.length === 0 ? <p mix={css({ color: t.color.muted })}>No deliveries yet.</p> : null}
      {rows.map((row, index) => (
        <div key={`${row.t}-${index}`} mix={css({ display: "grid", gridTemplateColumns: "140px 1fr 80px 80px", gap: t.spacing(2), padding: `${t.spacing(2)} 0`, borderBottom: `1px solid ${t.color.border}`, "@media (max-width: 800px)": { gridTemplateColumns: "1fr 80px" } })}>
          <span mix={css({ color: t.color.muted, "@media (max-width: 800px)": { display: "none" } })}>{formatWhen(row.t)}</span>
          <span mix={css({ overflow: "hidden", textOverflow: "ellipsis" })}>{row.p}</span>
          <span mix={css({ color: t.color.muted })}>{row.k}</span>
          <span mix={css({ color: t.color.muted })}>{formatBytes(row.s)}</span>
        </div>
      ))}
    </div>
  );
}

type ApiKey = { id: string; name: string | null; start: string | null; createdAt: string | null };

function ApiKeys(handle: Handle) {
  let keys: ApiKey[] = [];
  let name = "";
  let fresh = "";
  let error = "";
  const load = async () => {
    const res = await api<{ keys: ApiKey[] }>("/api/api-keys/list");
    if (!res.ok) error = res.error;
    else keys = res.data.keys;
    await handle.update();
  };
  handle.queueTask(() => {
    void load();
  });
  return () => (
    <div>
      <PageTitle title="API keys" detail="A key belongs to you. The secret is shown once." />
      <div mix={css({ display: "flex", gap: t.spacing(2), marginBottom: t.spacing(3), flexWrap: "wrap" })}>
        <input
          placeholder="Key name"
          mix={[
            inputStyle(),
            on("input", (event) => {
              if (event.currentTarget instanceof HTMLInputElement) name = event.currentTarget.value;
            }),
          ]}
        />
        <Button
          kind="primary"
          label="Create key"
          onClick={() => {
            void api<{ apiKey?: { key?: string } }>("/api/api-keys/create", {
              method: "POST",
              body: JSON.stringify({ name: name.trim() || "API Key" }),
            }).then(async (res) => {
              if (!res.ok) error = res.error;
              else fresh = res.data.apiKey?.key ?? "";
              await load();
            });
          }}
        />
      </div>
      {fresh ? (
        <p mix={css({ fontFamily: t.font.mono, fontSize: "12px", wordBreak: "break-all" })}>Save this key. It will not be shown again. {fresh}</p>
      ) : null}
      <Notice>{error}</Notice>
      {keys.map((key) => (
        <div key={key.id} mix={css({ display: "flex", justifyContent: "space-between", gap: t.spacing(2), padding: `${t.spacing(2)} 0`, borderBottom: `1px solid ${t.color.border}` })}>
          <span>
            {key.name || "API key"}
            <span mix={css({ color: t.color.muted })}> · {key.start ?? "••••"} · {formatWhen(key.createdAt)}</span>
          </span>
          <Button
            kind="danger"
            label="Delete"
            onClick={() => {
              void api(`/api/api-keys/${key.id}`, { method: "DELETE" }).then(() => load());
            }}
          />
        </div>
      ))}
    </div>
  );
}

type Destination = { id: string; name: string; endpoint: string; provider: string };

function LogExport(handle: Handle) {
  let rows: Destination[] = [];
  let name = "";
  let endpoint = "";
  let error = "";
  const load = async () => {
    const res = await api<{ destinations: Destination[] }>("/api/log-destinations");
    if (!res.ok) error = res.error;
    else rows = res.data.destinations;
    await handle.update();
  };
  handle.queueTask(() => {
    void load();
  });
  return () => (
    <div>
      <PageTitle title="Log export" detail="Each delivery can leave as an OpenTelemetry log record." />
      <div mix={css({ display: "grid", gap: t.spacing(2), maxWidth: "420px", marginBottom: t.spacing(3) })}>
        <input placeholder="Name" mix={[inputStyle(), on("input", (event) => { if (event.currentTarget instanceof HTMLInputElement) name = event.currentTarget.value; })]} />
        <input placeholder="https://example.com/v1/logs" mix={[inputStyle(), on("input", (event) => { if (event.currentTarget instanceof HTMLInputElement) endpoint = event.currentTarget.value; })]} />
        <Button
          kind="primary"
          label="Add destination"
          onClick={() => {
            void api("/api/log-destinations", {
              method: "POST",
              body: JSON.stringify({ name, endpoint, provider: "otlp", headers: [] }),
            }).then(async (res) => {
              if (!res.ok) error = res.error;
              else error = "";
              await load();
            });
          }}
        />
      </div>
      <Notice>{error}</Notice>
      {rows.length === 0 ? <p mix={css({ color: t.color.muted })}>No destination yet. Logs stay on this server until you add one.</p> : null}
      {rows.map((row) => (
        <div key={row.id} mix={css({ display: "flex", justifyContent: "space-between", gap: t.spacing(2), padding: `${t.spacing(2)} 0` })}>
          <span>
            <strong>{row.name}</strong>
            <span mix={css({ display: "block", color: t.color.muted, fontFamily: t.font.mono, fontSize: "12px" })}>{row.endpoint}</span>
          </span>
          <Button label="Remove" kind="danger" onClick={() => { void api(`/api/log-destinations/${row.id}`, { method: "DELETE" }).then(() => load()); }} />
        </div>
      ))}
    </div>
  );
}

function Instance(handle: Handle) {
  let version = "";
  let latest = "";
  let update = false;
  let health = "";
  let disk = "";
  let queue = "";
  handle.queueTask(() => {
    void (async () => {
      const [ver, live, space, jobs] = await Promise.all([
        api<{ version: string; latest: string | null; updateAvailable: boolean }>("/api/version?fresh"),
        api<{ status: string }>("/api/health"),
        api<{ used: number | null; total: number | null }>("/api/health/disk"),
        api<{ pending?: number; processing?: number; error?: number }>("/api/queue/stats"),
      ]);
      if (ver.ok) {
        version = ver.data.version;
        latest = ver.data.latest ?? "";
        update = ver.data.updateAvailable;
      }
      health = live.ok ? live.data.status : live.error;
      disk = space.ok && space.data.total ? `${formatBytes(space.data.used ?? 0)} of ${formatBytes(space.data.total)}` : "Unavailable";
      queue = jobs.ok ? `${jobs.data.pending ?? 0} waiting, ${jobs.data.processing ?? 0} running, ${jobs.data.error ?? 0} failed` : jobs.error;
      await handle.update();
    })();
  });
  return () => (
    <div>
      <PageTitle title="Instance" detail="This server, its disk, and the video worker." />
      <div mix={css({ display: "grid", gap: t.spacing(3), gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" })}>
        <Card>
          <p mix={css({ margin: 0, color: t.color.muted })}>Version</p>
          <p mix={css({ margin: `${t.spacing(1)} 0 0`, fontSize: "20px" })}>{version || "…"}</p>
          <p mix={css({ color: update ? t.color.amber : t.color.muted })}>{update ? `${latest} is available` : latest ? `Latest is ${latest}` : ""}</p>
        </Card>
        <Card>
          <p mix={css({ margin: 0, color: t.color.muted })}>API</p>
          <p mix={css({ margin: `${t.spacing(1)} 0 0`, fontSize: "20px" })}>{health || "…"}</p>
        </Card>
        <Card>
          <p mix={css({ margin: 0, color: t.color.muted })}>Disk</p>
          <p mix={css({ margin: `${t.spacing(1)} 0 0` })}>{disk || "…"}</p>
        </Card>
        <Card>
          <p mix={css({ margin: 0, color: t.color.muted })}>Queue</p>
          <p mix={css({ margin: `${t.spacing(1)} 0 0` })}>{queue || "…"}</p>
        </Card>
      </div>
    </div>
  );
}
