import { BadRequestException } from "@nestjs/common";

/** Where SteamCMD in STEAMCMD_IMAGE keeps config.vdf, which holds its cached login token. */
export const STEAM_CONFIG_DIR = "/root/.local/share/Steam/config";

export type LoginOutcome =
  | "ok"
  | "guard-email"
  | "guard-mobile"
  | "bad-password"
  | "rate-limited"
  | "needs-login"
  | "failed";

function quote(value: string, what: string): string {
  if (/["\r\n]/.test(value)) {
    throw new BadRequestException(`The Steam ${what} cannot contain a double quote or a line break.`);
  }
  return `"${value}"`;
}

/** A SteamCMD script that signs in; without a password it uses the cached login. */
export function loginScript(username: string, password?: string, guardCode?: string): string {
  const args = [quote(username, "username")];
  if (password) args.push(quote(password, "password"));
  if (password && guardCode) args.push(quote(guardCode.trim(), "Steam Guard code"));
  return `login ${args.join(" ")}\nquit\n`;
}

/** Where downloadScript installs, inside the SteamCMD container. */
export const STEAM_INSTALL_DIR = "/game";

/** A SteamCMD script that installs or updates an app with the cached login. */
export function downloadScript(username: string, appId: number): string {
  const login = loginScript(username).replace(/quit\n$/, "");
  return `force_install_dir ${STEAM_INSTALL_DIR}\n${login}app_update ${appId} validate\nquit\n`;
}

export type DownloadOutcome = "ok" | "not-owned" | "needs-login" | "disk-full" | "failed";

/** Reads what a SteamCMD download printed. */
export function classifyDownload(rawLog: string): DownloadOutcome {
  const log = rawLog.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "");
  if (/Success! App '\d+' (fully installed|already up to date)/i.test(log)) return "ok";
  const login = classifyLogin(log);
  if (login !== "ok" && login !== "failed" && login !== "rate-limited") return "needs-login";
  if (/No subscription/i.test(log)) return "not-owned";
  if (/disk space|Disk write failure/i.test(log)) return "disk-full";
  return "failed";
}

/** Reads what a SteamCMD login printed; SteamCMD exits 0 whether or not it worked. */
export function classifyLogin(rawLog: string): LoginOutcome {
  const log = rawLog.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "");
  if (/Waiting for user info\.\.\..*OK/i.test(log)) return "ok";
  if (/Rate Limit/i.test(log)) return "rate-limited";
  if (/Invalid Password/i.test(log)) return "bad-password";
  if (/Two-factor|Mobile Authenticator|Steam Mobile app/i.test(log)) return "guard-mobile";
  if (/Steam Guard code|Account Logon Denied|Login Auth Code/i.test(log)) return "guard-email";
  if (/cached credentials|No cached|Expired/i.test(log)) return "needs-login";
  return "failed";
}

/** Blanks every secret out of SteamCMD output before it is logged or shown. */
export function scrub(log: string, secrets: (string | undefined)[]): string {
  let out = log;
  for (const s of secrets) if (s) out = out.split(s).join("***");
  return out;
}
