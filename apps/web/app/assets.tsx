import type { Handle } from "remix/component";
import { navigate, on } from "remix/component";
import { css } from "remix/component";

import { api, formatBytes, formatWhen, storagePath } from "./api.ts";
import { Icon } from "./icons.tsx";
import { Button, Notice, PageTitle } from "./ui.tsx";
import { t } from "./theme.ts";

type LevelFile = { name: string; path: string; size?: number; mtime?: number | string };
type Level = { path: string; folders: { name: string; path: string }[]; files: LevelFile[] };

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;

export function Assets(handle: Handle<{ path: string }>) {
  let level: Level | null = null;
  let error = "";
  let folderName = "";
  let making = false;
  let busy = "";

  const load = async () => {
    const query = new URLSearchParams({ path: handle.props.path });
    const res = await api<Level>(`/api/storage?${query}`);
    if (!res.ok) error = res.error;
    else level = res.data;
    await handle.update();
  };

  handle.queueTask(() => {
    void load();
  });

  const go = (path: string) => {
    const next = path ? `/?path=${encodeURIComponent(path)}` : "/";
    void navigate(next);
  };

  return () => {
    const here = handle.props.path;
    const crumbs = here ? here.split("/") : [];
    return (
      <div>
        <PageTitle title="Assets" detail={here || "Files in the default bucket."}>
          <Button
            label="New folder"
            icon="plus"
            onClick={() => {
              making = !making;
              void handle.update();
            }}
          />
          <label
            mix={css({
              display: "inline-flex",
              alignItems: "center",
              gap: t.spacing(1.5),
              border: `1px solid ${t.color.border}`,
              borderRadius: t.radius.sm,
              padding: `${t.spacing(1.5)} ${t.spacing(3)}`,
              boxShadow: t.shadow.card,
              background: t.color.accent,
              color: t.color.accentText,
            })}
          >
            <Icon name="upload" size={14} />
            Upload
            <input
              type="file"
              multiple
              mix={[
                css({ display: "none" }),
                on("change", (event) => {
                  const input = event.currentTarget;
                  if (!(input instanceof HTMLInputElement) || !input.files?.length) return;
                  const body = new FormData();
                  if (here) body.set("folder", here);
                  for (const file of input.files) body.append("files", file);
                  busy = "Uploading";
                  void handle.update().then(async () => {
                    const res = await api("/api/upload", { method: "POST", body });
                    busy = "";
                    if (!res.ok) error = res.error;
                    else await load();
                    await handle.update();
                  });
                }),
              ]}
            />
          </label>
        </PageTitle>
        <div mix={css({ display: "flex", gap: t.spacing(1), alignItems: "center", marginBottom: t.spacing(3), color: t.color.muted, flexWrap: "wrap" })}>
          <button type="button" mix={[css({ border: 0, background: "transparent", color: t.color.accent, padding: 0 }), on("click", () => go(""))]}>
            /
          </button>
          {crumbs.map((crumb, index) => {
            const path = crumbs.slice(0, index + 1).join("/");
            return (
              <span key={path}>
                <button
                  type="button"
                  mix={[css({ border: 0, background: "transparent", color: t.color.accent, padding: 0 }), on("click", () => go(path))]}
                >
                  {crumb}
                </button>
              </span>
            );
          })}
        </div>
        {making ? (
          <div mix={css({ display: "flex", gap: t.spacing(2), marginBottom: t.spacing(3) })}>
            <input
              placeholder="Folder name"
              mix={[
                css({
                  border: `1px solid ${t.color.border}`,
                  borderRadius: t.radius.sm,
                  padding: t.spacing(2),
                  background: t.color.field,
                }),
                on("input", (event) => {
                  if (event.currentTarget instanceof HTMLInputElement) folderName = event.currentTarget.value;
                }),
              ]}
            />
            <Button
              kind="primary"
              label="Create"
              onClick={() => {
                const name = folderName.trim();
                if (!name) return;
                const folder = here ? `${here}/${name}` : name;
                const body = new FormData();
                body.set("folder", folder);
                void api("/api/upload/createfolder", { method: "POST", body }).then((res) => {
                  if (!res.ok) error = res.error;
                  making = false;
                  void load();
                });
              }}
            />
          </div>
        ) : null}
        <Notice>{error}</Notice>
        {busy ? <p mix={css({ color: t.color.muted })}>{busy}</p> : null}
        <div mix={css({ border: `1px solid ${t.color.border}`, borderRadius: t.radius.md, overflow: "hidden" })}>
          <div
            mix={css({
              display: "grid",
              gridTemplateColumns: "1fr 120px 140px 40px",
              gap: t.spacing(2),
              padding: `${t.spacing(2)} ${t.spacing(3)}`,
              color: t.color.faint,
              fontSize: "12px",
              borderBottom: `1px solid ${t.color.border}`,
              "@media (max-width: 800px)": { gridTemplateColumns: "1fr 72px" },
            })}
          >
            <span>Name</span>
            <span>Size</span>
            <span mix={css({ "@media (max-width: 800px)": { display: "none" } })}>Modified</span>
            <span />
          </div>
          {level?.folders.map((folder) => (
            <div
              key={folder.path}
              mix={css({
                display: "grid",
                gridTemplateColumns: "1fr 120px 140px 40px",
                gap: t.spacing(2),
                alignItems: "center",
                padding: `${t.spacing(2)} ${t.spacing(3)}`,
                borderBottom: `1px solid ${t.color.border}`,
                "@media (max-width: 800px)": { gridTemplateColumns: "1fr 72px" },
              })}
            >
              <button
                type="button"
                mix={[
                  css({
                    display: "inline-flex",
                    alignItems: "center",
                    gap: t.spacing(2),
                    border: 0,
                    background: "transparent",
                    padding: 0,
                    textAlign: "left",
                  }),
                  on("click", () => go(folder.path)),
                ]}
              >
                <Icon name="folder" />
                {folder.name}
              </button>
              <span mix={css({ color: t.color.muted })}>Folder</span>
              <span mix={css({ color: t.color.muted, "@media (max-width: 800px)": { display: "none" } })} />
              <span />
            </div>
          ))}
          {level?.files.map((file) => (
            <div
              key={file.path}
              mix={css({
                display: "grid",
                gridTemplateColumns: "1fr 120px 140px 40px",
                gap: t.spacing(2),
                alignItems: "center",
                padding: `${t.spacing(2)} ${t.spacing(3)}`,
                borderBottom: `1px solid ${t.color.border}`,
                "@media (max-width: 800px)": { gridTemplateColumns: "1fr auto 40px" },
              })}
            >
              <span mix={css({ display: "inline-flex", alignItems: "center", gap: t.spacing(2), minWidth: 0 })}>
                {IMAGE.test(file.name) ? (
                  <img
                    alt=""
                    width="32"
                    height="32"
                    src={`/api/t/w_64,h_64,c_fill/${storagePath(file.path)}`}
                    mix={css({ width: "32px", height: "32px", objectFit: "cover", borderRadius: t.radius.sm, background: t.color.hover })}
                  />
                ) : (
                  <Icon name={file.name.endsWith(".mp4") ? "video" : "image"} />
                )}
                <span mix={css({ overflow: "hidden", textOverflow: "ellipsis" })}>{file.name}</span>
              </span>
              <span mix={css({ color: t.color.muted })}>{formatBytes(file.size)}</span>
              <span mix={css({ color: t.color.muted, "@media (max-width: 800px)": { display: "none" } })}>
                {formatWhen(file.mtime)}
              </span>
              <button
                type="button"
                aria-label={`Delete ${file.name}`}
                mix={[
                  css({ border: 0, background: "transparent", color: t.color.muted, padding: t.spacing(1) }),
                  on("click", () => {
                    if (!confirm(`Delete ${file.name}?`)) return;
                    void api(`/api/storage/${storagePath(file.path)}`, { method: "DELETE" }).then((res) => {
                      if (!res.ok) error = res.error;
                      void load();
                    });
                  }),
                ]}
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
          ))}
          {level && level.folders.length === 0 && level.files.length === 0 ? (
            <p mix={css({ margin: 0, padding: t.spacing(6), textAlign: "center", color: t.color.muted })}>
              This folder is empty. Upload a file to get started.
            </p>
          ) : null}
        </div>
      </div>
    );
  };
}
