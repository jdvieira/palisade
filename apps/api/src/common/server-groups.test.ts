import { describe, expect, it } from "vitest";
import {
  Game,
  ServerState,
  filterServers,
  groupServers,
  sortServers,
  type GroupableServer,
} from "@ark/shared";

// The Servers table's grouping lives in @ark/shared (the web app has no test
// runner), so it is tested here with the rest of the suite.

const srv = (id: string, name: string, game: Game, extra: Partial<GroupableServer> = {}): GroupableServer => ({
  id,
  name,
  game,
  map: "",
  state: ServerState.Stopped,
  clusterId: null,
  ports: { game: 7777 },
  ...extra,
});

// Created in a jumbled order, like a real install.
const servers = [
  srv("pw", "XtSY - Palworld", Game.PALWORLD, { ports: { game: 8211 } }),
  srv("rag", "XtSY - Ragnarok", Game.ASA, { clusterId: "c1", map: "Ragnarok_WP", ports: { game: 7770 } }),
  srv("vh", "XtSY - Valheim", Game.VALHEIM, { state: ServerState.Crashed, ports: { game: 7782 } }),
  srv("ast", "XtSY - Astraeos", Game.ASA, { clusterId: "c1", map: "Astraeos_WP", ports: { game: 7776 } }),
  srv("solo", "Solo Island", Game.ASA, { map: "TheIsland_WP", state: ServerState.Running, ports: { game: 7790 } }),
];
const clusterName = (id: string) => (id === "c1" ? "Ark" : undefined);
const ids = (list: GroupableServer[]) => list.map((s) => s.id);

describe("groupServers", () => {
  it("groups by game, games in name order, keeping each group's given order", () => {
    const groups = groupServers(servers, "game", clusterName);
    expect(groups.map((g) => g.label)).toEqual(["ARK: Survival Ascended", "Palworld", "Valheim"]);
    expect(ids(groups[0]!.servers)).toEqual(["rag", "ast", "solo"]);
    expect(groups[0]!.game).toBe(Game.ASA);
  });

  it("only names a group's cluster when every server in it shares that cluster", () => {
    const [ark] = groupServers(servers, "game", clusterName);
    expect(ark!.clusterId).toBeNull(); // "Solo Island" is outside the cluster
    const clustered = groupServers(servers.filter((s) => s.id !== "solo"), "game", clusterName);
    expect(clustered[0]!.clusterId).toBe("c1");
  });

  it("groups by cluster, with servers outside any cluster last", () => {
    const groups = groupServers(servers, "cluster", clusterName);
    expect(groups.map((g) => [g.key, g.label])).toEqual([
      ["cluster:c1", "Ark"],
      ["cluster:none", "Not in a cluster"],
    ]);
    expect(groups[0]!.game).toBe(Game.ASA); // one game, so its art can show
    expect(groups[1]!.game).toBeNull(); // mixed games: no art
  });

  it("groups by status, worst first", () => {
    expect(groupServers(servers, "status", clusterName).map((g) => g.label)).toEqual([
      "Crashed",
      "Running",
      "Stopped",
    ]);
  });

  it("puts everything in one group for none, and returns no groups for no servers", () => {
    const groups = groupServers(servers, "none", clusterName);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.servers).toHaveLength(5);
    expect(groupServers([], "none", clusterName)).toEqual([]);
  });
});

describe("sortServers", () => {
  it("sorts by name either way, ignoring case and comparing numbers naturally", () => {
    const list = [srv("a", "server 10", Game.ASA), srv("b", "Server 9", Game.ASA), srv("c", "alpha", Game.ASA)];
    expect(ids(sortServers(list, { key: "name", dir: "asc" }, clusterName))).toEqual(["c", "b", "a"]);
    expect(ids(sortServers(list, { key: "name", dir: "desc" }, clusterName))).toEqual(["a", "b", "c"]);
  });

  it("sorts by port numerically and by status worst first", () => {
    expect(ids(sortServers(servers, { key: "port", dir: "asc" }, clusterName))).toEqual([
      "rag",
      "ast",
      "vh",
      "solo",
      "pw",
    ]);
    expect(ids(sortServers(servers, { key: "status", dir: "asc" }, clusterName)).slice(0, 2)).toEqual(["vh", "solo"]);
  });

  it("keeps servers with no value last in both directions, ties broken by name", () => {
    const asc = ids(sortServers(servers, { key: "cluster", dir: "asc" }, clusterName));
    const desc = ids(sortServers(servers, { key: "cluster", dir: "desc" }, clusterName));
    expect(asc.slice(0, 2)).toEqual(["ast", "rag"]);
    expect(desc.slice(0, 2)).toEqual(["ast", "rag"]);
    expect(asc.slice(2)).toEqual(["solo", "pw", "vh"]);
  });

  // Only running servers report live numbers; rag uses more CPU, solo more RAM.
  const live = (id: string) =>
    ({
      rag: { players: 3, cpu: 40, ram: 9000 },
      solo: { players: 7, cpu: 12.5, ram: 14000 },
    })[id as "rag" | "solo"];

  it("sorts by live players, servers without a count last", () => {
    expect(ids(sortServers(servers, { key: "players", dir: "desc" }, clusterName, live)).slice(0, 2)).toEqual([
      "solo",
      "rag",
    ]);
  });

  it("sorts by live CPU and RAM, stopped servers last either way", () => {
    expect(ids(sortServers(servers, { key: "cpu", dir: "desc" }, clusterName, live)).slice(0, 2)).toEqual(["rag", "solo"]);
    expect(ids(sortServers(servers, { key: "ram", dir: "desc" }, clusterName, live)).slice(0, 2)).toEqual(["solo", "rag"]);
    const ramAsc = ids(sortServers(servers, { key: "ram", dir: "asc" }, clusterName, live));
    expect(ramAsc.slice(0, 2)).toEqual(["rag", "solo"]);
    expect(ramAsc.slice(2)).toEqual(ids(sortServers(servers, { key: "name", dir: "asc" }, clusterName)).filter((id) => id !== "rag" && id !== "solo"));
  });

  it("does not change the list it was given", () => {
    const before = ids(servers);
    sortServers(servers, { key: "name", dir: "asc" }, clusterName);
    expect(ids(servers)).toEqual(before);
  });
});

describe("filterServers", () => {
  it("matches name, game, map, cluster and port, ignoring case", () => {
    expect(ids(filterServers(servers, "palworld", clusterName))).toEqual(["pw"]);
    expect(ids(filterServers(servers, "ark", clusterName))).toEqual(["rag", "ast", "solo"]);
    expect(ids(filterServers(servers, "astraeos", clusterName))).toEqual(["ast"]);
    expect(ids(filterServers(servers, "7782", clusterName))).toEqual(["vh"]);
    expect(filterServers(servers, "  ", clusterName)).toBe(servers);
  });
});
