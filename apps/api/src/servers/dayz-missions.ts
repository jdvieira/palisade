import { cp, mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAYZ_OFFICIAL_MAPS } from "@ark/shared";
import { extractTarGzSafe } from "../common/safe-extract";

/**
 * The Linux DayZ server depot ships NO `mpmissions` folder, so a fresh install
 * can't load any map and the server shuts itself down ~10 s after boot. Bohemia
 * publishes the official mission folders in its DayZ-Central-Economy repo; this
 * copies the missing ones into `gamefiles/mpmissions`.
 *
 * Existing folders are never touched: each holds that map's world
 * (`storage_1`) and any edits the owner made to its economy files.
 */
export const DAYZ_MISSIONS_URL =
  "https://codeload.github.com/BohemiaInteractive/DayZ-Central-Economy/tar.gz/refs/heads/master";

const exists = (p: string) =>
  stat(p)
    .then(() => true)
    .catch(() => false);

/** The official mission folders not yet present under `<gamefiles>/mpmissions`. */
export async function missingDayzMissions(gamefilesDir: string): Promise<string[]> {
  const missing: string[] = [];
  for (const m of DAYZ_OFFICIAL_MAPS) {
    if (!(await exists(join(gamefilesDir, "mpmissions", m, "init.c")))) missing.push(m);
  }
  return missing;
}

/** Install any missing official mission folders. Returns the ones installed. */
export async function ensureDayzMissions(
  gamefilesDir: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  const missing = await missingDayzMissions(gamefilesDir);
  if (missing.length === 0) return [];

  const work = await mkdtemp(join(tmpdir(), "dayz-missions-"));
  try {
    const res = await fetchImpl(DAYZ_MISSIONS_URL, { signal: AbortSignal.timeout(5 * 60_000) });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const archive = join(work, "missions.tar.gz");
    await writeFile(archive, Buffer.from(await res.arrayBuffer()));
    const out = join(work, "out");
    await mkdir(out);
    await extractTarGzSafe(archive, out);
    // The tarball has one top-level folder (DayZ-Central-Economy-master).
    const [top] = await readdir(out);
    if (!top) throw new Error("the mission archive was empty");

    const dest = join(gamefilesDir, "mpmissions");
    await mkdir(dest, { recursive: true });
    const installed: string[] = [];
    for (const m of missing) {
      const src = join(out, top, m);
      if (!(await exists(src))) continue;
      await cp(src, join(dest, m), { recursive: true, force: false, errorOnExist: false });
      installed.push(m);
    }
    return installed;
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}
