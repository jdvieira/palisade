import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { SettingDef, SettingsCatalog } from "@ark/shared";
import { DAYZ_ECONOMY_PREFIX, DAYZ_GAMEPLAY_PREFIX } from "../catalog/dayz.catalog";

/**
 * Applies the DayZ Gameplay (cfggameplay.json) and World (db/globals.xml) settings to
 * one map's mission folder. The maps ship different values for some keys, so a
 * setting is written only when it differs from the catalog default. The first time a
 * key is changed its shipped value is saved in ORIGINALS_FILE; putting the setting
 * back to its default restores that value, so the map is left as Bohemia shipped it.
 */
export const ORIGINALS_FILE = ".palisade-originals.json";
const GAMEPLAY_FILE = "cfggameplay.json";
const ECONOMY_FILE = join("db", "globals.xml");

/** A key that wasn't in the shipped file at all (restore = remove it). */
const ABSENT = "__absent__";

interface Originals {
  gameplay: Record<string, unknown>;
  economy: Record<string, string>;
}

/** What a stored setting value means for the file: a value to write, or "restore". */
type Wanted = { restore: true } | { restore: false; value: unknown };

function wanted(def: SettingDef, raw: unknown): Wanted {
  const value = raw === undefined || raw === null ? def.default : raw;
  if (def.type === "enum" && value === "") return { restore: true }; // "Map default"
  if (String(value) === String(def.default)) return { restore: true };
  if (def.type === "enum") {
    if (value === "true" || value === "false") return { restore: false, value: value === "true" };
    const n = Number(value);
    return { restore: false, value: Number.isFinite(n) ? n : value };
  }
  if (def.type === "int" || def.type === "float") {
    const n = Number(value);
    return Number.isFinite(n) ? { restore: false, value: n } : { restore: true };
  }
  return { restore: false, value };
}

/** Patch cfggameplay.json text. Returns null when nothing changes. */
export function patchGameplayJson(
  text: string,
  changes: Map<string, Wanted>,
  originals: Record<string, unknown>,
): string | null {
  const root = JSON.parse(text) as Record<string, unknown>;
  let changed = false;
  for (const [path, want] of changes) {
    const parts = path.split(".");
    const leaf = parts.pop()!;
    let node: Record<string, unknown> | null = root;
    for (const p of parts) {
      if (typeof node[p] !== "object" || node[p] === null) {
        if (want.restore) {
          node = null; // nothing there to restore into
          break;
        }
        node[p] = {};
      }
      node = node[p] as Record<string, unknown>;
    }
    if (node === null) {
      delete originals[path];
      continue;
    }
    if (want.restore) {
      if (!(path in originals)) continue;
      const orig = originals[path];
      if (orig === ABSENT) delete node[leaf];
      else node[leaf] = orig;
      delete originals[path];
      changed = true;
      continue;
    }
    if (!(path in originals)) originals[path] = leaf in node ? node[leaf] : ABSENT;
    if (node[leaf] !== want.value) {
      node[leaf] = want.value;
      changed = true;
    }
  }
  return changed ? `${JSON.stringify(root, null, 4)}\n` : null;
}

/** Patch globals.xml text (`<var name="X" type="0" value="…"/>`). Null when unchanged. */
export function patchGlobalsXml(
  text: string,
  changes: Map<string, Wanted>,
  originals: Record<string, string>,
): string | null {
  let out = text;
  for (const [name, want] of changes) {
    const re = new RegExp(`(<var\\s+name="${name}"[^>]*?\\svalue=")([^"]*)(")`);
    const m = re.exec(out);
    if (!m) continue; // this map doesn't have the variable
    let next: string;
    if (want.restore) {
      if (!(name in originals)) continue;
      next = originals[name] ?? m[2] ?? "";
      delete originals[name];
    } else {
      if (!(name in originals)) originals[name] = m[2] ?? "";
      next = typeof want.value === "boolean" ? (want.value ? "1" : "0") : String(want.value);
    }
    out = out.replace(re, (_all, head: string, _old: string, tail: string) => `${head}${next}${tail}`);
  }
  return out === text ? null : out;
}

/** Apply the settings to `missionDir` (gamefiles/mpmissions/<map>). */
export async function applyDayzMissionSettings(
  missionDir: string,
  catalog: SettingsCatalog,
  values: Record<string, unknown>,
): Promise<void> {
  const gameplay = new Map<string, Wanted>();
  const economy = new Map<string, Wanted>();
  for (const def of catalog.settings) {
    if (def.key.startsWith(DAYZ_GAMEPLAY_PREFIX)) {
      gameplay.set(def.key.slice(DAYZ_GAMEPLAY_PREFIX.length), wanted(def, values[def.key]));
    } else if (def.key.startsWith(DAYZ_ECONOMY_PREFIX)) {
      economy.set(def.key.slice(DAYZ_ECONOMY_PREFIX.length), wanted(def, values[def.key]));
    }
  }

  const originalsPath = join(missionDir, ORIGINALS_FILE);
  const originals: Originals = await readFile(originalsPath, "utf8")
    .then((t) => ({ gameplay: {}, economy: {}, ...(JSON.parse(t) as Partial<Originals>) }))
    .catch(() => ({ gameplay: {}, economy: {} }));
  const before = JSON.stringify(originals);

  // Save the originals first: if a patch then fails half-way, they're still on disk.
  const gameplayPath = join(missionDir, GAMEPLAY_FILE);
  const gameplayText = await readFile(gameplayPath, "utf8");
  const gameplayOut = patchGameplayJson(gameplayText, gameplay, originals.gameplay);
  const economyPath = join(missionDir, ECONOMY_FILE);
  const economyText = await readFile(economyPath, "utf8");
  const economyOut = patchGlobalsXml(economyText, economy, originals.economy);

  if (JSON.stringify(originals) !== before) await writeFile(originalsPath, JSON.stringify(originals, null, 2), "utf8");
  if (gameplayOut !== null) await writeFile(gameplayPath, gameplayOut, "utf8");
  if (economyOut !== null) await writeFile(economyPath, economyOut, "utf8");
}
