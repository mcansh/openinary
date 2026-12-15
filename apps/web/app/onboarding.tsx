import type { Handle } from "remix/component";
import { on } from "remix/component";
import { css } from "remix/component";

import { api } from "./api.ts";
import { Mark } from "./icons.tsx";
import { Button } from "./ui.tsx";
import { t } from "./theme.ts";

const SOLO = [
  ["student", "Student"],
  ["solo", "Solo developer"],
  ["freelancer", "Freelancer"],
  ["exploring", "Just exploring"],
] as const;

const TEAM = [
  ["startup", "2 to 10"],
  ["growing", "11 to 50"],
  ["enterprise", "51 or more"],
  ["agency", "Agency for clients"],
] as const;

const USES = [
  ["images", "Optimizing images"],
  ["video", "Video delivery"],
  ["uploads", "User uploads"],
  ["cms", "CMS or blog media"],
] as const;

const SOURCES = [
  ["search", "Search"],
  ["github", "GitHub"],
  ["friend", "A friend"],
  ["skipped", "Somewhere else"],
] as const;

export function Onboarding(handle: Handle<{ name: string; onDone: () => void }>) {
  let step = 0;
  let team = false;
  let role = "";
  let uses: string[] = [];
  let source = "skipped";
  let workspace = "Openinary";
  let error = "";
  let saving = false;

  const finish = async () => {
    saving = true;
    error = "";
    await handle.update();
    const res = await api("/api/onboarding", {
      method: "POST",
      body: JSON.stringify({
        role: role || (team ? "startup" : "solo"),
        useCases: uses,
        source,
        workspace: { name: workspace.trim() || "Openinary", logo: null },
      }),
    });
    saving = false;
    if (!res.ok) {
      error = res.error;
      await handle.update();
      return;
    }
    handle.props.onDone();
  };

  return () => {
    const steps = team ? 5 : 4;
    const titles = [
      "Who is Openinary for?",
      "Set up your profile",
      team ? "What is the team building?" : "What are you building?",
      "Where did you hear about us?",
      "Name this workspace",
    ];
    return (
      <div
        mix={css({
          position: "fixed",
          inset: 0,
          zIndex: 30,
          display: "grid",
          placeItems: "center",
          padding: t.spacing(4),
          background: "rgb(243 243 241 / 0.72)",
          backdropFilter: "blur(8px)",
        })}
      >
        <div mix={css({ width: "min(460px, 100%)", display: "grid", gap: t.spacing(4), justifyItems: "center" })}>
          <Mark />
          <div
            mix={css({
              width: "100%",
              background: t.color.frame,
              borderRadius: t.radius.md,
              boxShadow: t.shadow.pop,
              padding: t.spacing(5),
              display: "grid",
              gap: t.spacing(4),
            })}
          >
            <div mix={css({ display: "flex", gap: t.spacing(1) })}>
              {Array.from({ length: steps }, (_, index) => (
                <span
                  key={index}
                  mix={css({
                    height: "3px",
                    flex: 1,
                    borderRadius: t.radius.full,
                    background: index <= step ? t.color.accent : t.color.border,
                  })}
                />
              ))}
            </div>
            <h2 mix={css({ margin: 0, fontSize: "18px" })}>{titles[step]}</h2>
            {step === 0 ? (
              <div mix={css({ display: "grid", gridTemplateColumns: "1fr 1fr", gap: t.spacing(2) })}>
                {(
                  [
                    [false, "Just me", "One account, your media"],
                    [true, "My team", "Accounts, roles and single sign-on"],
                  ] as const
                ).map(([value, title, detail]) => (
                  <button
                    key={title}
                    type="button"
                    mix={[
                      css({
                        textAlign: "left",
                        border: `1px solid ${team === value ? t.color.accent : t.color.border}`,
                        borderRadius: t.radius.md,
                        background: t.color.frame,
                        padding: t.spacing(3),
                      }),
                      on("click", () => {
                        team = value;
                        role = "";
                        void handle.update();
                      }),
                    ]}
                  >
                    <strong mix={css({ display: "block" })}>{title}</strong>
                    <span mix={css({ color: t.color.muted, fontSize: "12px" })}>{detail}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {step === 0 ? (
              <div mix={css({ display: "flex", flexWrap: "wrap", gap: t.spacing(1.5) })}>
                {(team ? TEAM : SOLO).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    mix={[
                      css({
                        border: `1px solid ${role === value ? t.color.accent : t.color.border}`,
                        background: role === value ? t.color.hover : t.color.frame,
                        borderRadius: t.radius.full,
                        padding: `${t.spacing(1)} ${t.spacing(2.5)}`,
                      }),
                      on("click", () => {
                        role = value;
                        void handle.update();
                      }),
                    ]}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            {step === 1 ? (
              <p mix={css({ margin: 0 })}>
                Signed in as <strong>{handle.props.name}</strong>. You can change your name later in Profile.
              </p>
            ) : null}
            {step === 2 ? (
              <div mix={css({ display: "flex", flexWrap: "wrap", gap: t.spacing(1.5) })}>
                {USES.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    mix={[
                      css({
                        border: `1px solid ${uses.includes(value) ? t.color.accent : t.color.border}`,
                        background: uses.includes(value) ? t.color.hover : t.color.frame,
                        borderRadius: t.radius.full,
                        padding: `${t.spacing(1)} ${t.spacing(2.5)}`,
                      }),
                      on("click", () => {
                        uses = uses.includes(value) ? uses.filter((item) => item !== value) : [...uses, value];
                        void handle.update();
                      }),
                    ]}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            {step === 3 ? (
              <div mix={css({ display: "flex", flexWrap: "wrap", gap: t.spacing(1.5) })}>
                {SOURCES.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    mix={[
                      css({
                        border: `1px solid ${source === value ? t.color.accent : t.color.border}`,
                        background: t.color.frame,
                        borderRadius: t.radius.full,
                        padding: `${t.spacing(1)} ${t.spacing(2.5)}`,
                      }),
                      on("click", () => {
                        source = value;
                        void handle.update();
                      }),
                    ]}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            {step === 4 ? (
              <label mix={css({ display: "grid", gap: t.spacing(1), color: t.color.muted, fontSize: "12px" })}>
                Workspace name
                <input
                  defaultValue={workspace}
                  mix={[
                    css({
                      border: `1px solid ${t.color.border}`,
                      borderRadius: t.radius.sm,
                      padding: t.spacing(2),
                      color: t.color.text,
                      background: t.color.field,
                    }),
                    on("input", (event) => {
                      if (event.currentTarget instanceof HTMLInputElement) workspace = event.currentTarget.value;
                    }),
                  ]}
                />
              </label>
            ) : null}
            {error ? <p mix={css({ margin: 0, color: t.color.red })}>{error}</p> : null}
            <div mix={css({ display: "flex", justifyContent: "flex-end", gap: t.spacing(2) })}>
              {step === 2 || step === 3 ? (
                <Button
                  label="Skip"
                  onClick={() => {
                    if (step === 2) uses = [];
                    if (step === 3) source = "skipped";
                    if (step === steps - 1) void finish();
                    else {
                      step += 1;
                      void handle.update();
                    }
                  }}
                />
              ) : null}
              <Button
                kind="primary"
                label={step === steps - 1 ? (saving ? "Saving" : "Open the dashboard") : "Continue"}
                disabled={saving || (step === 0 && !role)}
                onClick={() => {
                  if (step === steps - 1) void finish();
                  else {
                    step += 1;
                    void handle.update();
                  }
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  };
}
