import type { Handle } from "remix/component";
import { css } from "remix/component";

import activity from "./icons/activity.svg";
import alert from "./icons/alert.svg";
import arrow from "./icons/arrow.svg";
import bucket from "./icons/bucket.svg";
import check from "./icons/check.svg";
import close from "./icons/close.svg";
import copy from "./icons/copy.svg";
import eye from "./icons/eye.svg";
import folder from "./icons/folder.svg";
import home from "./icons/home.svg";
import image from "./icons/image.svg";
import key from "./icons/key.svg";
import link from "./icons/link.svg";
import log from "./icons/log.svg";
import mark from "./icons/mark.svg";
import menu from "./icons/menu.svg";
import moon from "./icons/moon.svg";
import plug from "./icons/plug.svg";
import plus from "./icons/plus.svg";
import search from "./icons/search.svg";
import server from "./icons/server.svg";
import settings from "./icons/settings.svg";
import sun from "./icons/sun.svg";
import trash from "./icons/trash.svg";
import upload from "./icons/upload.svg";
import user from "./icons/user.svg";
import users from "./icons/users.svg";
import video from "./icons/video.svg";
import { t } from "./theme.ts";

export const icons = {
  activity,
  alert,
  arrow,
  bucket,
  check,
  close,
  copy,
  eye,
  folder,
  home,
  image,
  key,
  link,
  log,
  mark,
  menu,
  moon,
  plug,
  plus,
  search,
  server,
  settings,
  sun,
  trash,
  upload,
  user,
  users,
  video,
};

export type IconName = keyof typeof icons;

export function Icon(handle: Handle<{ name: IconName; size?: number }>) {
  return () => {
    const { name, size = 16 } = handle.props;
    return (
      <svg
        width={size}
        height={size}
        aria-hidden="true"
        mix={css({ display: "block", flexShrink: 0, color: "currentColor" })}
      >
        <use href={icons[name]} />
      </svg>
    );
  };
}

export function Mark(handle: Handle) {
  return () => (
    <span
      mix={css({
        display: "inline-flex",
        alignItems: "center",
        gap: t.spacing(2),
        fontWeight: 650,
        letterSpacing: "-0.02em",
      })}
    >
      <Icon name="mark" size={18} />
      Openinary
    </span>
  );
}
