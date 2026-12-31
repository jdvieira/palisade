"use client";
import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import {
  Plus, Play, Square, Download, Settings2, Boxes, Loader2, RotateCw,
  Cpu, MemoryStick, HardDrive, Users, Import,
} from "lucide-react";
import { SetupWarnings } from "@/components/setup-warnings";
import {
  Game,
  ServerState,
  MAPS_BY_GAME,
  GAME_LABELS,
  MAX_PLAYERS_BY_GAME,
  DEFAULT_MAX_PLAYERS_BY_GAME,
  ADMIN_PASSWORD_META,
  JOIN_PASSWORD_META,
  needsSteamAccount,
  type SteamAccountDto,
  mapLabel,
  type ServerSummary,
  type ServerStatsById,
  type HostStats,
  SERVER_GROUP_BYS,
  SERVER_SORT_KEYS,
  filterServers,
  groupServers,
  sortServers,
  type ServerGroupBy,
  type ServerSort,
  type ServerSortKey,
} from "@ark/shared";
import { ServersTable } from "@/components/servers-table";
import { apiGet, apiPost } from "@/lib/api";
import { AdoptContainerPanel } from "@/components/adopt-container";
import { useRealtime } from "@/lib/socket";
import { StateBadge } from "@/components/state-badge";
import { UpdateBadge } from "@/components/update-badge";
import { ModUpdateBadge } from "@/components/mod-update-badge";
import { ConnectCommand } from "@/components/connect-command";
import { UnofficialListHelp } from "@/components/unofficial-list-help";
import { PasswordFieldHelp, passwordTooShort } from "@/components/password-field-help";
import { useStartGuard } from "@/components/start-guard";
import { useArtwork } from "@/lib/use-artwork";
import { useMe } from "@/lib/use-me";
import { toast } from "@/components/dialogs";
import { keepCase } from "@/lib/keep-case";

interface ClusterLite {
  id: string;
  name: string;
}

/** How the list is shown, remembered per browser. */
interface ListPrefs {
  view: "table" | "cards";
  groupBy: ServerGroupBy;
  sort: ServerSort;
  /** Keys of collapsed groups (see ServerGroup.key). */
  collapsed: string[];
}
const PREFS_KEY = "palisade.servers.list";
const DEFAULT_PREFS: ListPrefs = { view: "table", groupBy: "game", sort: { key: "name", dir: "asc" }, collapsed: [] };
const GROUP_LABELS: Record<ServerGroupBy, string> = { game: "Game", cluster: "Cluster", status: "Status", none: "None" };
const SORT_LABELS: Record<ServerSortKey, string> = {
  status: "Status",
  name: "Name",
  game: "Game",
  map: "Map",
  cluster: "Cluster",
  port: "Port",
  players: "Players",
  cpu: "CPU",
  ram: "RAM",
};
/** Picked from the phone's sort menu, these start with the biggest number. */
const BUSIEST_FIRST: readonly ServerSortKey[] = ["players", "cpu", "ram"];

/** Saved prefs, with anything unknown (an older or hand-edited value) reset to the default. */
function readPrefs(): ListPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<ListPrefs>;
    const sort = raw.sort;
    return {
      view: raw.view === "cards" ? "cards" : "table",
      groupBy: SERVER_GROUP_BYS.includes(raw.groupBy as ServerGroupBy) ? (raw.groupBy as ServerGroupBy) : "game",
      sort:
        sort && SERVER_SORT_KEYS.includes(sort.key) && (sort.dir === "asc" || sort.dir === "desc")
          ? { key: sort.key, dir: sort.dir }
          : DEFAULT_PREFS.sort,
      collapsed: Array.isArray(raw.collapsed) ? raw.collapsed.filter((k): k is string => typeof k === "string") : [],
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function DashboardPage() {
  const [servers, setServers] = useState<ServerSummary[]>([]);
  const [clusters, setClusters] = useState<ClusterLite[]>([]);
  const [creating, setCreating] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [pending, setPending] = useState<Record<string, "install" | "start" | "stop" | "restart">>({});
  const [stats, setStats] = useState<Record<string, ServerStatsById>>({});
  const [host, setHost] = useState<HostStats | null>(null);
  const [prefs, setPrefsState] = useState<ListPrefs>(DEFAULT_PREFS);
  const [query, setQuery] = useState("");
  useEffect(() => setPrefsState(readPrefs()), []);
  const setPrefs = (change: Partial<ListPrefs>) =>
    setPrefsState((p) => {
      const next = { ...p, ...change };
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* private mode: still works for this visit */
      }
      return next;
    });

  const refresh = useCallback(() => {
    apiGet<ServerSummary[]>("/servers").then(setServers).catch(() => undefined);
    apiGet<ClusterLite[]>("/clusters").then(setClusters).catch(() => undefined);
  }, []);

  const { start: guardedStart, dialog: startDialog } = useStartGuard(refresh);
  const artwork = useArtwork();
  // Restricted users only see their granted servers and can't create or adopt
  // new ones (the API returns 403), so don't offer the entry points.
  const me = useMe();
  const canCreate = !me?.restricted;
  const clusterName = (id?: string | null) => clusters.find((c) => c.id === id)?.name;

  useEffect(() => refresh(), [refresh]);
  useRealtime((msg) => {
    if (msg.topic === "server.state" || msg.topic === "event") refresh();
  });

  // Host disk-space check (backups + 17 GB installs eventually fill the pool) —
  // a slow signal, refreshed every 60 s.
  useEffect(() => {
    const tick = () => apiGet<HostStats>("/servers/host").then(setHost).catch(() => undefined);
    void tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  const diskLow =
    host && host.diskTotalMb > 0 && (host.diskFreeMb / host.diskTotalMb < 0.1 || host.diskFreeMb < 20_480);

  // Live per-card resource numbers; poll while the tab is visible.
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const rows = await apiGet<ServerStatsById[]>("/servers/stats");
        if (!cancelled) setStats(Object.fromEntries(rows.map((r) => [r.id, r])));
      } catch {
        /* silent */
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 5000);
    const onVisible = () => {
      if (!document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const act = async (id: string, action: "install" | "start" | "stop" | "restart") => {
    setPending((p) => ({ ...p, [id]: action }));
    try {
      if (action === "start") {
        // RAM-guarded: surfaces a "stop one to free RAM" dialog if it won't fit.
        const name = servers.find((s) => s.id === id)?.name ?? "this server";
        await guardedStart(id, name);
      } else {
        await apiPost(`/servers/${id}/${action}`);
        await apiGet<ServerSummary[]>("/servers").then(setServers); // await so state lands before re-enabling
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setPending((p) => {
        const n = { ...p };
        delete n[id];
        return n;
      });
    }
  };

  const nameOfCluster = (id: string) => clusterName(id);
  const groups = groupServers(
    sortServers(filterServers(servers, query, nameOfCluster), prefs.sort, nameOfCluster, (id) => {
      const st = stats[id];
      return st?.live ? { players: st.playersOnline, cpu: st.cpuPercent, ram: st.memUsedMb } : null;
    }),
    prefs.groupBy,
    nameOfCluster,
  );
  const onSort = (key: ServerSortKey) =>
    setPrefs({ sort: { key, dir: prefs.sort.key === key && prefs.sort.dir === "asc" ? "desc" : "asc" } });
  const onToggle = (key: string) =>
    setPrefs({
      collapsed: prefs.collapsed.includes(key) ? prefs.collapsed.filter((k) => k !== key) : [...prefs.collapsed, key],
    });
  // Start/stop-all return once the work is queued, so refresh a few times while members change state.
  const onCluster = async (clusterId: string, action: "start" | "stop") => {
    try {
      await apiPost(`/clusters/${clusterId}/${action}`);
    } catch (e) {
      toast.error(e);
      return;
    }
    refresh();
    for (const ms of [3000, 10000, 30000]) window.setTimeout(refresh, ms);
  };

  return (
    <div className="space-y-6">
      {startDialog}
      {diskLow && host && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">
          <HardDrive className="h-4 w-4 shrink-0" />
          <span>
            Low disk space: <span className="font-semibold">{(host.diskFreeMb / 1024).toFixed(1)} GB</span>{" "}
            free of {(host.diskTotalMb / 1024).toFixed(0)} GB. Prune old backups or unused game installs
            before installing more servers.
          </span>
        </div>
      )}
      {/* Host-setup problems Palisade can see but can't fix itself (GH #21/#29/#31). */}
      <SetupWarnings />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Servers</h1>
        {canCreate && (
          <div className="flex w-full gap-2 sm:w-auto">
            <button className="btn-secondary min-h-11 flex-1 justify-center whitespace-nowrap sm:min-h-0 sm:flex-none" onClick={() => { setAdopting((v) => !v); setCreating(false); }}>
              <Import className="h-4 w-4" /> Adopt existing
            </button>
            <button className="btn-primary min-h-11 flex-1 justify-center whitespace-nowrap sm:min-h-0 sm:flex-none" onClick={() => { setCreating((v) => !v); setAdopting(false); }}>
              <Plus className="h-4 w-4" /> New server
            </button>
          </div>
        )}
      </div>

      {creating && <CreateServerForm onDone={() => { setCreating(false); refresh(); }} />}
      {adopting && <AdoptContainerPanel onDone={() => { setAdopting(false); refresh(); }} />}

      {servers.length === 0 && !creating && (
        <div className="card text-sm text-slate-400">
          {canCreate ? (
            <>
              No servers yet. Click <span className="text-slate-200">New server</span> to create one.
            </>
          ) : (
            "No servers to show. Ask an admin to grant you access."
          )}
        </div>
      )}

      {servers.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="View" className="flex gap-0.5 rounded-lg border border-ark-border bg-ark-panel p-0.5">
            {(["table", "cards"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={prefs.view === v}
                className={`h-10 rounded-md px-4 text-sm sm:h-8 sm:px-3 ${prefs.view === v ? "bg-ark-border text-slate-100" : "text-slate-400 hover:text-slate-200"}`}
                onClick={() => setPrefs({ view: v })}
              >
                {v === "table" ? "Table" : "Cards"}
              </button>
            ))}
          </div>
          {prefs.view === "table" && (
            <>
              <div role="group" aria-label="Group by" className="hidden items-center gap-0.5 rounded-lg border border-ark-border bg-ark-panel p-0.5 sm:flex">
                <span className="px-2 text-xs text-slate-500">Group by</span>
                {SERVER_GROUP_BYS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={prefs.groupBy === g}
                    className={`h-8 rounded-md px-3 text-sm ${prefs.groupBy === g ? "bg-ark-border text-slate-100" : "text-slate-400 hover:text-slate-200"}`}
                    onClick={() => setPrefs({ groupBy: g })}
                  >
                    {GROUP_LABELS[g]}
                  </button>
                ))}
              </div>
              <input
                type="search"
                aria-label="Filter servers"
                placeholder="Filter by name, game, map, cluster or port"
                className="input h-11 min-w-[200px] flex-1 basis-full py-0 sm:h-9 sm:basis-auto"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {/* Phones have no column headings to tap, so grouping and sorting are two pickers. */}
              <div className="flex w-full gap-2 sm:hidden">
                <label className="flex-1">
                  <span className="sr-only">Group by</span>
                  <select
                    className="input h-11 py-0"
                    value={prefs.groupBy}
                    onChange={(e) => setPrefs({ groupBy: e.target.value as ServerGroupBy })}
                  >
                    {SERVER_GROUP_BYS.map((g) => (
                      <option key={g} value={g}>
                        Group: {GROUP_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex-1">
                  <span className="sr-only">Sort by</span>
                  <select
                    className="input h-11 py-0"
                    value={prefs.sort.key}
                    onChange={(e) => {
                      const key = e.target.value as ServerSortKey;
                      setPrefs({ sort: { key, dir: BUSIEST_FIRST.includes(key) ? "desc" : "asc" } });
                    }}
                  >
                    {SERVER_SORT_KEYS.map((k) => (
                      <option key={k} value={k}>
                        Sort: {SORT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}
        </div>
      )}

      {prefs.view === "table" && servers.length > 0 && groups.length === 0 && (
        <div className="card text-sm text-slate-400">No servers match “{query.trim()}”.</div>
      )}

      {prefs.view === "table" && (
        <ServersTable
          groups={groups}
          groupBy={prefs.groupBy}
          artwork={artwork}
          stats={stats}
          pending={pending}
          clusterName={clusterName}
          sort={prefs.sort}
          onSort={onSort}
          collapsed={new Set(prefs.collapsed)}
          onToggle={onToggle}
          onAct={(id, action) => void act(id, action)}
          onCluster={(id, action) => void onCluster(id, action)}
        />
      )}

      {prefs.view === "cards" && (
      <div className="grid gap-4 md:grid-cols-2">
        {servers.map((s) => (
          <div key={s.id} className="card min-w-0 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {(s.artwork?.grid ?? artwork[s.game]?.grid) && (
                  <Link href={`/servers/${s.id}`} className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={s.artwork?.grid ?? artwork[s.game]!.grid!}
                      alt=""
                      className="h-20 w-[3.33rem] rounded-md object-cover shadow-md ring-1 ring-black/40"
                      loading="lazy"
                    />
                  </Link>
                )}
                <div className="min-w-0">
                  <Link href={`/servers/${s.id}`} className="break-words text-lg font-medium hover:underline">
                    {s.name}
                  </Link>
                  <div className="text-sm text-slate-400">
                    {GAME_LABELS[s.game]} · {mapLabel(s.map)}
                    {s.ports.game > 0 && ` · :${s.ports.game}`}
                  </div>
                  <MiniStats s={stats[s.id]} />
                {s.clusterId && (
                  <Link
                    href="/clusters"
                    title="Part of a cluster — click to manage"
                    className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-ark-accent2/15 px-2 py-0.5 text-xs font-medium text-ark-accent2 hover:brightness-125"
                  >
                    <Boxes className="h-3 w-3" /> {clusterName(s.clusterId) ?? "Cluster"}
                  </Link>
                )}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <StateBadge state={s.state} healthNote={s.healthNote} />
                {s.updateAvailable && <UpdateBadge />}
                {s.modUpdateAvailable && <ModUpdateBadge />}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn-secondary"
                disabled={
                  !!pending[s.id] ||
                  s.imageReady ||
                  !(s.state === ServerState.Stopped || s.state === ServerState.Crashed)
                }
                title={
                  s.imageReady
                    ? "Game image already downloaded — just hit Start (game files install/update automatically)"
                    : "Pre-pull the game server image (optional — Start does this too)"
                }
                onClick={() => act(s.id, "install")}
              >
                {pending[s.id] === "install" || s.state === ServerState.Installing || s.state === ServerState.Updating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />{" "}
                    {s.state === ServerState.Updating ? "Updating…" : "Installing…"}
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" /> Install
                  </>
                )}
              </button>
              {s.state === ServerState.Running && s.configDirty ? (
                <button
                  className="btn-primary"
                  disabled={!!pending[s.id]}
                  onClick={() => act(s.id, "restart")}
                  title="Settings changed since this server started — restart to apply them"
                >
                  {pending[s.id] === "restart" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Restarting…
                    </>
                  ) : (
                    <>
                      <RotateCw className="h-4 w-4" /> Restart
                    </>
                  )}
                </button>
              ) : (
                <button
                  className="btn-primary"
                  disabled={!!pending[s.id] || !(s.state === ServerState.Stopped || s.state === ServerState.Crashed)}
                  onClick={() => act(s.id, "start")}
                >
                  {pending[s.id] === "start" || s.state === ServerState.Starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Starting…
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" /> Start
                    </>
                  )}
                </button>
              )}
              <button
                className="btn-secondary"
                disabled={!!pending[s.id] || !(s.state === ServerState.Running || s.state === ServerState.Starting)}
                onClick={() => act(s.id, "stop")}
              >
                {pending[s.id] === "stop" || s.state === ServerState.Stopping ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Stopping…
                  </>
                ) : (
                  <>
                    <Square className="h-4 w-4" /> Stop
                  </>
                )}
              </button>
              <Link href={`/servers/${s.id}`} className="btn-secondary">
                <Settings2 className="h-4 w-4" /> Manage
              </Link>
            </div>
            <ConnectCommand
              game={s.game}
              serverId={s.id}
              gamePort={s.ports.game}
              queryPort={s.ports.query}
              joinPassword={s.joinPassword}
            />
            {s.game !== Game.CORE_KEEPER && (
              <UnofficialListHelp
                game={s.game}
                serverId={s.id}
                serverName={s.name}
                mapName={mapLabel(s.map)}
                queryPort={s.ports.query}
                hasJoinPassword={Boolean(s.joinPassword)}
              />
            )}
          </div>
        ))}
      </div>
      )}
    </div>
  );
}

function CreateServerForm({ onDone }: { onDone: () => void }) {
  const uid = useId();
  const [game, setGame] = useState<Game>(Game.ASA);
  const maps = MAPS_BY_GAME[game];
  const [form, setForm] = useState<{
    name: string;
    map: string;
    maxPlayers: number;
    adminPassword: string;
    serverPassword: string;
  }>({
    name: "",
    map: maps[0],
    maxPlayers: DEFAULT_MAX_PLAYERS_BY_GAME[Game.ASA],
    adminPassword: "",
    serverPassword: "",
  });
  const [busy, setBusy] = useState(false);
  const steamGame = needsSteamAccount(game);
  const [steamAccounts, setSteamAccounts] = useState<SteamAccountDto[] | null>(null);
  const [steamAccountId, setSteamAccountId] = useState("");

  useEffect(() => {
    if (!steamGame || steamAccounts) return;
    apiGet<SteamAccountDto[]>("/steam-accounts").then(
      (all) => {
        const usable = all.filter((a) => a.usable);
        setSteamAccounts(usable);
        setSteamAccountId((id) => id || usable[0]?.id || "");
      },
      () => setSteamAccounts([]),
    );
  }, [steamGame, steamAccounts]);

  const maxPlayersCap = MAX_PLAYERS_BY_GAME[game];
  const adminMeta = ADMIN_PASSWORD_META[game];
  const joinMeta = JOIN_PASSWORD_META[game];
  // Block submit on what the API would reject.
  const nameBlank = !form.name.trim();
  const adminTooShort = passwordTooShort(adminMeta, form.adminPassword);
  const joinTooShort = passwordTooShort(joinMeta, form.serverPassword);
  const noSteamAccount = steamGame && !steamAccountId;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameBlank || adminTooShort || joinTooShort || noSteamAccount) return;
    // Clamp to the game's real ceiling so we never send e.g. 70 for a 20-slot game.
    const clamped = Math.max(1, Math.min(Number(form.maxPlayers) || 1, maxPlayersCap));
    setBusy(true);
    try {
      await apiPost("/servers", {
        ...form,
        name: form.name.trim(),
        game,
        maxPlayers: clamped,
        ...(steamGame ? { steamAccountId } : {}),
      });
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-name`} className="label">Server name (required)</label>
          <input
            id={`${uid}-name`}
            className="input"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-game`} className="label">Game</label>
          <select
            id={`${uid}-game`}
            className="input"
            value={game}
            onChange={(e) => {
              const g = e.target.value as Game;
              setGame(g);
              // Reset the map AND clamp the player count to the new game's default/cap.
              setForm((f) => ({
                ...f,
                map: MAPS_BY_GAME[g][0],
                maxPlayers: DEFAULT_MAX_PLAYERS_BY_GAME[g],
              }));
            }}
          >
            {Object.values(Game)
              .sort((a, b) => GAME_LABELS[a].localeCompare(GAME_LABELS[b]))
              .map((g) => (
                <option key={g} value={g}>
                  {GAME_LABELS[g]}
                </option>
              ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${uid}-map`} className="label">Map</label>
          {game === Game.ICARUS ? (
            // Icarus has no launch map — the world is a "prospect" (map + game mode +
            // difficulty) players create in the in-game lobby. Show why, not an empty picker.
            <p className="py-2 text-sm text-slate-400">Chosen in-game (players pick the map + mode)</p>
          ) : (
            <select
              id={`${uid}-map`}
              className="input"
              value={form.map}
              onChange={(e) => setForm((f) => ({ ...f, map: e.target.value }))}
            >
              {maps.map((m) => (
                <option key={m} value={m}>
                  {mapLabel(m)}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label htmlFor={`${uid}-max`} className="label">Max players</label>
          <input
            id={`${uid}-max`}
            type="number"
            min={1}
            max={maxPlayersCap}
            className="input"
            value={form.maxPlayers}
            onChange={(e) => setForm((f) => ({ ...f, maxPlayers: Number(e.target.value) }))}
          />
          <p className="mt-1 text-xs text-slate-500">Max {maxPlayersCap} for {GAME_LABELS[game]}.</p>
        </div>
        {steamGame && (
          <div className="md:col-span-2">
            <label htmlFor={`${uid}-steam`} className="label">Steam account to download with</label>
            {steamAccounts?.length ? (
              <select
                id={`${uid}-steam`}
                className="input"
                value={steamAccountId}
                onChange={(e) => setSteamAccountId(e.target.value)}
              >
                {steamAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.mine ? a.label : `${a.label} (shared by ${a.ownerName})`}
                  </option>
                ))}
              </select>
            ) : (
              <p className="py-2 text-sm text-slate-400">
                {steamAccounts ? (
                  <>
                    Steam only gives the {GAME_LABELS[game]} server to an account that owns {GAME_LABELS[game]}.
                    Add yours on the <Link href="/steam" className="text-ark-accent hover:underline">Steam page</Link>,
                    or ask someone who owns it to share theirs with you.
                  </>
                ) : (
                  "Loading Steam accounts…"
                )}
              </p>
            )}
          </div>
        )}
        {adminMeta.show && (
          <div>
            <label htmlFor={`${uid}-admin`} className="label">{keepCase(adminMeta.label)}</label>
            <input
              id={`${uid}-admin`}
              className="input"
              value={form.adminPassword}
              onChange={(e) => setForm((f) => ({ ...f, adminPassword: e.target.value }))}
            />
            <PasswordFieldHelp meta={adminMeta} invalid={adminTooShort} />
          </div>
        )}
        {joinMeta.show && (
          <div>
            <label htmlFor={`${uid}-join`} className="label">{keepCase(joinMeta.label)}</label>
            <input
              id={`${uid}-join`}
              className="input"
              placeholder={joinMeta.required ? "" : "Leave blank for an open server"}
              value={form.serverPassword}
              onChange={(e) => setForm((f) => ({ ...f, serverPassword: e.target.value }))}
            />
            <PasswordFieldHelp meta={joinMeta} invalid={joinTooShort} />
          </div>
        )}
      </div>
      <button className="btn-primary" disabled={busy || nameBlank || adminTooShort || joinTooShort || noSteamAccount}>
        {busy ? "Creating…" : "Create server"}
      </button>
    </form>
  );
}

/** Compact CPU / RAM / disk chips on a server card. CPU+RAM appear only while the
 *  container is up; disk shows whenever it's been measured. */
function MiniStats({ s }: { s?: ServerStatsById }) {
  if (!s) return null;
  const u = (mb: number | null) => (mb == null ? "" : mb >= 1024 ? `${(mb / 1024).toFixed(1)}G` : `${mb}M`);
  const cpu = s.live && s.cpuPercent != null;
  const mem = s.live && s.memUsedMb != null;
  const players = s.live && s.playersOnline != null;
  if (!cpu && !mem && !players && s.diskUsedMb == null) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
      {players && (
        <span
          className={`inline-flex items-center gap-1 ${s.playersOnline! > 0 ? "font-medium text-ark-accent" : ""}`}
          title="Players online"
        >
          <Users className="h-3 w-3" /> {s.playersOnline}
          {s.playersMax != null ? `/${s.playersMax}` : ""}
        </span>
      )}
      {cpu && (
        <span className="inline-flex items-center gap-1" title="CPU">
          <Cpu className="h-3 w-3" /> {s.cpuPercent}%
        </span>
      )}
      {mem && (
        <span className="inline-flex items-center gap-1" title="Memory used / limit">
          <MemoryStick className="h-3 w-3" /> {u(s.memUsedMb)}
          {s.memLimitMb ? ` / ${u(s.memLimitMb)}` : ""}
        </span>
      )}
      {s.diskUsedMb != null && (
        <span className="inline-flex items-center gap-1" title="Disk (saves + game files)">
          <HardDrive className="h-3 w-3" /> {u(s.diskUsedMb)}
        </span>
      )}
    </div>
  );
}
