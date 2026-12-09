import { Game, SettingTarget, type SettingDef, type SettingsCatalog } from "@ark/shared";

/**
 * DayZ catalog, in three parts:
 *
 * - serverDZ.cfg keys (plain keys), written by renderDayzConfig. The server name,
 *   passwords, player cap, mission (map) and query port are first-class fields the
 *   renderer fills itself.
 * - Gameplay (`gp.` + the JSON path in the map's cfggameplay.json) and
 * - World economy (`ce.` + the variable name in the map's db/globals.xml). Both are
 *   patched into the selected map's mission folder before each start (noEmit here).
 *   The maps ship different values for some of them, so a value is written only when
 *   it differs from the catalog default; at the default the map keeps its own value.
 *   Defaults are Bohemia's, from the Chernarus mission files.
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

/** Prefix of gameplay keys: `gp.PlayerData.StaminaData.staminaMax`. */
export const DAYZ_GAMEPLAY_PREFIX = "gp.";
/** Prefix of economy keys: `ce.ZombieMaxCount`. */
export const DAYZ_ECONOMY_PREFIX = "ce.";
/** serverDZ.cfg's message-of-the-day list, one message per line in the UI. */
export const DAYZ_MOTD_KEY = "motd";

function gp(path: string, label: string, category: string, type: SettingDef["type"], def: SettingDef["default"], extra: Partial<SettingDef> = {}): SettingDef {
  return cfg(DAYZ_GAMEPLAY_PREFIX + path, label, category, type, def, { noEmit: true, ...extra });
}
function ce(name: string, label: string, category: string, type: SettingDef["type"], def: SettingDef["default"], extra: Partial<SettingDef> = {}): SettingDef {
  return cfg(DAYZ_ECONOMY_PREFIX + name, label, category, type, def, { noEmit: true, ...extra });
}

const MAP_DEFAULT = { value: "", label: "Map default" };
const secs = (min: number, max: number, extra: Partial<SettingDef> = {}): Partial<SettingDef> => ({ min, max, step: 1, unit: "s", ...extra });

const settings: SettingDef[] = [
  // ── serverDZ.cfg ────────────────────────────────────────────────────────────
  cfg("description", "Server description", "Server", "string", "", {
    help: "Shown under the server name in the in-game server browser (up to 255 characters).",
  }),
  cfg("enableWhitelist", "Whitelist only", "Server", "bool", false, {
    help: "Only players listed in whitelist.txt (Files tab) can join.",
  }),
  cfg("BattlEye", "BattlEye anti-cheat", "Server", "bool", true, {
    help: "Off disables anti-cheat for everyone who joins. Leave it on for a public server.",
  }),
  cfg("disableBanlist", "Ignore the ban list", "Server", "bool", false, { advanced: true, help: "Stops using ban.txt." }),
  cfg("disablePrioritylist", "Ignore the priority list", "Server", "bool", false, { advanced: true, help: "Stops using priority.txt, which lets listed players skip the login queue." }),
  cfg(DAYZ_MOTD_KEY, "Chat messages", "Server", "string", "", {
    help: 'Messages posted in chat in turn. Separate messages with "|", e.g. Welcome! | Be nice.',
  }),
  cfg("motdInterval", "Time between chat messages", "Server", "int", 300, secs(10, 3600)),

  cfg("disable3rdPerson", "First person only", "Gameplay", "bool", false, {
    help: "Turns off the third-person camera for everyone.",
  }),
  cfg("disableCrosshair", "Hide the crosshair", "Gameplay", "bool", false),
  cfg("disableVoN", "Turn off voice chat", "Gameplay", "bool", false),
  cfg("vonCodecQuality", "Voice chat quality", "Gameplay", "int", 20, {
    min: 0, max: 30, step: 1, advanced: true, help: "Higher sounds better and uses more bandwidth.",
  }),
  cfg("respawnTime", "Respawn delay", "Gameplay", "int", 5, {
    ...secs(0, 600), help: "How long a player waits after dying before they can make a new character.",
  }),
  cfg("enableDebugMonitor", "Show the debug monitor", "Gameplay", "bool", false, {
    help: "Shows each player a small panel with their health, blood and position.",
  }),
  cfg("defaultVisibility", "Terrain view distance", "Gameplay", "int", 1375, {
    min: 500, max: 10000, step: 25, unit: "m", advanced: true,
    help: "The furthest players can see terrain. A player's own lower setting still wins.",
  }),
  cfg("defaultObjectViewDistance", "Object view distance", "Gameplay", "int", 1375, {
    min: 500, max: 10000, step: 25, unit: "m", advanced: true,
    help: "The furthest players can see buildings and objects. A player's own lower setting still wins.",
  }),

  cfg("serverTime", "Start time", "Time", "string", "SystemTime", {
    help: 'In-game time when the server starts: "SystemTime" follows the server clock, or a date like 2015/4/8/17/23.',
  }),
  cfg("serverTimeAcceleration", "Day speed", "Time", "float", 12, {
    min: 0.1, max: 64, step: 0.1, unit: "x",
    help: "How much faster than real time the day passes. 12 gives a 2-hour day.",
  }),
  cfg("serverNightTimeAcceleration", "Extra night speed", "Time", "float", 1, {
    min: 0.1, max: 64, step: 0.1, unit: "x",
    help: "Multiplies the day speed at night, to shorten nights.",
  }),
  cfg("serverTimePersistent", "Keep the in-game time across restarts", "Time", "bool", false),

  cfg("loginQueueConcurrentPlayers", "Players let in at once", "Players & login", "int", 5, {
    min: 1, max: 30, step: 1, advanced: true, help: "How many queued players load in at the same time.",
  }),
  cfg("loginQueueMaxPlayers", "Login queue size", "Players & login", "int", 500, {
    min: 1, max: 1000, step: 1, advanced: true, help: "How many players can wait in the login queue.",
  }),
  cfg("pingWarning", "Ping warning", "Players & login", "int", 200, {
    min: 50, max: 1000, step: 10, unit: "ms", advanced: true, help: "Ping that shows a player the yellow warning.",
  }),
  cfg("pingCritical", "Ping critical warning", "Players & login", "int", 250, {
    min: 50, max: 1000, step: 10, unit: "ms", advanced: true, help: "Ping that shows a player the red warning.",
  }),
  cfg("maxPing", "Kick above ping", "Players & login", "int", 300, {
    min: 50, max: 2000, step: 10, unit: "ms", advanced: true, help: "Players with a higher ping are kicked.",
  }),
  cfg("speedhackDetection", "Speed-hack detection", "Players & login", "int", 1, {
    min: 1, max: 10, step: 1, advanced: true, minLabel: "strict", maxLabel: "lenient",
  }),

  cfg("lootHistory", "Persistence history files", "Persistence", "int", 1, {
    min: 1, max: 10, step: 1, advanced: true, help: "How many rotating save files to keep per world.",
  }),
  cfg("storeHouseStateDisabled", "Don't save doors", "Persistence", "bool", false, {
    advanced: true, help: "Stops saving which house doors are open or locked. Only for persistence problems.",
  }),

  cfg("timeStampFormat", "Log timestamps", "Logging", "enum", "Short", { options: ["Short", "Full"], advanced: true }),
  cfg("logAverageFps", "Log server FPS every", "Logging", "int", 1, { ...secs(0, 3600), advanced: true, help: "0 turns it off." }),
  cfg("logMemory", "Log memory use every", "Logging", "int", 1, { ...secs(0, 3600), advanced: true, help: "0 turns it off." }),
  cfg("logPlayers", "Log player count every", "Logging", "int", 1, { ...secs(0, 3600), advanced: true, help: "0 turns it off." }),
  cfg("adminLogPlayerHitsOnly", "Admin log: player hits only", "Logging", "bool", false, {
    advanced: true, help: "Leaves hits on animals and infected out of the admin log.",
  }),
  cfg("adminLogPlacement", "Admin log: placed traps and tents", "Logging", "bool", true, { advanced: true }),
  cfg("adminLogBuildActions", "Admin log: building", "Logging", "bool", true, { advanced: true, help: "Build, dismantle and destroy actions." }),
  cfg("adminLogPlayerList", "Admin log: player positions", "Logging", "bool", true, { advanced: true, help: "Every 5 minutes." }),
  cfg("serverFpsWarning", "Low server FPS warning", "Logging", "int", 15, { min: 11, max: 60, step: 1, advanced: true }),

  cfg("simulatedPlayersBatch", "Players simulated per frame", "Network & performance", "int", 20, { min: 1, max: 127, step: 1, advanced: true }),
  cfg("multithreadedReplication", "Multithreaded replication", "Network & performance", "bool", true, { advanced: true }),
  cfg("networkRangeClose", "Close object range", "Network & performance", "int", 20, {
    min: 5, max: 200, step: 5, unit: "m", advanced: true, help: "Distance at which objects with items in them (backpacks) are sent to players.",
  }),
  cfg("networkRangeNear", "Near item range", "Network & performance", "int", 150, { min: 50, max: 1000, step: 10, unit: "m", advanced: true }),
  cfg("networkRangeFar", "Far object range", "Network & performance", "int", 1000, { min: 200, max: 5000, step: 50, unit: "m", advanced: true }),
  cfg("networkRangeDistantEffect", "Sound effect range", "Network & performance", "int", 4000, { min: 500, max: 10000, step: 100, unit: "m", advanced: true }),

  // ── cfggameplay.json (map's mission folder) ─────────────────────────────────
  gp("WorldsData.lightingConfig", "Night lighting", "Gameplay", "enum", "", {
    choices: [
      MAP_DEFAULT,
      { value: "0", label: "Brighter nights" },
      { value: "1", label: "Darker nights" },
      { value: "2", label: "Sakhal lighting" },
      { value: "3", label: "Nasdara lighting" },
    ],
    help: "Each map ships its own lighting; Sakhal and Nasdara have their own.",
  }),
  gp("PlayerData.disablePersonalLight", "Personal light at night", "Gameplay", "enum", "", {
    choices: [MAP_DEFAULT, { value: "false", label: "On" }, { value: "true", label: "Off (darker)" }],
    help: "The faint light around each player at night.",
  }),
  gp("GeneralData.disableRespawnDialog", "Skip the respawn screen", "Gameplay", "bool", false, {
    help: "New characters spawn with a random look instead of the character screen.",
  }),
  gp("GeneralData.disableRespawnInUnconsciousness", "No respawn while unconscious", "Gameplay", "bool", false),

  gp("PlayerData.StaminaData.staminaMax", "Maximum stamina", "Stamina & health", "float", 100, { min: 10, max: 1000, step: 5 }),
  gp("PlayerData.StaminaData.sprintStaminaModifierErc", "Sprint stamina use", "Stamina & health", "float", 1, {
    min: 0, max: 5, step: 0.05, unit: "x", help: "0 lets players sprint forever.",
  }),
  gp("PlayerData.StaminaData.sprintStaminaModifierCro", "Crouched sprint stamina use", "Stamina & health", "float", 1, { min: 0, max: 5, step: 0.05, unit: "x" }),
  gp("PlayerData.StaminaData.staminaWeightLimitThreshold", "Weight before stamina drops", "Stamina & health", "float", 6000, {
    min: 0, max: 100000, step: 500, unit: "g", help: "Carried weight players can hold before it starts eating into their stamina.",
  }),
  gp("PlayerData.StaminaData.staminaKgToStaminaPercentPenalty", "Stamina lost per extra kg", "Stamina & health", "float", 1.75, { min: 0, max: 10, step: 0.05, unit: "%" }),
  gp("PlayerData.StaminaData.staminaMinCap", "Lowest stamina cap", "Stamina & health", "float", 5, {
    min: 0, max: 100, step: 1, help: "However heavy the load, maximum stamina never drops below this.",
  }),
  gp("PlayerData.StaminaData.meleeStaminaModifier", "Melee stamina use", "Stamina & health", "float", 1, { min: 0, max: 5, step: 0.05, unit: "x" }),
  gp("PlayerData.StaminaData.sprintSwimmingStaminaModifier", "Fast swim stamina use", "Stamina & health", "float", 1, { min: 0, max: 5, step: 0.05, unit: "x", advanced: true }),
  gp("PlayerData.StaminaData.sprintLadderStaminaModifier", "Fast climb stamina use", "Stamina & health", "float", 1, { min: 0, max: 5, step: 0.05, unit: "x", advanced: true }),
  gp("PlayerData.StaminaData.obstacleTraversalStaminaModifier", "Vaulting stamina use", "Stamina & health", "float", 1, { min: 0, max: 5, step: 0.05, unit: "x", advanced: true }),
  gp("PlayerData.StaminaData.holdBreathStaminaModifier", "Hold-breath stamina use", "Stamina & health", "float", 1, { min: 0, max: 5, step: 0.05, unit: "x", advanced: true }),
  gp("PlayerData.ShockHandlingData.shockRefillSpeedConscious", "Shock recovery (awake)", "Stamina & health", "float", 5, { min: 0, max: 50, step: 0.5, advanced: true }),
  gp("PlayerData.ShockHandlingData.shockRefillSpeedUnconscious", "Shock recovery (unconscious)", "Stamina & health", "float", 1, { min: 0, max: 50, step: 0.5, advanced: true }),
  gp("PlayerData.DrowningData.healthDepletionSpeed", "Drowning damage speed", "Stamina & health", "float", 10, { min: 0, max: 100, step: 1, advanced: true }),

  gp("GeneralData.disableBaseDamage", "Indestructible fences and watchtowers", "Base building", "bool", false),
  gp("GeneralData.disableContainerDamage", "Indestructible tents and storage", "Base building", "bool", false, {
    help: "Tents, barrels, wooden crates and sea chests can't be damaged.",
  }),
  gp("BaseBuildingData.HologramData.disableIsCollidingBBoxCheck", "Place through objects", "Base building", "bool", false, {
    help: "Lets players place items even when they overlap other objects.",
  }),
  gp("BaseBuildingData.HologramData.disableIsCollidingPlayerCheck", "Place over players", "Base building", "bool", false),
  gp("BaseBuildingData.HologramData.disableIsClippingRoofCheck", "Place through roofs", "Base building", "bool", false),
  gp("BaseBuildingData.HologramData.disableIsBaseViableCheck", "Place on any surface", "Base building", "bool", false, {
    help: "Lets players place on surfaces that aren't normally allowed, such as uneven objects.",
  }),
  gp("BaseBuildingData.HologramData.disableIsCollidingGPlotCheck", "Ignore garden plot rules", "Base building", "bool", false, { advanced: true }),
  gp("BaseBuildingData.HologramData.disableIsCollidingAngleCheck", "Ignore the slope limit", "Base building", "bool", false),
  gp("BaseBuildingData.HologramData.disableIsPlacementPermittedCheck", "Place in restricted spots", "Base building", "bool", false, { advanced: true }),
  gp("BaseBuildingData.HologramData.disableHeightPlacementCheck", "Ignore the height limit", "Base building", "bool", false),
  gp("BaseBuildingData.HologramData.disableIsUnderwaterCheck", "Place underwater", "Base building", "bool", false, { advanced: true }),
  gp("BaseBuildingData.HologramData.disableIsInTerrainCheck", "Place into terrain", "Base building", "bool", false, { advanced: true }),
  gp("BaseBuildingData.ConstructionData.disablePerformRoofCheck", "Build roofs anywhere", "Base building", "bool", false, { advanced: true }),
  gp("BaseBuildingData.ConstructionData.disableIsCollidingCheck", "Build through objects", "Base building", "bool", false),
  gp("BaseBuildingData.ConstructionData.disableDistanceCheck", "Build from any distance", "Base building", "bool", false, { advanced: true }),

  gp("MapData.displayPlayerPosition", "Show players on the map", "Map & HUD", "bool", false, {
    help: "Marks each player's own position on their map.",
  }),
  gp("MapData.displayNavInfo", "Show compass and GPS readouts", "Map & HUD", "bool", true),
  gp("MapData.ignoreMapOwnership", "Map without carrying one", "Map & HUD", "bool", false, {
    help: "Players can open the map without a map item.",
  }),
  gp("MapData.ignoreNavItemsOwnership", "Navigation without the items", "Map & HUD", "bool", false, {
    help: "Players get compass and GPS info without carrying them.",
  }),
  gp("UIData.use3DMap", "3D map", "Map & HUD", "bool", false, { help: "Opens the map as an item in hand instead of full screen." }),

  gp("VehicleData.carDecayMultiplier", "Car decay", "Vehicles", "float", 0, { min: 0, max: 10, step: 0.1, unit: "x", help: "0 means cars don't decay." }),
  gp("VehicleData.motorbikeDecayMultiplier", "Motorbike decay", "Vehicles", "float", 2, { min: 0, max: 10, step: 0.1, unit: "x" }),
  gp("VehicleData.boatDecayMultiplier", "Boat decay", "Vehicles", "float", 1, { min: 0, max: 10, step: 0.1, unit: "x" }),
  gp("VehicleData.canDetachAttachedCarWheels", "Wheels can be taken off cars", "Vehicles", "bool", true),
  gp("VehicleData.canDamageAttachedCarWheels", "Wheels on cars can be damaged", "Vehicles", "bool", true),

  // ── db/globals.xml (map's mission folder) ───────────────────────────────────
  ce("ZombieMaxCount", "Infected", "World", "int", 1000, {
    min: 0, max: 5000, step: 50, help: "Most infected alive on the map at once. Nasdara ships 1200, kept unless you change this.",
  }),
  ce("AnimalMaxCount", "Animals", "World", "int", 200, { min: 0, max: 2000, step: 10, help: "Most animals alive on the map at once." }),
  ce("FoodDecay", "Food rots", "World", "bool", true),
  ce("LootDamageMin", "Loot condition: worst", "World", "float", 0, { min: 0, max: 1, step: 0.01, help: "0 is pristine, 1 is ruined." }),
  ce("LootDamageMax", "Loot condition: best", "World", "float", 0.82, {
    min: 0, max: 1, step: 0.01, help: "Spawned loot is damaged by a random amount between the two. 0 is pristine, 1 is ruined.",
  }),
  ce("RestartSpawn", "Respawn all loot on restart", "World", "bool", false, { advanced: true }),
  ce("InitialSpawn", "Loot spawned at startup", "World", "int", 100, { min: 0, max: 100, step: 5, unit: "%", advanced: true }),
  ce("IdleModeCountdown", "Pause the world after", "World", "int", 60, {
    ...secs(0, 3600), advanced: true, help: "Seconds after the last player leaves before the economy pauses.",
  }),

  ce("TimeLogout", "Logout timer", "Players & login", "int", 15, { ...secs(0, 300), help: "How long a character stays in the world after a player logs out." }),
  ce("TimeLogin", "Login timer", "Players & login", "int", 15, { ...secs(0, 300), advanced: true }),
  ce("TimePenalty", "Early logout penalty", "Players & login", "int", 20, { ...secs(0, 600), advanced: true, help: "Added to the next login when a player quits before the logout timer ends." }),
  ce("TimeHopping", "Server hop penalty", "Players & login", "int", 60, { ...secs(0, 3600), advanced: true, help: "Extra login wait for players who just left another server." }),

  ce("FlagRefreshFrequency", "Flag refresh interval", "Base building", "int", 432000, {
    ...secs(3600, 8640000), help: "How often a raised flag refreshes nearby base parts so they don't decay. 432000 is 5 days.",
  }),
  ce("FlagRefreshMaxDuration", "Flag refresh limit", "Base building", "int", 3456000, {
    ...secs(3600, 31536000), advanced: true, help: "How long a flag can keep a base alive in total. 3456000 is 40 days.",
  }),

  ce("CleanupLifetimeDeadPlayer", "Player bodies last", "Cleanup", "int", 3600, secs(0, 86400)),
  ce("CleanupLifetimeDeadAnimal", "Animal carcasses last", "Cleanup", "int", 1200, secs(0, 86400)),
  ce("CleanupLifetimeDeadInfected", "Infected bodies last", "Cleanup", "int", 330, secs(0, 86400)),
  ce("CleanupLifetimeRuined", "Ruined items last", "Cleanup", "int", 330, secs(0, 86400)),
  ce("CleanupLifetimeDefault", "Dropped items last (default)", "Cleanup", "int", 45, { ...secs(0, 86400), advanced: true }),
  ce("CleanupAvoidance", "Don't clean up near players", "Cleanup", "int", 100, {
    min: 0, max: 1000, step: 10, unit: "m", advanced: true, help: "Nothing within this distance of a player is cleaned up.",
  }),
];

export const DAYZ_CATALOG: SettingsCatalog = { game: Game.DAYZ, version: "2", settings };
