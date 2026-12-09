import { describe, it, expect, vi } from "vitest";
import { ForbiddenException } from "@nestjs/common";
import { SteamAccountsService } from "./steam-accounts.service";
import type { AuthUser } from "../auth/auth-user";

interface Account {
  id: string;
  ownerId: string;
  label: string;
  usernameEnc: string;
  sessionEnc: string;
  needsLogin: boolean;
  sharedWithAll: boolean;
  createdAt: Date;
}

const users = [
  { id: "u-owner", username: "mike" },
  { id: "u-admin", username: "justin" },
  { id: "u-friend", username: "ellie" },
  { id: "u-other", username: "noah" },
];
const owner: AuthUser = { sub: "u-owner", role: "viewer", ver: 0, restricted: false };
const admin: AuthUser = { sub: "u-admin", role: "admin", ver: 0, restricted: false };
const friend: AuthUser = { sub: "u-friend", role: "operator", ver: 0, restricted: false };
const other: AuthUser = { sub: "u-other", role: "operator", ver: 0, restricted: false };

function makeService(seed: { shares?: string[]; all?: boolean } = {}) {
  const accounts: Account[] = [
    {
      id: "a1",
      ownerId: "u-owner",
      label: "Mike's Steam",
      usernameEnc: "enc(mikesteam)",
      sessionEnc: 'enc({"config.vdf":"dG9rZW4="})',
      needsLogin: false,
      sharedWithAll: seed.all ?? false,
      createdAt: new Date("2026-12-08T00:00:00Z"),
    },
  ];
  let shares = (seed.shares ?? []).map((userId) => ({ accountId: "a1", userId }));
  const joined = (a: Account) => ({
    ...a,
    owner: { username: users.find((u) => u.id === a.ownerId)!.username },
    shares: shares
      .filter((s) => s.accountId === a.id)
      .map((s) => ({ user: users.find((u) => u.id === s.userId)! })),
  });
  const steamAccount = {
    findMany: async () => accounts.map(joined),
    findUnique: async ({ where }: { where: { id: string } }) => {
      const a = accounts.find((x) => x.id === where.id);
      return a ? joined(a) : null;
    },
    create: vi.fn(async ({ data }: { data: Omit<Account, "id" | "needsLogin" | "sharedWithAll" | "createdAt"> }) => {
      const a = { id: "a2", needsLogin: false, sharedWithAll: false, createdAt: new Date(), ...data };
      accounts.push(a);
      return joined(a);
    }),
    update: async ({ where, data }: { where: { id: string }; data: Partial<Account> }) => {
      const a = accounts.find((x) => x.id === where.id)!;
      Object.assign(a, data);
      return joined(a);
    },
    delete: vi.fn(async ({ where }: { where: { id: string } }) => {
      accounts.splice(accounts.findIndex((x) => x.id === where.id), 1);
    }),
  };
  const steamAccountShare = {
    deleteMany: async ({ where }: { where: { accountId: string } }) => {
      shares = shares.filter((s) => s.accountId !== where.accountId);
    },
    createMany: async ({ data }: { data: { accountId: string; userId: string }[] }) => {
      shares.push(...data);
    },
  };
  const tx = { steamAccount, steamAccountShare };
  const prisma = { ...tx, $transaction: async <T>(fn: (t: typeof tx) => Promise<T>) => fn(tx) };
  const crypto = { encrypt: (s: string) => `enc(${s})`, decrypt: (s: string) => s.slice(4, -1) };
  const service = new SteamAccountsService(prisma as never, crypto as never, {} as never);
  return { service, steamAccount };
}

describe("SteamAccountsService", () => {
  it("shows an account only to its owner, the users it is shared with, and admins", async () => {
    const { service } = makeService({ shares: ["u-friend"] });
    expect(await service.list(owner)).toHaveLength(1);
    expect(await service.list(friend)).toHaveLength(1);
    expect(await service.list(admin)).toHaveLength(1);
    expect(await service.list(other)).toHaveLength(0);
  });

  it("never returns the Steam username or login token, and hides sharing from grantees", async () => {
    const { service } = makeService({ shares: ["u-friend"] });
    const seen = JSON.stringify([await service.list(owner), await service.list(friend), await service.list(admin)]);
    expect(seen).not.toContain("mikesteam");
    expect(seen).not.toContain("token");
    const [asFriend] = await service.list(friend);
    expect(asFriend?.sharedWith).toBeUndefined();
    expect(asFriend).toMatchObject({ label: "Mike's Steam", ownerName: "mike", mine: false });
  });

  it("lets everyone use an account shared with all", async () => {
    const { service } = makeService({ all: true });
    expect(await service.list(other)).toHaveLength(1);
  });

  it("lets the owner share with anyone", async () => {
    const { service } = makeService();
    const dto = await service.setSharing(owner, "a1", { all: false, userIds: ["u-friend", "u-other"] });
    expect(dto.sharedWith?.map((u) => u.username)).toEqual(["ellie", "noah"]);
  });

  it("lets an admin take sharing away but never widen it", async () => {
    const { service } = makeService({ shares: ["u-friend"], all: true });
    await expect(service.setSharing(admin, "a1", { all: true, userIds: ["u-friend", "u-other"] })).rejects.toThrow(
      ForbiddenException,
    );
    const dto = await service.setSharing(admin, "a1", { all: false, userIds: [] });
    expect(dto).toMatchObject({ sharedWithAll: false, sharedWith: [] });
    await expect(service.setSharing(admin, "a1", { all: true, userIds: [] })).rejects.toThrow(ForbiddenException);
  });

  it("refuses sharing changes from a user it was only shared with", async () => {
    const { service } = makeService({ shares: ["u-friend"] });
    await expect(service.setSharing(friend, "a1", { all: false, userIds: [] })).rejects.toThrow(ForbiddenException);
  });

  it("lets the owner or an admin remove it, nobody else", async () => {
    const { service, steamAccount } = makeService({ shares: ["u-friend"] });
    await expect(service.remove(friend, "a1")).rejects.toThrow(ForbiddenException);
    await service.remove(admin, "a1");
    expect(steamAccount.delete).toHaveBeenCalledOnce();
  });

  it("asks for a Steam Guard code without saving anything", async () => {
    const { service, steamAccount } = makeService();
    vi.spyOn(service as never, "runLogin").mockResolvedValue({ outcome: "guard-mobile", session: {} } as never);
    const res = await service.add(owner, { label: "Mine", username: "bob", password: "pw" });
    expect(res).toEqual({ status: "guard", kind: "mobile" });
    expect(steamAccount.create).not.toHaveBeenCalled();
  });

  it("stores only the encrypted username and session, never the password", async () => {
    const { service, steamAccount } = makeService();
    vi.spyOn(service as never, "runLogin").mockResolvedValue({
      outcome: "ok",
      session: { "config.vdf": "dG9rZW4=" },
    } as never);
    const res = await service.add(owner, { label: "Mine", username: "bob", password: "hunter2", guardCode: "123" });
    expect(res.status).toBe("ok");
    const saved = JSON.stringify(steamAccount.create.mock.calls[0]?.[0]);
    expect(saved).not.toContain("hunter2");
    expect(saved).toContain("enc(bob)");
  });

  it("only lets the owner sign an account in again", async () => {
    const { service } = makeService({ shares: ["u-friend"] });
    await expect(service.relogin(admin, "a1", { password: "pw" })).rejects.toThrow(ForbiddenException);
  });

  it("downloads with the cached login and keeps the session SteamCMD refreshed", async () => {
    const { service } = makeService();
    const run = vi.spyOn(service as never, "runSteamcmd").mockResolvedValue({
      log: "Waiting for user info...OK\nSuccess! App '223350' fully installed.\n",
      session: { "config.vdf": "bmV3" },
    } as never);
    await service.downloadApp("a1", 223350, "/host/gamefiles", "DayZ");
    const [script, session, binds] = run.mock.calls[0] as unknown as [string, unknown, string[]];
    expect(script).toContain('login "mikesteam"\n');
    expect(script).not.toContain("token");
    expect(session).toEqual({ "config.vdf": "dG9rZW4=" });
    expect(binds).toEqual(["/host/gamefiles:/game"]);
    const listed = await service.list(owner);
    expect(listed[0]?.needsLogin).toBe(false);
  });

  it("tells the user when the account does not own the game", async () => {
    const { service } = makeService();
    vi.spyOn(service as never, "runSteamcmd").mockResolvedValue({
      log: "Waiting for user info...OK\nERROR! Failed to install app '223350' (No subscription)\n",
      session: null,
    } as never);
    await expect(service.downloadApp("a1", 223350, "/h", "DayZ")).rejects.toThrow(/does not own DayZ/);
  });

  it("flags the account for a new sign-in when Steam rejects its login", async () => {
    const { service } = makeService();
    vi.spyOn(service as never, "runSteamcmd").mockResolvedValue({
      log: "Logging in user '***' to Steam Public...FAILED (Invalid Password)\n",
      session: null,
    } as never);
    await expect(service.downloadApp("a1", 223350, "/h", "DayZ")).rejects.toThrow(/sign in again/);
    expect((await service.list(owner))[0]?.needsLogin).toBe(true);
    await expect(service.downloadApp("a1", 223350, "/h", "DayZ")).rejects.toThrow(/sign in again/);
  });
});
