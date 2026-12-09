# DayZ

**Image:** none. Palisade downloads the native Linux DayZ server itself and runs it in `steamcmd/steamcmd` · **Ports (defaults):** 2302/udp (game), 2304/udp (BattlEye), 27016/udp (Steam query, the server browser)

**Join:** In the DayZ Launcher, find the server by name under **Servers → Community**, or use **Direct connect** with `<host>:2302`. Friends outside your LAN use your public IP; forward all three UDP ports (Palisade does it for you when router port forwarding is set up).

**Admin:** Set the admin password, then type `#login <password>` in the in-game chat. There is no remote console yet: DayZ's console is BattlEye RCON, which Palisade does not speak.

## A Steam account that owns DayZ
Steam only gives the DayZ server to an account that owns DayZ; an anonymous download is refused with "No subscription". Before creating a DayZ server, someone who owns DayZ adds their Steam account on the **Steam** page and shares it with the people who set up servers. The server's **General** card shows which account it downloads with.

Palisade signs that account in to Steam only to download: on the server's first start, and again when **Update game** is pressed. A plain restart never signs in, so the account's owner is not signed out of Steam while playing. If Steam ends the account's sign-in, the start fails with a message, and the account's owner signs in again on the Steam page.

## First boot
The first start downloads about 5.5 GB before the server launches, so it stays in Starting for a few minutes. Loading the world then takes about a minute.

## Maps
Chernarus, Livonia, Sakhal and Nasdara are the official mission templates. The Linux server download leaves them out, so Palisade installs them from Bohemia's [DayZ-Central-Economy](https://github.com/BohemiaInteractive/DayZ-Central-Economy) repo on first start (existing map folders are never overwritten). Each keeps its own world under `mpmissions/<template>/storage_1`, so switching maps and back resumes the old world. Sakhal and Livonia need players who own those DLCs, and Nasdara may too.

## Settings
The Settings tab covers three files, and Palisade writes them before every start:

- **`serverDZ.cfg`** (server, time, login, logging and network options) is rewritten in full each start, so edit those in Palisade rather than in the file.
- **Gameplay** settings (stamina, base building, map and HUD, vehicles, lighting) go into the map's `cfggameplay.json`.
- **World** settings (infected and animal counts, loot condition, cleanup timers, flag refresh, logout timer) go into the map's `db/globals.xml`.

The maps ship different values for some of these: Sakhal and Nasdara have their own night lighting, and Nasdara spawns 1200 infected instead of 1000. A gameplay or world setting at its default leaves the map's own value alone; Palisade only writes the ones you change, and putting one back to its default restores what the map shipped. Settings apply to whichever map the server runs, so switching maps carries them over.

Palisade always turns on `enableCfgGameplayFile`, so each map's `cfggameplay.json` is used. That's how Sakhal gets its lighting and restricted areas.

## Gotchas
- **Backups hold the `mpmissions` folder:** each map's persistent world plus its loot economy (`types.xml` and the other XML files).
- **Loot tables (`types.xml`) are edited in the Files tab,** not in Settings. Palisade never overwrites a map folder that exists, so your edits stay.
- **The server log is noisy.** Warnings like `Unknown object class`, `No components in`, missing sounds or localization strings are normal for every DayZ server: the server runs without graphics and sound. Turn on **Hide engine noise** in the Logs or Console tab to hide them (a full boot drops from thousands of lines to a few hundred). Real trouble shows as script errors in `profiles/script_*.log` or a `termination in:` countdown in the `.RPT` log.
- **Mods are not managed yet.** Workshop mods also need an owning account, and each needs its key copied into `keys/`.
