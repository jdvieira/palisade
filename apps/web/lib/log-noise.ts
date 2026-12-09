// Known-benign engine log spam. This denylist powers the "Hide engine noise"
// toggle in the Logs and Console views. Every pattern here is emitted by the
// game's own shipped data or headless server on a normal run and is not
// actionable by a server admin. RCON command/response lines and real failures
// (crashes, fatal errors, script errors, our own markers) never match these.
const NOISE_PATTERNS: RegExp[] = [
  /LogDataTable: Warning: UDataTable::FindRow/,
  /USpawnTableLibrary::SpawnNPCFromWeightedTable/,
  /ABuildingBase::AddModule_Internal - Removing placed module/,
  /ABaseSpawner::TickSpawnBase - Failed to spawn module/,
  /is in an unsafe movement move .* while in AILOD/,
  /ThrallActorClass was not loaded when trying to SpawnThrall/,
  /Very long time between ticks/,
  /LogBinkMoviePlayer: Error: UBinkMediaPlayer::Open: Failed/,
  /ItemInventory: Error: Data: Mismatch/,
  /LogNavigation: Warning: NavData RegistrationFailed/,
  /LogGameTweakSystem: Warning:/,
  /IP2(Location|Proxy) library error/,
  /LogModuleManager: Module .* failed to load/,
  /LogStreaming: Warning: LoadPackage: SkipPackage/,
  /CDO Constructor .*: Failed to find/,
  /LogUObjectGlobals: (Warning|Error): Failed to find object/,
  /LogAnalytics: Display: CommonTelem/,
  /Forced to sync load MapData table/,
  /LogInterfaceIndex: Warning: Failed to resolve interface/,
  /Failed renaming the CrashReportClient/,
  /ILocalize::AddFile\(\) failed to load/,
  /xdg-user-dir: not found/,
  /sudo: unable to resolve host/,
  /steambootstrapper_english/,
  /LogConfig: Set CVar/,

  // DayZ: Bohemia's own models/configs warn about themselves on every boot
  // (thousands of lines), plus per-file startup chatter. Script errors, the
  // "Average server FPS / Used memory / Players" stats and CE summaries stay.
  /Convex "component\d+" selection faces are less then/,
  /PerfWarning: Way too much components/,
  /\bWarning: No components in /,
  /ENTITY\s+\(W\): Door .* is missing (view )?geometry components/,
  /ENTITY\s+\(W\): No animSource for doors/,
  /ENTITY\s+\(W\): Unknown object class/,
  /ENTITY\s+\(W\): .*config class missing/,
  /ENTITY\s+\(E\): Type .* must be inherited from class/,
  /Warning Message: (No entry '|Size: .* not an array|Trying to access error value|Animation source .* not found|Cannot open object )/,
  /!!! \[Inputs\] (Attempt to insert input twice|Cannot (load|save) )/,
  /\[Inputs\] (Loading inputs|Exporting inputs)/,
  /!!! \[CE\]\[offlineDB\] :: Type .* will be ignored/,
  /\[CE\]\[Storage\] (ver:\d+ stamp:\d+, valid:|Restoring file )/,
  /^\S*\s+\d+ items loaded\. \(\d+ failed\)/,
  /\d+ failed - check prototype defaults 'clusterMatrix'/,
  /^\S*\s+(Primary|Secondary) Spawner: ".*", active:/,
  /^\S*\s+\w+ :: \d+ % min: \d+, max: \d+/,
  /^\S*\s+pcs: \d+\s*$/,
  /ENGINE\s+: (Version: |PBO Load |Loaded\b)/,
  /ENTITY\s+: Load entity type/,
  /WORLD\s+: Create entity type/,
  /RESOURCES\s+: GetResourceObject/,
  /ANIMATION \(E\): (Can't load \w+\/Anims\/cfg\/skeletons\.anim\.xml|Failed to open file, line 0, column 0)/,
  /PHYSICS\s+: Initializing ragdoll NONE/,
  /PHYSICS\s+\(W\): Second driver found/,
  /Placement slopelandcontact failed on model/,
  /Warn: Shape .* contains water texture/,
  /Fresnel n must be >/,
  /GUI\s+\(W\): String .* not found \(not in localization table/,
  /Localization not present: STR_/,
  /String .* listed twice in /,
  /Accessing static object outside landscape/,
  /unknown animation source/,
  /DamageSystem Warning: Selection .* doesn't exists in fire geometry/,
  /Unrecognized texture type /,
  /MATERIAL\s+\(E\): Object /,
  /Updating base class .*, by /,
  /LODShape::Preload: shape .* not found/,
  /SW keep height animation used/,
  /Invalid parent bone/,
];

/** True if a log line is known-benign engine noise (safe to hide). */
export function isEngineNoise(line: string): boolean {
  return NOISE_PATTERNS.some((re) => re.test(line));
}

/** The lines to show with the filter on: engine noise dropped, and a line
 *  that only repeats the one before it collapsed (DayZ prints many lines twice). */
export function withoutNoise(lines: string[]): string[] {
  const out: string[] = [];
  let prev: string | undefined;
  for (const line of lines) {
    if (line !== prev && !isEngineNoise(line)) out.push(line);
    prev = line;
  }
  return out;
}

/** Count how many of these lines are engine noise. */
export function countNoise(lines: string[]): number {
  let n = 0;
  for (const line of lines) if (isEngineNoise(line)) n++;
  return n;
}
