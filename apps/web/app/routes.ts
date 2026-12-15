/** Old tab names, kept working for bookmarks and links in emails. */
const RENAMED: Record<string, string> = {
  account: "profile",
  workspace: "general",
  users: "members",
  team: "members",
  logs: "activity",
  storage: "buckets",
};

export function renamedTab(tab: string): string | null {
  return RENAMED[tab] ?? null;
}

export const SETTINGS_TABS = [
  "profile",
  "appearance",
  "general",
  "members",
  "buckets",
  "activity",
  "api-keys",
  "log-export",
  "instance",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export function isSettingsTab(tab: string): tab is SettingsTab {
  return (SETTINGS_TABS as readonly string[]).includes(tab);
}
