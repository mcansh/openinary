import type { Handle } from "remix/component";
import { css } from "remix/component";

import { api, formatWhen } from "./api.ts";
import { Button, Card } from "./ui.tsx";
import { t } from "./theme.ts";

type Job = {
  id: string;
  file_path: string;
  status: string;
  progress: number;
  error: string | null;
  created_at: number;
};

type Stats = { total?: number; pending?: number; processing?: number; completed?: number; error?: number };

export function Queue(handle: Handle) {
  let jobs: Job[] = [];
  let stats: Stats = {};
  let filter = "all";
  let error = "";

  const load = async () => {
    const query = filter === "all" ? "limit=100" : `status=${filter}&limit=100`;
    const [list, summary] = await Promise.all([
      api<{ jobs: Job[] }>(`/api/queue/jobs?${query}`),
      api<Stats>("/api/queue/stats"),
    ]);
    if (!list.ok) error = list.error;
    else jobs = list.data.jobs;
    if (summary.ok) stats = summary.data;
    await handle.update();
  };

  handle.queueTask(() => {
    void load();
    const timer = setInterval(() => void load(), 5000);
    handle.signal.addEventListener("abort", () => clearInterval(timer));
  });

  return () => (
    <div mix={css({ padding: t.spacing(5), color: t.color.text, fontFamily: t.font.sans, "@media (max-width: 800px)": { padding: t.spacing(3) } })}>
      <header mix={css({ display: "flex", justifyContent: "space-between", gap: t.spacing(3), alignItems: "flex-end", marginBottom: t.spacing(4) })}>
        <div>
          <p mix={css({ margin: 0 })}>
            <a href="/" mix={css({ color: t.color.muted })}>Back to the dashboard</a>
          </p>
          <h1 mix={css({ margin: `${t.spacing(1)} 0 0`, fontSize: "28px" })}>Video queue</h1>
          <p mix={css({ margin: `${t.spacing(1)} 0 0`, color: t.color.muted })}>Monitor and manage video processing jobs.</p>
        </div>
        <Button label="Refresh" onClick={() => void load()} />
      </header>
      <div mix={css({ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: t.spacing(3), marginBottom: t.spacing(4) })}>
        {(
          [
            ["Total", stats.total],
            ["Waiting", stats.pending],
            ["Running", stats.processing],
            ["Done", stats.completed],
            ["Failed", stats.error],
          ] as const
        ).map(([label, value]) => (
          <Card key={label}>
            <p mix={css({ margin: 0, color: t.color.muted })}>{label}</p>
            <p mix={css({ margin: `${t.spacing(1)} 0 0`, fontSize: "24px" })}>{value ?? 0}</p>
          </Card>
        ))}
      </div>
      <div mix={css({ display: "flex", gap: t.spacing(2), marginBottom: t.spacing(3), flexWrap: "wrap" })}>
        {["all", "pending", "processing", "completed", "error"].map((status) => (
          <Button
            key={status}
            kind={filter === status ? "primary" : "ghost"}
            label={status}
            onClick={() => {
              filter = status;
              void load();
            }}
          />
        ))}
      </div>
      {error ? <p mix={css({ color: t.color.red })}>{error}</p> : null}
      {jobs.length === 0 ? <p mix={css({ color: t.color.muted })}>No jobs.</p> : null}
      {jobs.map((job) => (
        <div key={job.id} mix={css({ display: "grid", gridTemplateColumns: "1fr 120px 80px auto", gap: t.spacing(2), alignItems: "center", padding: `${t.spacing(2)} 0`, borderBottom: `1px solid ${t.color.border}`, "@media (max-width: 800px)": { gridTemplateColumns: "1fr auto" } })}>
          <span>
            {job.file_path}
            <span mix={css({ display: "block", color: t.color.muted, fontSize: "12px" })}>{formatWhen(job.created_at)}{job.error ? ` · ${job.error}` : ""}</span>
          </span>
          <span>{job.status}</span>
          <span mix={css({ "@media (max-width: 800px)": { display: "none" } })}>{job.progress}%</span>
          <span mix={css({ display: "flex", gap: t.spacing(1) })}>
            {job.status === "error" ? (
              <Button label="Retry" onClick={() => { void api(`/api/queue/jobs/${job.id}/retry`, { method: "POST" }).then(() => load()); }} />
            ) : null}
            {job.status === "pending" || job.status === "processing" ? (
              <Button label="Cancel" kind="danger" onClick={() => { void api(`/api/queue/jobs/${job.id}/cancel`, { method: "POST" }).then(() => load()); }} />
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}
