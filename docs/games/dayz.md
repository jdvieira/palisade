# DayZ

**Image:** none. Palisade downloads the native Linux DayZ server itself and runs it in `steamcmd/steamcmd` · **Ports (defaults):** 2302/udp (game), 27016/udp (Steam query, the server browser)

**Join:** In the DayZ Launcher, find the server by name under **Servers → Community**, or use **Direct connect** with `<host>:2302`. Friends outside your LAN use your public IP; forward both UDP ports.

**Admin:** Set the admin password, then type `#login <password>` in the in-game chat. There is no remote console yet: DayZ's console is BattlEye RCON, which Palisade does not speak.

## A Steam account that owns DayZ
Steam only gives the DayZ server to an account that owns DayZ; an anonymous download is refused with "No subscription". Before creating a DayZ server, someone who owns DayZ adds their Steam account on the **Steam** page and shares it with the people who set up servers. The server's **General** card shows which account it downloads with.

Palisade signs that account in to Steam only to download: on the server's first start, and again when **Update game** is pressed. A plain restart never signs in, so the account's owner is not signed out of Steam while playing. If Steam ends the account's sign-in, the start fails with a message, and the account's owner signs in again on the Steam page.

## First boot
The first start downloads about 3 GB before the server launches, so it stays in Starting for a few minutes. Palisade writes `serverDZ.cfg` from the server's settings before every start: name, passwords, player cap, map and the Settings tab. Edit those in Palisade rather than in the file, which is rewritten each start.

## Maps
Chernarus, Livonia, Sakhal and Nasdara are the official mission templates. The Linux server download leaves them out, so Palisade installs them from Bohemia's [DayZ-Central-Economy](https://github.com/BohemiaInteractive/DayZ-Central-Economy) repo on first start (existing map folders are never overwritten). Each keeps its own world under `mpmissions/<template>/storage_1`, so switching maps and back resumes the old world. Sakhal and Livonia need players who own those DLCs, and Nasdara may too.

## Gotchas
- **Backups hold the `mpmissions` folder:** each map's persistent world plus its loot economy (`types.xml` and the other XML files).
- **Update game re-downloads with validation,** which puts back any shipped mission file you edited, such as `types.xml`. Keep a copy of edited economy files.
- **Mods are not managed yet.** Workshop mods also need an owning account, and each needs its key copied into `keys/`.
