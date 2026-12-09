import { describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAYZ_CATALOG } from "../catalog/dayz.catalog";
import { applyDayzMissionSettings, ORIGINALS_FILE } from "./dayz-mission-config";

// Trimmed from Bohemia's shipped mission files (DayZ 1.30).
const gameplay = (lighting: number, personalLight: boolean) => `{
	"version": 123,
	"GeneralData": { "disableBaseDamage": false, "disableContainerDamage": false, "disableRespawnDialog": false },
	"PlayerData": {
		"disablePersonalLight": ${personalLight},
		"StaminaData": { "sprintStaminaModifierErc": 1.0, "staminaMax": 100.0 }
	},
	"WorldsData": { "lightingConfig": ${lighting}, "objectSpawnersArr": [], "environmentMinTemps": [-3, -2, 0] },
	"MapData": { "ignoreMapOwnership": false, "displayPlayerPosition": false, "displayNavInfo": true }
}`;
const globals = (zombies: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<variables>
    <var name="AnimalMaxCount" type="0" value="200"/>
    <var name="FoodDecay" type="0" value="1"/>
    <var name="LootDamageMax" type="1" value="0.82"/>
    <var name="ZombieMaxCount" type="0" value="${zombies}"/>
</variables>
`;

async function mission(lighting = 0, personalLight = false, zombies = 1000): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dayz-mission-"));
  await mkdir(join(dir, "db"));
  await writeFile(join(dir, "cfggameplay.json"), gameplay(lighting, personalLight));
  await writeFile(join(dir, "db", "globals.xml"), globals(zombies));
  return dir;
}
const readJson = async (dir: string) => JSON.parse(await readFile(join(dir, "cfggameplay.json"), "utf8"));
const readXml = (dir: string) => readFile(join(dir, "db", "globals.xml"), "utf8");

/** What the UI stores after a save: every setting, at its default. */
const allDefaults = (): Record<string, unknown> =>
  Object.fromEntries(DAYZ_CATALOG.settings.map((d) => [d.key, d.default]));

describe("applyDayzMissionSettings", () => {
  it("leaves the map's files untouched when every setting is at its default", async () => {
    const dir = await mission(2, false, 1200); // Sakhal-style lighting, Nasdara-style infected count
    const before = [await readFile(join(dir, "cfggameplay.json"), "utf8"), await readXml(dir)];
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, allDefaults());
    expect([await readFile(join(dir, "cfggameplay.json"), "utf8"), await readXml(dir)]).toEqual(before);
  });

  it("writes changed gameplay and economy values", async () => {
    const dir = await mission();
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, {
      ...allDefaults(),
      "gp.PlayerData.StaminaData.sprintStaminaModifierErc": 0,
      "gp.GeneralData.disableBaseDamage": true,
      "gp.MapData.displayPlayerPosition": true,
      "gp.WorldsData.lightingConfig": "1",
      "gp.PlayerData.disablePersonalLight": "true",
      "ce.ZombieMaxCount": 2500,
      "ce.FoodDecay": false,
      "ce.LootDamageMax": 0.5,
    });
    const j = await readJson(dir);
    expect(j.PlayerData.StaminaData.sprintStaminaModifierErc).toBe(0);
    expect(j.PlayerData.StaminaData.staminaMax).toBe(100); // untouched
    expect(j.GeneralData.disableBaseDamage).toBe(true);
    expect(j.MapData.displayPlayerPosition).toBe(true);
    expect(j.WorldsData.lightingConfig).toBe(1);
    expect(j.PlayerData.disablePersonalLight).toBe(true);
    expect(j.WorldsData.environmentMinTemps).toEqual([-3, -2, 0]); // arrays survive
    const x = await readXml(dir);
    expect(x).toContain('<var name="ZombieMaxCount" type="0" value="2500"/>');
    expect(x).toContain('<var name="FoodDecay" type="0" value="0"/>');
    expect(x).toContain('<var name="LootDamageMax" type="1" value="0.5"/>');
    expect(x).toContain('<var name="AnimalMaxCount" type="0" value="200"/>');
  });

  it("restores the map's shipped value when a setting goes back to default", async () => {
    const dir = await mission(2, false, 1200);
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, {
      ...allDefaults(),
      "gp.WorldsData.lightingConfig": "0",
      "ce.ZombieMaxCount": 300,
    });
    expect((await readJson(dir)).WorldsData.lightingConfig).toBe(0);
    expect(await readXml(dir)).toContain('name="ZombieMaxCount" type="0" value="300"');

    await applyDayzMissionSettings(dir, DAYZ_CATALOG, allDefaults());
    expect((await readJson(dir)).WorldsData.lightingConfig).toBe(2); // Sakhal's own
    expect(await readXml(dir)).toContain('name="ZombieMaxCount" type="0" value="1200"'); // Nasdara's own
    expect(JSON.parse(await readFile(join(dir, ORIGINALS_FILE), "utf8"))).toEqual({ gameplay: {}, economy: {} });
  });

  it("keeps the first shipped value across repeated changes", async () => {
    const dir = await mission();
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, { ...allDefaults(), "ce.ZombieMaxCount": 2000 });
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, { ...allDefaults(), "ce.ZombieMaxCount": 3000 });
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, allDefaults());
    expect(await readXml(dir)).toContain('name="ZombieMaxCount" type="0" value="1000"');
  });

  it("adds a key the map doesn't ship and removes it again on restore", async () => {
    const dir = await mission();
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, { ...allDefaults(), "gp.VehicleData.carDecayMultiplier": 1.5 });
    expect((await readJson(dir)).VehicleData.carDecayMultiplier).toBe(1.5);
    await applyDayzMissionSettings(dir, DAYZ_CATALOG, allDefaults());
    expect((await readJson(dir)).VehicleData.carDecayMultiplier).toBeUndefined();
  });
});
