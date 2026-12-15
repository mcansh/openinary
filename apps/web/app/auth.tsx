import type { Handle, RemixNode } from "remix/component";
import { css, navigate, on } from "remix/component";

import { api, clearSession } from "./api.ts";
import { Mark } from "./icons.tsx";
import { Button, Notice } from "./ui.tsx";
import { t } from "./theme.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LAST = "openinary-last-login";

function passwordIssue(password: string) {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return "Include an upper case letter, a lower case letter, a digit and a symbol.";
  }
  return "";
}

export function AuthCard(handle: Handle<{ title: string; detail?: string; children?: RemixNode }>) {
  return () => (
    <div
      mix={css({
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: t.spacing(4),
        background: t.color.panel,
        color: t.color.text,
        fontFamily: t.font.sans,
        backgroundImage:
          "radial-gradient(ellipse at 20% 0%, rgb(28 75 176 / 0.06), transparent 50%), radial-gradient(ellipse at 80% 100%, rgb(28 75 176 / 0.05), transparent 45%)",
      })}
    >
      <div mix={css({ width: "min(420px, 100%)", display: "grid", gap: t.spacing(4) })}>
        <div mix={css({ display: "flex", justifyContent: "center" })}>
          <Mark />
        </div>
        <div
          mix={css({
            background: t.color.frame,
            borderRadius: t.radius.md,
            boxShadow: t.shadow.pop,
            padding: t.spacing(5),
            display: "grid",
            gap: t.spacing(3),
          })}
        >
          <div>
            <h1 mix={css({ margin: 0, fontSize: "22px", letterSpacing: "-0.03em" })}>{handle.props.title}</h1>
            {handle.props.detail ? (
              <p mix={css({ margin: `${t.spacing(1)} 0 0`, color: t.color.muted })}>{handle.props.detail}</p>
            ) : null}
          </div>
          {handle.props.children}
        </div>
      </div>
    </div>
  );
}

function textInput(placeholder: string, type: "text" | "email" | "password", assign: (value: string) => void) {
  const mix = [
    css({
      width: "100%",
      border: `1px solid ${t.color.border}`,
      background: t.color.field,
      color: t.color.text,
      borderRadius: t.radius.sm,
      padding: `${t.spacing(2)} ${t.spacing(2.5)}`,
    }),
    on<HTMLInputElement>("input", (event) => {
      assign(event.currentTarget.value);
    }),
  ];
  if (type === "password") return <input type="password" placeholder={placeholder} autocomplete="current-password" mix={mix} />;
  if (type === "email") return <input type="email" placeholder={placeholder} autocomplete="email" mix={mix} />;
  return <input type="text" placeholder={placeholder} mix={mix} />;
}

export function Login(handle: Handle) {
  let email = "";
  let password = "";
  let error = "";
  let busy = false;
  let ready = false;
  let last = "";

  handle.queueTask(() => {
    last = localStorage.getItem(LAST) ?? "";
    void (async () => {
      const setup = await api<{ setupComplete?: boolean }>("/api/check-setup");
      if (setup.ok && setup.data.setupComplete === false) {
        void navigate("/setup");
        return;
      }
      const session = await import("./api.ts").then((mod) => mod.getSession());
      if (session) {
        void navigate("/");
        return;
      }
      ready = true;
      await handle.update();
    })();
  });

  const submit = async () => {
    error = "";
    if (!EMAIL.test(email.trim())) error = "Enter a valid email address.";
    else if (!password) error = "Password is required.";
    if (error) {
      await handle.update();
      return;
    }
    busy = true;
    await handle.update();
    const res = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    busy = false;
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      error = body?.message || "Those details didn't match.";
      await handle.update();
      return;
    }
    localStorage.setItem(LAST, "password");
    clearSession();
    void navigate("/");
  };

  return () =>
    ready ? (
      <AuthCard title="Sign in" detail={last === "password" ? "Last used: password" : "Use the admin account for this instance."}>
        <div mix={css({ display: "grid", gap: t.spacing(2) })}>
          {textInput("Email", "email", (value) => {
            email = value;
          })}
          {textInput("Password", "password", (value) => {
            password = value;
          })}
          <Notice>{error}</Notice>
          <Button kind="primary" label={busy ? "Signing in" : "Sign in"} disabled={busy} onClick={() => void submit()} />
        </div>
      </AuthCard>
    ) : (
      <AuthCard title="Sign in" detail="Checking this instance" />
    );
}

export function Setup(handle: Handle) {
  let name = "";
  let email = "";
  let password = "";
  let confirm = "";
  let error = "";
  let busy = false;

  const submit = async () => {
    error = name.trim() ? "" : "Name is required.";
    if (!error && !EMAIL.test(email.trim())) error = "Enter a valid email address.";
    if (!error) error = passwordIssue(password);
    if (!error && password !== confirm) error = "The passwords don't match.";
    if (error) {
      await handle.update();
      return;
    }
    busy = true;
    await handle.update();
    const res = await api("/api/auth/setup", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
    });
    busy = false;
    if (!res.ok) {
      error = res.error;
      await handle.update();
      return;
    }
    void navigate("/login");
  };

  return () => (
    <AuthCard title="Create your account" detail="The first account is the admin of this instance.">
      <div mix={css({ display: "grid", gap: t.spacing(2) })}>
        {textInput("Name", "text", (value) => {
          name = value;
        })}
        {textInput("Email", "email", (value) => {
          email = value;
        })}
        {textInput("Password", "password", (value) => {
          password = value;
        })}
        {textInput("Confirm password", "password", (value) => {
          confirm = value;
        })}
        <Notice>{error}</Notice>
        <Button kind="primary" label={busy ? "Creating" : "Create account"} disabled={busy} onClick={() => void submit()} />
      </div>
    </AuthCard>
  );
}

type InviteView = { email: string; role: string; state: string; workspace: string | null };

export function Invite(handle: Handle<{ token: string }>) {
  let view: InviteView | null = null;
  let missing = false;
  let name = "";
  let password = "";
  let error = "";
  let busy = false;

  handle.queueTask(() => {
    void (async () => {
      const res = await api<InviteView>(`/api/invitations/token/${encodeURIComponent(handle.props.token)}`);
      if (!res.ok) missing = true;
      else view = res.data;
      await handle.update();
    })();
  });

  const accept = async () => {
    error = name.trim() ? passwordIssue(password) : "Name is required.";
    if (error) {
      await handle.update();
      return;
    }
    busy = true;
    await handle.update();
    const res = await api(`/api/invitations/token/${encodeURIComponent(handle.props.token)}/accept`, {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), password }),
    });
    busy = false;
    if (!res.ok) {
      error = res.error;
      await handle.update();
      return;
    }
    void navigate("/login");
  };

  return () => (
    <AuthCard
      title={missing ? "This invite link doesn't work" : view ? `Join ${view.workspace || "this instance"}` : "Invite"}
      detail={missing ? "Ask an admin of this instance for a new link." : view ? `${view.email} · ${view.role}` : "Checking the link"}
    >
      {missing ? <a href="/login">Go to sign in</a> : null}
      {view && view.state === "open" ? (
        <div mix={css({ display: "grid", gap: t.spacing(2) })}>
          {textInput("Your name", "text", (value) => {
            name = value;
          })}
          {textInput("Choose a password", "password", (value) => {
            password = value;
          })}
          <Notice>{error}</Notice>
          <Button kind="primary" label={busy ? "Joining" : "Accept invite"} disabled={busy} onClick={() => void accept()} />
        </div>
      ) : null}
      {view && view.state !== "open" ? <p mix={css({ margin: 0, color: t.color.muted })}>This invite is {view.state}.</p> : null}
    </AuthCard>
  );
}
