import type { Handle, RemixNode } from "remix/component";
import { css, on } from "remix/component";

import { Icon, type IconName } from "./icons.tsx";
import { t, Theme } from "./theme.ts";

export function Reset(handle: Handle) {
  return () => (
    <style>{`html,body{margin:0;min-height:100%}body{font-family:${"Inter, ui-sans-serif, system-ui, sans-serif"};font-size:13px;line-height:1.45}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer}a{color:inherit;text-decoration:none}*{box-sizing:border-box}img,video{max-width:100%}`}</style>
  );
}

export function Frame(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div>
      <Theme />
      <Reset />
      {handle.props.children}
    </div>
  );
}

export function Loading(handle: Handle) {
  return () => (
    <p
      mix={css({
        margin: 0,
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        color: t.color.muted,
        fontFamily: t.font.sans,
        background: t.color.panel,
      })}
    >
      Loading
    </p>
  );
}

type ButtonKind = "primary" | "ghost" | "danger";

export function Button(
  handle: Handle<{
    label: string;
    kind?: ButtonKind;
    icon?: IconName;
    disabled?: boolean;
    onClick?: () => void;
  }>,
) {
  return () => {
    const { label, kind = "ghost", icon, disabled, onClick } = handle.props;
    const filled = kind === "primary";
    return (
      <button
        type="button"
        disabled={disabled}
        mix={[
          css({
            display: "inline-flex",
            alignItems: "center",
            gap: t.spacing(1.5),
            borderRadius: t.radius.sm,
            border: filled ? "0" : `1px solid ${t.color.border}`,
            background: filled ? t.color.accent : kind === "danger" ? "transparent" : t.color.frame,
            color: filled ? t.color.accentText : kind === "danger" ? t.color.red : t.color.text,
            padding: `${t.spacing(1.5)} ${t.spacing(3)}`,
            lineHeight: 1.2,
            boxShadow: filled ? "none" : t.shadow.card,
            opacity: disabled ? 0.55 : 1,
            "&:hover": { background: filled ? t.color.accent : t.color.hover },
          }),
          onClick ? on("click", () => onClick()) : null,
        ]}
      >
        {icon ? <Icon name={icon} size={14} /> : null}
        {label}
      </button>
    );
  };
}

export function Field(
  handle: Handle<{
    label: string;
    type?: "text" | "email" | "password";
    value?: string;
    placeholder?: string;
    onInput?: (value: string) => void;
  }>,
) {
  return () => {
    const { label, type = "text", placeholder, onInput } = handle.props;
    const mix = [
      css({
        width: "100%",
        border: `1px solid ${t.color.border}`,
        background: t.color.field,
        color: t.color.text,
        borderRadius: t.radius.sm,
        padding: `${t.spacing(2)} ${t.spacing(2.5)}`,
        fontSize: "13px",
        outline: "none",
        "&:focus": { borderColor: t.color.accent },
      }),
      on<HTMLInputElement>("input", (event) => {
        onInput?.(event.currentTarget.value);
      }),
    ];
    const field =
      type === "password" ? (
        <input type="password" placeholder={placeholder} defaultValue={handle.props.value ?? ""} mix={mix} />
      ) : type === "email" ? (
        <input type="email" placeholder={placeholder} defaultValue={handle.props.value ?? ""} mix={mix} />
      ) : (
        <input type="text" placeholder={placeholder} defaultValue={handle.props.value ?? ""} mix={mix} />
      );
    return (
      <label mix={css({ display: "grid", gap: t.spacing(1), fontSize: "12px", color: t.color.muted })}>
        {label}
        {field}
      </label>
    );
  };
}

export function Notice(handle: Handle<{ tone?: "error" | "ok"; children?: RemixNode }>) {
  return () => {
    const tone = handle.props.tone ?? "error";
    if (!handle.props.children) return null;
    return (
      <p
        mix={css({
          margin: 0,
          padding: `${t.spacing(2)} ${t.spacing(3)}`,
          borderRadius: t.radius.sm,
          background: tone === "ok" ? t.color.hover : t.color.frame,
          color: tone === "ok" ? t.color.green : t.color.red,
          border: `1px solid ${t.color.border}`,
        })}
      >
        {handle.props.children}
      </p>
    );
  };
}

export function PageTitle(handle: Handle<{ title: string; detail?: string; children?: RemixNode }>) {
  return () => (
    <header
      mix={css({
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-end",
        gap: t.spacing(3),
        marginBottom: t.spacing(4),
        flexWrap: "wrap",
      })}
    >
      <div>
        <h1 mix={css({ margin: 0, fontSize: "22px", letterSpacing: "-0.03em", fontWeight: 620 })}>
          {handle.props.title}
        </h1>
        {handle.props.detail ? (
          <p mix={css({ margin: `${t.spacing(1)} 0 0`, color: t.color.muted })}>{handle.props.detail}</p>
        ) : null}
      </div>
      <div mix={css({ display: "flex", gap: t.spacing(2), flexWrap: "wrap" })}>{handle.props.children}</div>
    </header>
  );
}

export function Card(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <section
      mix={css({
        background: t.color.frame,
        border: `1px solid ${t.color.border}`,
        borderRadius: t.radius.md,
        boxShadow: t.shadow.card,
        padding: t.spacing(4),
      })}
    >
      {handle.props.children}
    </section>
  );
}

export function Muted(handle: Handle<{ children?: RemixNode }>) {
  return () => <p mix={css({ margin: 0, color: t.color.muted })}>{handle.props.children}</p>;
}
