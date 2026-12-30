import { GAME_LABELS, mapLabel, type Game } from "./game";
import { ServerState } from "./server-state";

/** How the Servers table splits its rows. */
export type ServerGroupBy = "game" | "cluster" | "status" | "none";
export const SERVER_GROUP_BYS: readonly ServerGroupBy[] = ["game", "cluster", "status", "none"];

export type ServerSortKey = "status" | "name" | "game" | "map" | "cluster" | "port" | "players" | "cpu" | "ram";
export const SERVER_SORT_KEYS: readonly ServerSortKey[] = [
  "status",
  "name",
  "game",
  "map",
  "cluster",
  "port",
  "players",
  "cpu",
  "ram",
];

/** A running server's live numbers; a stopped one has none. */
export interface LiveNumbers {
  players?: number | null;
  /** Percent. */
  cpu?: number | null;
  /** Memory used, in MB. */
  ram?: number | null;
}

export interface ServerSort {
  key: ServerSortKey;
  dir: "asc" | "desc";
}

/** The server fields grouping and sorting read. */
export interface GroupableServer {
  id: string;
  name: string;
  game: Game;
  map: string;
  state: ServerState;
  clusterId?: string | null;
  ports: { game: number };
}

export interface ServerGroup<T extends GroupableServer> {
  /** Stable id for remembering a collapsed group: "game:ASA", "cluster:<id>", "cluster:none", "status:Running", "all". */
  key: string;
  label: string;
  /** Set when every server in the group runs the same game, so the group can show that game's art. */
  game: Game | null;
  /** Set when every server in the group is in the same cluster. */
  clusterId: string | null;
  servers: T[];
}

/** Worst first, so problems sit at the top of a status sort or grouping. */
const STATE_ORDER: ServerState[] = [
  ServerState.Crashed,
  ServerState.Running,
  ServerState.Starting,
  ServerState.Installing,
  ServerState.Updating,
  ServerState.Stopping,
  ServerState.Stopped,
];
const stateRank = (s: ServerState) => {
  const i = STATE_ORDER.indexOf(s);
  return i === -1 ? STATE_ORDER.length : i;
};

const text = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** Keeps servers whose name, game, map, cluster or game port contains `query` (case ignored). */
export function filterServers<T extends GroupableServer>(
  servers: T[],
  query: string,
  clusterName: (id: string) => string | undefined,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return servers;
  return servers.filter((s) =>
    [
      s.name,
      GAME_LABELS[s.game] ?? s.game,
      mapLabel(s.map),
      s.clusterId ? (clusterName(s.clusterId) ?? "") : "",
      s.ports.game > 0 ? String(s.ports.game) : "",
    ].some((field) => field.toLowerCase().includes(q)),
  );
}

/**
 * Sorts a copy. Ties fall back to the name, so the order never depends on when a
 * server was created. Servers with no value for the key (no cluster, or no live
 * players/CPU/RAM because they're stopped) always go last, whichever way the sort runs.
 */
export function sortServers<T extends GroupableServer>(
  servers: T[],
  sort: ServerSort,
  clusterName: (id: string) => string | undefined,
  live: (id: string) => LiveNumbers | null | undefined = () => null,
): T[] {
  const dir = sort.dir === "desc" ? -1 : 1;
  const value = (s: T): string | number | null => {
    switch (sort.key) {
      case "status":
        return stateRank(s.state);
      case "name":
        return s.name;
      case "game":
        return GAME_LABELS[s.game] ?? s.game;
      case "map":
        return mapLabel(s.map);
      case "cluster":
        return s.clusterId ? (clusterName(s.clusterId) ?? null) : null;
      case "port":
        return s.ports.game > 0 ? s.ports.game : null;
      case "players":
        return live(s.id)?.players ?? null;
      case "cpu":
        return live(s.id)?.cpu ?? null;
      case "ram":
        return live(s.id)?.ram ?? null;
    }
  };
  return [...servers].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    if (va !== null && vb !== null && va !== vb) {
      return dir * (typeof va === "number" && typeof vb === "number" ? va - vb : text(String(va), String(vb)));
    }
    return text(a.name, b.name);
  });
}

/**
 * Splits servers into groups, keeping each group's servers in the order given.
 * Games and clusters are ordered by name; servers outside any cluster come last;
 * statuses run worst first (Crashed, Running, … Stopped).
 */
export function groupServers<T extends GroupableServer>(
  servers: T[],
  by: ServerGroupBy,
  clusterName: (id: string) => string | undefined,
): ServerGroup<T>[] {
  if (by === "none") {
    return servers.length ? [finish({ key: "all", label: "All servers", servers })] : [];
  }
  const groups = new Map<string, { key: string; label: string; servers: T[]; rank: number | string }>();
  for (const s of servers) {
    let key: string;
    let label: string;
    let rank: number | string;
    if (by === "game") {
      key = `game:${s.game}`;
      label = GAME_LABELS[s.game] ?? s.game;
      rank = label;
    } else if (by === "cluster") {
      const name = s.clusterId ? clusterName(s.clusterId) : undefined;
      key = s.clusterId ? `cluster:${s.clusterId}` : "cluster:none";
      label = s.clusterId ? (name ?? "Cluster") : "Not in a cluster";
      // "\uffff" sorts the no-cluster group after every named cluster.
      rank = s.clusterId ? label : "\uffff";
    } else {
      key = `status:${s.state}`;
      label = s.state;
      rank = stateRank(s.state);
    }
    const g = groups.get(key) ?? { key, label, servers: [], rank };
    g.servers.push(s);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) =>
      typeof a.rank === "number" && typeof b.rank === "number"
        ? a.rank - b.rank
        : text(String(a.rank), String(b.rank)) || text(a.key, b.key),
    )
    .map(({ key, label, servers: list }) => finish({ key, label, servers: list }));
}

function finish<T extends GroupableServer>(g: { key: string; label: string; servers: T[] }): ServerGroup<T> {
  const games = new Set(g.servers.map((s) => s.game));
  const clusters = new Set(g.servers.map((s) => s.clusterId ?? null));
  const [onlyCluster] = clusters;
  return {
    ...g,
    game: games.size === 1 ? [...games][0]! : null,
    clusterId: clusters.size === 1 && onlyCluster ? onlyCluster : null,
  };
}
