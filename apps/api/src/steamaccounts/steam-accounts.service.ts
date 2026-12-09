import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import type { SteamAccountDto, SteamLoginResult } from "@ark/shared";
import { PrismaService } from "../prisma/prisma.service";
import { CryptoService } from "../crypto/crypto.service";
import { DockerService } from "../docker/docker.service";
import { STEAMCMD_IMAGE } from "../common/images";
import { HostPaths, LocalPaths } from "../common/paths";
import type { AuthUser } from "../auth/auth-user";
import {
  STEAM_CONFIG_DIR,
  STEAM_INSTALL_DIR,
  classifyDownload,
  classifyLogin,
  downloadScript,
  loginScript,
  scrub,
  type LoginOutcome,
} from "./steamcmd";

/** Long enough to approve the sign-in in the Steam Mobile app. */
const LOGIN_TIMEOUT_MS = 3 * 60_000;
const DOWNLOAD_TIMEOUT_MS = 2 * 60 * 60_000;

/** SteamCMD's config directory, file name → base64 contents. */
type Session = Record<string, string>;

const ACCOUNT_INCLUDE = {
  owner: { select: { username: true } },
  shares: { select: { user: { select: { id: true, username: true } } } },
} as const;

interface AccountRow {
  id: string;
  ownerId: string;
  label: string;
  needsLogin: boolean;
  sharedWithAll: boolean;
  createdAt: Date;
  owner: { username: string };
  shares: { user: { id: string; username: string } }[];
}

const isAdmin = (user: AuthUser) => (user.role ?? "admin") === "admin";

@Injectable()
export class SteamAccountsService {
  private readonly logger = new Logger(SteamAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly docker: DockerService,
  ) {}

  static canUse(row: Pick<AccountRow, "ownerId" | "sharedWithAll" | "shares">, userId: string): boolean {
    return row.ownerId === userId || row.sharedWithAll || row.shares.some((s) => s.user.id === userId);
  }

  private toDto(row: AccountRow, user: AuthUser): SteamAccountDto {
    const mine = row.ownerId === user.sub;
    const dto: SteamAccountDto = {
      id: row.id,
      label: row.label,
      ownerName: row.owner.username,
      mine,
      usable: SteamAccountsService.canUse(row, user.sub),
      needsLogin: row.needsLogin,
      createdAt: row.createdAt.toISOString(),
    };
    if (mine || isAdmin(user)) {
      dto.sharedWithAll = row.sharedWithAll;
      dto.sharedWith = row.shares.map((s) => s.user);
    }
    return dto;
  }

  /** Accounts the user can use, plus every account for admins, who may unshare or delete them. */
  async list(user: AuthUser): Promise<SteamAccountDto[]> {
    const rows = await this.prisma.steamAccount.findMany({
      include: ACCOUNT_INCLUDE,
      orderBy: { createdAt: "asc" },
    });
    return rows
      .filter((r) => isAdmin(user) || SteamAccountsService.canUse(r, user.sub))
      .map((r) => this.toDto(r, user));
  }

  /** Refuses an account the user may not use: its owner shares it, an admin role does not. */
  async assertUsable(accountId: string, user: AuthUser): Promise<void> {
    const row = await this.prisma.steamAccount.findUnique({ where: { id: accountId }, include: ACCOUNT_INCLUDE });
    if (!row || !SteamAccountsService.canUse(row, user.sub)) {
      throw new ForbiddenException("That Steam account isn't shared with you.");
    }
  }

  /** The other Palisade users an owner can share with. */
  shareTargets(user: AuthUser): Promise<{ id: string; username: string }[]> {
    return this.prisma.user.findMany({
      where: { id: { not: user.sub } },
      select: { id: true, username: true },
      orderBy: { username: "asc" },
    });
  }

  async add(
    user: AuthUser,
    body: { label: string; username: string; password: string; guardCode?: string },
  ): Promise<SteamLoginResult> {
    const label = body.label.trim();
    if (!label) throw new BadRequestException("Give the account a name.");
    const run = await this.runLogin(body.username, body.password, body.guardCode);
    if (run.outcome !== "ok") return this.loginFailure(run.outcome, !!body.guardCode);
    const row = await this.prisma.steamAccount.create({
      data: {
        ownerId: user.sub,
        label,
        usernameEnc: this.crypto.encrypt(body.username),
        sessionEnc: this.crypto.encrypt(JSON.stringify(run.session)),
      },
      include: ACCOUNT_INCLUDE,
    });
    return { status: "ok", account: this.toDto(row, user) };
  }

  /** Signs a stored account in again once Steam has dropped its login token. */
  async relogin(
    user: AuthUser,
    id: string,
    body: { password: string; guardCode?: string },
  ): Promise<SteamLoginResult> {
    const row = await this.find(id);
    if (row.ownerId !== user.sub) throw new ForbiddenException("Only the account's owner can sign it in.");
    const username = this.crypto.decrypt(row.usernameEnc);
    const run = await this.runLogin(username, body.password, body.guardCode);
    if (run.outcome !== "ok") return this.loginFailure(run.outcome, !!body.guardCode);
    const saved = await this.prisma.steamAccount.update({
      where: { id },
      data: { sessionEnc: this.crypto.encrypt(JSON.stringify(run.session)), needsLogin: false },
      include: ACCOUNT_INCLUDE,
    });
    return { status: "ok", account: this.toDto(saved, user) };
  }

  /** Owners share freely; an admin who is not the owner may only take sharing away. */
  async setSharing(
    user: AuthUser,
    id: string,
    body: { all: boolean; userIds: string[] },
  ): Promise<SteamAccountDto> {
    const row = await this.find(id);
    const owner = row.ownerId === user.sub;
    if (!owner && !isAdmin(user)) throw new ForbiddenException("Only the account's owner can share it.");
    const current = new Set(row.shares.map((s) => s.user.id));
    const userIds = [...new Set(body.userIds)].filter((u) => u !== row.ownerId);
    if (!owner && ((body.all && !row.sharedWithAll) || userIds.some((u) => !current.has(u)))) {
      throw new ForbiddenException("Only the account's owner can share it with more people.");
    }
    const saved = await this.prisma.$transaction(async (tx) => {
      await tx.steamAccountShare.deleteMany({ where: { accountId: id } });
      if (userIds.length) {
        await tx.steamAccountShare.createMany({ data: userIds.map((userId) => ({ accountId: id, userId })) });
      }
      return tx.steamAccount.update({
        where: { id },
        data: { sharedWithAll: body.all },
        include: ACCOUNT_INCLUDE,
      });
    });
    return this.toDto(saved, user);
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const row = await this.find(id);
    if (row.ownerId !== user.sub && !isAdmin(user)) {
      throw new ForbiddenException("Only the account's owner or an admin can remove it.");
    }
    await this.prisma.steamAccount.delete({ where: { id } });
  }

  private async find(id: string): Promise<AccountRow & { usernameEnc: string }> {
    const row = await this.prisma.steamAccount.findUnique({ where: { id }, include: ACCOUNT_INCLUDE });
    if (!row) throw new NotFoundException("Steam account not found");
    return row;
  }

  private loginFailure(outcome: LoginOutcome, triedCode: boolean): SteamLoginResult {
    if ((outcome === "guard-email" || outcome === "guard-mobile") && !triedCode) {
      return { status: "guard", kind: outcome === "guard-email" ? "email" : "mobile" };
    }
    const messages: Partial<Record<LoginOutcome, string>> = {
      "guard-email": "Steam did not accept that Steam Guard code. Check the newest email from Steam and try again.",
      "guard-mobile": "Steam did not accept that code. Use the code the Steam Mobile app shows right now.",
      "bad-password": "Steam says the username or password is wrong.",
      "rate-limited": "Steam is limiting sign-in attempts from this server. Wait a while, then try again.",
    };
    throw new BadRequestException(messages[outcome] ?? "Steam sign-in failed. Try again in a moment.");
  }

  /**
   * Installs or updates a Steam app into `installHostDir` with the account's cached
   * login, then keeps whatever login SteamCMD refreshed. Throws a message for the user.
   */
  async downloadApp(accountId: string, appId: number, installHostDir: string, gameLabel: string): Promise<void> {
    const row = await this.prisma.steamAccount.findUnique({ where: { id: accountId } });
    if (!row) throw new Error(`The Steam account this server downloads ${gameLabel} with was removed. Pick another one.`);
    if (row.needsLogin) throw new Error(`Steam ended the sign-in for "${row.label}". Its owner must sign in again on the Steam page.`);
    const username = this.crypto.decrypt(row.usernameEnc);
    const session = JSON.parse(this.crypto.decrypt(row.sessionEnc)) as Session;
    const run = await this.runSteamcmd(downloadScript(username, appId), session, [`${installHostDir}:${STEAM_INSTALL_DIR}`], DOWNLOAD_TIMEOUT_MS);
    const outcome = classifyDownload(run.log);
    if (run.session) {
      await this.prisma.steamAccount.update({
        where: { id: accountId },
        data: { sessionEnc: this.crypto.encrypt(JSON.stringify(run.session)) },
      });
    }
    if (outcome === "ok") return;
    this.logger.warn(`Steam download of ${appId}: ${outcome}; ${scrub(run.log, [username]).slice(-400)}`);
    if (outcome === "needs-login") {
      await this.prisma.steamAccount.update({ where: { id: accountId }, data: { needsLogin: true } });
      throw new Error(`Steam ended the sign-in for "${row.label}". Its owner must sign in again on the Steam page.`);
    }
    if (outcome === "not-owned") throw new Error(`"${row.label}" does not own ${gameLabel}, so Steam will not download it.`);
    if (outcome === "disk-full") throw new Error(`Not enough disk space to download ${gameLabel}.`);
    throw new Error(`Downloading ${gameLabel} failed. Try again in a moment.`);
  }

  private async runLogin(
    username: string,
    password: string,
    guardCode: string | undefined,
  ): Promise<{ outcome: LoginOutcome; session: Session }> {
    const run = await this.runSteamcmd(loginScript(username, password, guardCode), null, [], LOGIN_TIMEOUT_MS);
    const outcome = classifyLogin(run.log);
    if (outcome !== "ok" || !run.session) {
      this.logger.warn(`Steam sign-in: ${outcome}; ${scrub(run.log, [username, password, guardCode]).slice(-400)}`);
      if (outcome === "ok") throw new BadRequestException("Steam signed in but SteamCMD kept no login.");
      return { outcome, session: {} };
    }
    return { outcome, session: run.session };
  }

  /**
   * Runs one SteamCMD script in a throwaway container. The script (which may hold a
   * password) and the login files live in a work directory deleted as soon as it exits.
   */
  private async runSteamcmd(
    script: string,
    session: Session | null,
    binds: string[],
    timeoutMs: number,
  ): Promise<{ log: string; session: Session | null }> {
    const runId = randomUUID();
    const local = LocalPaths.steamWork(runId);
    const host = HostPaths.steamWork(runId);
    try {
      await mkdir(`${local}/script`, { recursive: true, mode: 0o700 });
      await mkdir(`${local}/config`, { recursive: true, mode: 0o700 });
      await writeFile(`${local}/script/run.txt`, script, { mode: 0o600 });
      for (const [name, b64] of Object.entries(session ?? {})) {
        await writeFile(`${local}/config/${name}`, Buffer.from(b64, "base64"), { mode: 0o600 });
      }
      await this.docker.pullImage(STEAMCMD_IMAGE);
      const res = await this.docker.runToCompletion(
        {
          Image: STEAMCMD_IMAGE,
          Cmd: ["+runscript", "/palisade/run.txt"],
          HostConfig: {
            Binds: [`${host}/script:/palisade:ro`, `${host}/config:${STEAM_CONFIG_DIR}`, ...binds],
          },
        },
        undefined,
        timeoutMs,
      );
      return { log: res.log, session: await this.readSession(`${local}/config`) };
    } finally {
      await rm(local, { recursive: true, force: true });
    }
  }

  /** SteamCMD's config directory as files, or null when it kept no login. */
  private async readSession(dir: string): Promise<Session | null> {
    const session: Session = {};
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isFile()) session[entry.name] = (await readFile(`${dir}/${entry.name}`)).toString("base64");
    }
    return session["config.vdf"] ? session : null;
  }
}
