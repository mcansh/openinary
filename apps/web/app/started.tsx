import type { Handle } from "remix/component";
import { on } from "remix/component";
import { css } from "remix/component";

import { api, formatBytes, storagePath } from "./api.ts";
import { hasApiKey } from "./has-api-key.ts";
import { Icon } from "./icons.tsx";
import { Button, Card, Notice, PageTitle } from "./ui.tsx";
import { t } from "./theme.ts";

type HomeBody = {
  counts: { t: number; d: number }[];
  transformations: number;
  top: { bucket: string; path: string; n: number }[];
  alerts: { failedJobs: { count: number; last: number | null }; unreachable: { id: string; name: string }[] };
};

type FileRow = { name: string; path: string; size?: number };

async function listFiles(kind: "image" | "video") {
  const res = await api<{ files: FileRow[] }>("/api/storage?path=");
  if (!res.ok) return { error: res.error, files: [] as FileRow[] };
  const pattern = kind === "image" ? /\.(png|jpe?g|gif|webp|avif)$/i : /\.(mp4|webm|mov)$/i;
  return { error: "", files: res.data.files.filter((file) => pattern.test(file.name)) };
}

export function Home(handle: Handle) {
  let home: HomeBody | null = null;
  let uploaded = false;
  let delivered = false;
  let keyed = false;
  let error = "";

  handle.queueTask(() => {
    void (async () => {
      const [summary, progress, keys] = await Promise.all([
        api<HomeBody>("/api/activity/home"),
        api<{ uploaded: boolean; delivered: boolean }>("/api/activity/onboarding"),
        api<{ keys: unknown[] }>("/api/api-keys/list"),
      ]);
      if (!summary.ok) error = summary.error;
      else home = summary.data;
      if (progress.ok) {
        uploaded = progress.data.uploaded;
        delivered = progress.data.delivered;
      }
      keyed = keys.ok && hasApiKey(keys.data.keys.length);
      await handle.update();
    })();
  });

  return () => {
    const recent = (home?.counts ?? []).slice(-30);
    const max = Math.max(1, ...recent.map((row) => row.d));
    const total = recent.reduce((sum, row) => sum + row.d, 0);
    const steps = [
      ["Upload a file", uploaded],
      ["Deliver it", delivered],
      ["Create an API key", keyed],
    ] as const;
    return (
      <div>
        <PageTitle title="Home" detail="What this instance has been doing." />
        <Notice>{error}</Notice>
        <div mix={css({ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: t.spacing(3), marginBottom: t.spacing(4) })}>
          <Card>
            <p mix={css({ margin: 0, color: t.color.muted })}>Deliveries, 30 days</p>
            <p mix={css({ margin: `${t.spacing(1)} 0 0`, fontSize: "28px", letterSpacing: "-0.04em" })}>{total}</p>
          </Card>
          <Card>
            <p mix={css({ margin: 0, color: t.color.muted })}>Transformations</p>
            <p mix={css({ margin: `${t.spacing(1)} 0 0`, fontSize: "28px", letterSpacing: "-0.04em" })}>
              {home?.transformations ?? "—"}
            </p>
          </Card>
        </div>
        <Card>
          <p mix={css({ margin: `0 0 ${t.spacing(3)}`, fontWeight: 600 })}>Deliveries</p>
          <div mix={css({ display: "flex", alignItems: "flex-end", gap: "3px", height: "120px" })}>
            {recent.length === 0 ? <span mix={css({ color: t.color.muted })}>No deliveries yet.</span> : null}
            {recent.map((row) => (
              <span
                key={row.t}
                title={`${row.d} on ${new Date(row.t).toLocaleDateString()}`}
                mix={css({
                  width: "10px",
                  flex: "none",
                  height: `${Math.max(4, (row.d / max) * 100)}%`,
                  background: t.color.accent,
                  borderRadius: "2px 2px 0 0",
                  opacity: 0.85,
                })}
              />
            ))}
          </div>
        </Card>
        <div mix={css({ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: t.spacing(3), marginTop: t.spacing(4) })}>
          <Card>
            <p mix={css({ margin: `0 0 ${t.spacing(2)}`, fontWeight: 600 })}>Get started</p>
            {steps.map(([label, done]) => (
              <p key={label} mix={css({ margin: `${t.spacing(1)} 0`, display: "flex", gap: t.spacing(2), alignItems: "center" })}>
                <Icon name={done ? "check" : "arrow"} size={14} />
                <span mix={css({ color: done ? t.color.green : t.color.text })}>{label}</span>
              </p>
            ))}
          </Card>
          <Card>
            <p mix={css({ margin: `0 0 ${t.spacing(2)}`, fontWeight: 600 })}>Needs a look</p>
            {(home?.alerts.failedJobs.count ?? 0) === 0 && (home?.alerts.unreachable.length ?? 0) === 0 ? (
              <p mix={css({ margin: 0, color: t.color.muted })}>Nothing waiting.</p>
            ) : null}
            {home && home.alerts.failedJobs.count > 0 ? (
              <p mix={css({ margin: 0, color: t.color.red })}>{home.alerts.failedJobs.count} video jobs failed this week.</p>
            ) : null}
            {home?.alerts.unreachable.map((bucket) => (
              <p key={bucket.id} mix={css({ margin: `${t.spacing(1)} 0 0`, color: t.color.amber })}>
                {bucket.name} can't be reached.
              </p>
            ))}
          </Card>
        </div>
      </div>
    );
  };
}

export function Images(handle: Handle) {
  let files: FileRow[] = [];
  let picked = "";
  let transform = "w_640";
  let error = "";

  handle.queueTask(() => {
    void listFiles("image").then(async (result) => {
      files = result.files;
      error = result.error;
      picked = files[0]?.path ?? "";
      await handle.update();
    });
  });

  return () => (
    <div>
      <PageTitle title="Images" detail="Pick an asset and a transform. The preview is the real delivery URL." />
      <Notice>{error}</Notice>
      <div mix={css({ display: "grid", gridTemplateColumns: "220px 1fr", gap: t.spacing(4), "@media (max-width: 800px)": { gridTemplateColumns: "1fr" } })}>
        <div mix={css({ display: "grid", gap: t.spacing(1), alignContent: "start" })}>
          {files.map((file) => (
            <button
              key={file.path}
              type="button"
              mix={[
                css({
                  display: "flex",
                  gap: t.spacing(2),
                  alignItems: "center",
                  textAlign: "left",
                  border: `1px solid ${picked === file.path ? t.color.accent : t.color.border}`,
                  background: t.color.frame,
                  borderRadius: t.radius.sm,
                  padding: t.spacing(1.5),
                }),
                on("click", () => {
                  picked = file.path;
                  void handle.update();
                }),
              ]}
            >
              <img alt="" width="36" height="36" src={`/api/t/w_72,h_72,c_fill/${storagePath(file.path)}`} mix={css({ width: "36px", height: "36px", objectFit: "cover", borderRadius: t.radius.sm })} />
              <span>{file.name}</span>
            </button>
          ))}
          {files.length === 0 ? <p mix={css({ color: t.color.muted })}>Upload an image from Assets first.</p> : null}
        </div>
        <div>
          <label mix={css({ display: "grid", gap: t.spacing(1), marginBottom: t.spacing(3), color: t.color.muted, fontSize: "12px" })}>
            Transform
            <input
              defaultValue={transform}
              mix={[
                css({
                  border: `1px solid ${t.color.border}`,
                  borderRadius: t.radius.sm,
                  padding: t.spacing(2),
                  fontFamily: t.font.mono,
                  color: t.color.text,
                  background: t.color.field,
                }),
                on("input", (event) => {
                  if (event.currentTarget instanceof HTMLInputElement) transform = event.currentTarget.value;
                }),
              ]}
            />
          </label>
          <Button
            kind="primary"
            label="Preview"
            onClick={() => {
              void handle.update();
            }}
          />
          {picked ? (
            <img
              alt={picked}
              src={`/api/t/${encodeURIComponent(transform)}/${storagePath(picked)}`}
              mix={css({ display: "block", marginTop: t.spacing(4), borderRadius: t.radius.md, border: `1px solid ${t.color.border}` })}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function Videos(handle: Handle) {
  let files: FileRow[] = [];
  let picked = "";
  let error = "";

  handle.queueTask(() => {
    void listFiles("video").then(async (result) => {
      files = result.files;
      error = result.error;
      picked = files[0]?.path ?? "";
      await handle.update();
    });
  });

  return () => (
    <div>
      <PageTitle title="Videos" detail="Originals play from this instance. Transcodes show up in the queue." />
      <Notice>{error}</Notice>
      <div mix={css({ display: "flex", gap: t.spacing(2), flexWrap: "wrap", marginBottom: t.spacing(4) })}>
        {files.map((file) => (
          <Button key={file.path} label={`${file.name} · ${formatBytes(file.size)}`} kind={picked === file.path ? "primary" : "ghost"} onClick={() => { picked = file.path; void handle.update(); }} />
        ))}
        {files.length === 0 ? <p mix={css({ color: t.color.muted })}>No videos in the root folder yet.</p> : null}
      </div>
      {picked ? (
        <video
          controls
          src={`/api/download/${storagePath(picked)}`}
          mix={css({ width: "min(720px, 100%)", borderRadius: t.radius.md, background: t.color.inverse })}
        />
      ) : null}
    </div>
  );
}

export function Uploader(handle: Handle) {
  let message = "";
  let error = "";

  return () => (
    <div>
      <PageTitle title="Uploader" detail="Drop files here. They land in the root of the default bucket." />
      <label
        mix={css({
          display: "grid",
          placeItems: "center",
          gap: t.spacing(2),
          minHeight: "220px",
          border: `1px dashed ${t.color.border}`,
          borderRadius: t.radius.md,
          background: t.color.hover,
          color: t.color.muted,
          cursor: "pointer",
        })}
      >
        <Icon name="upload" size={22} />
        Drop files, or click to choose
        <input
          type="file"
          multiple
          mix={[
            css({ display: "none" }),
            on("change", (event) => {
              const input = event.currentTarget;
              if (!(input instanceof HTMLInputElement) || !input.files?.length) return;
              const body = new FormData();
              for (const file of input.files) body.append("files", file);
              void api<{ success?: boolean }>("/api/upload", { method: "POST", body }).then(async (res) => {
                if (!res.ok) error = res.error;
                else {
                  error = "";
                  message = `Uploaded ${input.files?.length ?? 0} file${input.files && input.files.length === 1 ? "" : "s"}.`;
                }
                await handle.update();
              });
            }),
          ]}
        />
      </label>
      <div mix={css({ marginTop: t.spacing(3) })}>
        <Notice tone={error ? "error" : "ok"}>{error || message}</Notice>
      </div>
    </div>
  );
}

const PROMPT = "Connect Openinary to my coding agent by following https://openinary.dev/docs/agent-setup/index.md";

export function Integrate(handle: Handle) {
  let copied = false;
  return () => (
    <div>
      <PageTitle title="Integrate" detail="Point an agent at the docs, or call the API yourself." />
      <Card>
        <p mix={css({ margin: `0 0 ${t.spacing(2)}`, fontWeight: 600 })}>Set up with your agent</p>
        <pre
          mix={css({
            margin: 0,
            whiteSpace: "pre-wrap",
            fontFamily: t.font.mono,
            fontSize: "12px",
            background: t.color.hover,
            padding: t.spacing(3),
            borderRadius: t.radius.sm,
          })}
        >
          {PROMPT}
        </pre>
        <div mix={css({ marginTop: t.spacing(3) })}>
          <Button
            kind="primary"
            icon="copy"
            label={copied ? "Copied" : "Copy"}
            onClick={() => {
              void navigator.clipboard.writeText(PROMPT).then(() => {
                copied = true;
                void handle.update();
              });
            }}
          />
        </div>
      </Card>
      <p mix={css({ color: t.color.muted, marginTop: t.spacing(4) })}>
        Uploads are <span mix={css({ fontFamily: t.font.mono })}>POST /api/upload</span> with a <span mix={css({ fontFamily: t.font.mono })}>files</span> field. Transforms are <span mix={css({ fontFamily: t.font.mono })}>/api/t/w_640/path</span>.
      </p>
    </div>
  );
}
