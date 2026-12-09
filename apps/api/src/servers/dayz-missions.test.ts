import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAYZ_OFFICIAL_MAPS } from "@ark/shared";
import { ensureDayzMissions, missingDayzMissions } from "./dayz-missions";

/** A tarball shaped like GitHub's codeload archive of DayZ-Central-Economy. */
async function fakeArchive(): Promise<Buffer> {
  const root = await mkdtemp(join(tmpdir(), "dayz-src-"));
  const top = join(root, "DayZ-Central-Economy-master");
  for (const m of [...DAYZ_OFFICIAL_MAPS, "halloweenOffline.chernarusplus"]) {
    await mkdir(join(top, m, "db"), { recursive: true });
    await writeFile(join(top, m, "init.c"), `// ${m} from upstream`);
    await writeFile(join(top, m, "db", "types.xml"), "<types/>");
  }
  const tgz = join(root, "a.tar.gz");
  execFileSync("tar", ["czf", tgz, "-C", root, "DayZ-Central-Economy-master"]);
  return readFile(tgz);
}

const fetchOf = (body: Buffer, status = 200) =>
  (async () => new Response(body, { status })) as unknown as typeof fetch;

describe("ensureDayzMissions", () => {
  it("installs every official mission on a fresh Linux install (the depot has none)", async () => {
    const game = await mkdtemp(join(tmpdir(), "dayz-game-"));
    const installed = await ensureDayzMissions(game, fetchOf(await fakeArchive()));
    expect(installed.sort()).toEqual([...DAYZ_OFFICIAL_MAPS].sort());
    expect((await readdir(join(game, "mpmissions"))).sort()).toEqual([...DAYZ_OFFICIAL_MAPS].sort());
    expect(await missingDayzMissions(game)).toEqual([]);
  });

  it("never overwrites a map that is already there (it holds the world and owner edits)", async () => {
    const game = await mkdtemp(join(tmpdir(), "dayz-game-"));
    const chern = join(game, "mpmissions", "dayzOffline.chernarusplus");
    await mkdir(join(chern, "storage_1"), { recursive: true });
    await writeFile(join(chern, "init.c"), "// edited by the owner");
    await writeFile(join(chern, "storage_1", "players.db"), "world");

    const installed = await ensureDayzMissions(game, fetchOf(await fakeArchive()));
    expect(installed).not.toContain("dayzOffline.chernarusplus");
    expect(await readFile(join(chern, "init.c"), "utf8")).toBe("// edited by the owner");
    expect(await readFile(join(chern, "storage_1", "players.db"), "utf8")).toBe("world");
  });

  it("does not download when nothing is missing", async () => {
    const game = await mkdtemp(join(tmpdir(), "dayz-game-"));
    for (const m of DAYZ_OFFICIAL_MAPS) {
      await mkdir(join(game, "mpmissions", m), { recursive: true });
      await writeFile(join(game, "mpmissions", m, "init.c"), "");
    }
    const boom = (async () => {
      throw new Error("should not fetch");
    }) as unknown as typeof fetch;
    expect(await ensureDayzMissions(game, boom)).toEqual([]);
  });

  it("reports a failed download", async () => {
    const game = await mkdtemp(join(tmpdir(), "dayz-game-"));
    await expect(ensureDayzMissions(game, fetchOf(Buffer.from(""), 503))).rejects.toThrow(/503/);
  });
});
