import { Game, SettingTarget, type SettingDef, type SettingsCatalog } from "@ark/shared";

/**
 * DayZ catalog. Each key is a serverDZ.cfg key, written by renderDayzConfig. The server
 * name, passwords, player cap, mission (map) and query port are first-class fields the
 * renderer fills itself. The loot economy (types.xml etc.) is per-mission XML, edited
 * through the Files tab rather than here.
 */
function cfg(
  key: string,
  label: string,
  category: string,
  type: SettingDef["type"],
  def: SettingDef["default"],
  extra: Partial<SettingDef> = {},
): SettingDef {
  return { key, label, category, target: SettingTarget.Env, type, default: def, ...extra };
}

const settings: SettingDef[] = [
  cfg("disable3rdPerson", "First person only", "Gameplay", "bool", false, {
    help: "Turns off the third-person camera for everyone.",
  }),
  cfg("disableCrosshair", "Hide the crosshair", "Gameplay", "bool", false),
  cfg("disablePersonalLight", "No personal light at night", "Gameplay", "bool", true, {
    help: "Removes the faint light around each player, so nights are properly dark.",
  }),
  cfg("lightingConfig", "Night darkness", "Gameplay", "enum", "0", {
    choices: [
      { value: "0", label: "Brighter nights" },
      { value: "1", label: "Darker nights" },
    ],
  }),
  cfg("disableVoN", "Turn off voice chat", "Gameplay", "bool", false),
  cfg("serverTime", "Start time", "Time", "string", "SystemTime", {
    help: 'In-game time when the server starts: "SystemTime" follows the server clock, or a date like 2015/4/8/17/23.',
  }),
  cfg("serverTimeAcceleration", "Day speed", "Time", "int", 12, {
    min: 0,
    max: 24,
    step: 1,
    unit: "x",
    help: "How much faster than real time the day passes. 12 gives a 2-hour day.",
  }),
  cfg("serverNightTimeAcceleration", "Extra night speed", "Time", "int", 1, {
    min: 1,
    max: 64,
    step: 1,
    unit: "x",
    help: "Multiplies the day speed at night, to shorten nights.",
  }),
  cfg("serverTimePersistent", "Keep the in-game time across restarts", "Time", "bool", false),
  cfg("loginQueueConcurrentPlayers", "Players let in at once", "Server", "int", 5, {
    min: 1,
    max: 30,
    step: 1,
    advanced: true,
    help: "How many queued players load in at the same time.",
  }),
];

export const DAYZ_CATALOG: SettingsCatalog = { game: Game.DAYZ, version: "1", settings };
