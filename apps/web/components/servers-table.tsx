"use client";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Loader2, Play, RotateCw, Settings2, Square } from "lucide-react";
import {
  CLUSTER_GAMES,
  Game,
  GAME_LABELS,
  ServerState,
  mapLabel,
  type GameArtwork,
  type ServerGroup,
  type ServerGroupBy,
  type ServerSort,
  type ServerSortKey,
  type ServerStatsById,
  type ServerSummary,
} from "@ark/shared";
import { StateBadge } from "@/components/state-badge";
import { UpdateBadge } from "@/components/update-badge";
import { ModUpdateBadge } from "@/components/mod-update-badge";

type Action = "install" | "start" | "stop" | "restart";

interface Props {
  groups: ServerGroup<ServerSummary>[];
  groupBy: ServerGroupBy;
  artwork: Partial<Record<Game, GameArtwork>>;
  stats: Record<string, ServerStatsById>;
  pending: Record<string, Action>;
  clusterName: (id?: string | null) => string | undefined;
  sort: ServerSort;
  onSort: (key: ServerSortKey) => void;
  collapsed: Set<string>;
  onToggle: (key: string) => void;
  onAct: (id: string, action: Action) => void;
  onCluster: (clusterId: string, action: "start" | "stop") => void;
}

/** Same units as the cards: megabytes under 1 GB, else gigabytes to one decimal. */
const mb = (n: number) => (n >= 1024 ? `${(n / 1024).toFixed(1)}G` : `${n}M`);
const dash = <span className="text-slate-500">–</span>;

/** Fades a game's banner into the panel so the table on top of it stays readable. */
function heroBackground(hero: string): React.CSSProperties {
  return {
    backgroundImage:
      "linear-gradient(180deg, rgba(11,15,20,.3) 0, rgba(11,15,20,.82) 90px, rgba(15,21,28,.95) 150px, #0f151c 300px), " +
      `url(${JSON.stringify(hero)})`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: "center top",
    backgroundSize: "100% auto",
  };
}

/** Which optional columns a group's table has. */
interface Cols {
  /** Left out when grouped by game: the heading already names it. */
  game: boolean;
  /** Only ARK servers can be in a cluster, so other games' tables leave it out, as does grouping by cluster. */
  cluster: boolean;
}

export function ServersTable(props: Props) {
  const { groups, groupBy, sort, onSort } = props;

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const cols: Cols = {
          game: groupBy !== "game",
          cluster: groupBy !== "cluster" && g.servers.some((s) => CLUSTER_GAMES.includes(s.game) || !!s.clusterId),
        };
        const columns: { key: ServerSortKey; label: string; className?: string }[] = [
          { key: "status", label: "Status", className: "w-[13%]" },
          { key: "name", label: "Name", className: cols.game ? "w-[17%]" : "w-[20%]" },
          ...(cols.game ? [{ key: "game" as const, label: "Game", className: "w-[12%]" }] : []),
          { key: "map", label: "Map", className: "w-[12%]" },
          ...(cols.cluster ? [{ key: "cluster" as const, label: "Cluster", className: "w-[8%]" }] : []),
          { key: "port", label: "Port", className: "w-[6%]" },
          { key: "players", label: "Players", className: "w-[7%]" },
          { key: "cpu", label: "CPU", className: "w-[6%]" },
          { key: "ram", label: "RAM", className: "w-[10%]" },
        ];
        // Art belongs to a game's own group, or a cluster's (all one game); a status group that
        // happens to hold one game keeps its plain heading.
        const art = g.game && (groupBy === "game" || groupBy === "cluster") ? props.artwork[g.game] : undefined;
        const logo = groupBy === "game" ? art?.logo : undefined;
        const open = !props.collapsed.has(g.key);
        const running = g.servers.filter((s) => s.state === ServerState.Running).length;
        const panelId = `group-${g.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
        return (
          <section
            key={g.key}
            aria-label={g.label}
            className="overflow-hidden rounded-xl border border-ark-border bg-[#0f151c]"
            style={art?.hero ? heroBackground(art.hero) : undefined}
          >
            <div className="flex flex-wrap items-center gap-3 px-4 pb-3 pt-4 [text-shadow:0_1px_3px_rgba(0,0,0,.8)]">
              <button
                type="button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-black/40 text-slate-200 hover:bg-black/60"
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={open ? `Collapse ${g.label}` : `Expand ${g.label}`}
                onClick={() => props.onToggle(g.key)}
              >
                {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              <h2 className="m-0 text-lg font-semibold leading-none">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt={g.label} className="h-11 w-auto max-w-[260px] object-contain" loading="lazy" />
                ) : (
                  g.label
                )}
              </h2>
              <span className="text-sm text-slate-200">
                {g.servers.length} {g.servers.length === 1 ? "server" : "servers"}
                {running > 0 && ` · ${running} running`}
              </span>
              {g.clusterId && (
                <Link
                  href="/clusters"
                  className="rounded-full bg-ark-accent2/25 px-2 py-0.5 text-xs font-medium text-sky-200 hover:brightness-125"
                  title="Every server here is in this cluster: click to manage it"
                >
                  Cluster · {props.clusterName(g.clusterId) ?? "Cluster"}
                </Link>
              )}
              <span className="flex-1" />
              {g.clusterId && g.servers.length > 1 && (
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary h-8 bg-black/50 py-0 text-xs" onClick={() => props.onCluster(g.clusterId!, "start")}>
                    <Play className="h-3.5 w-3.5" /> Start all {g.servers.length}
                  </button>
                  <button type="button" className="btn-secondary h-8 bg-black/50 py-0 text-xs" onClick={() => props.onCluster(g.clusterId!, "stop")}>
                    <Square className="h-3.5 w-3.5" /> Stop all
                  </button>
                </div>
              )}
            </div>
            {open && (
              <div id={panelId} className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      {columns.map((c) => {
                        const active = sort.key === c.key;
                        return (
                          <th
                            key={c.key}
                            scope="col"
                            aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                            className={`border-b border-slate-400/20 px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 ${c.className ?? ""}`}
                          >
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 uppercase hover:text-slate-200"
                              onClick={() => onSort(c.key)}
                            >
                              {c.label}
                              {active && (sort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                            </button>
                          </th>
                        );
                      })}
                      <th scope="col" className="border-b border-slate-400/20 px-4 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.servers.map((s, i) => (
                      <Row {...props} key={s.id} s={s} cols={cols} last={i === g.servers.length - 1} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Row({ s, cols, last, stats, pending, clusterName, onAct }: Props & { s: ServerSummary; cols: Cols; last: boolean }) {
  const td = `px-4 py-2 align-middle text-slate-300 ${last ? "" : "border-b border-slate-400/10"}`;
  const st = stats[s.id];
  const players = st?.live && st.playersOnline != null ? st.playersOnline : null;
  const cpu = st?.live && st.cpuPercent != null ? st.cpuPercent : null;
  const ram = st?.live && st.memUsedMb != null ? st.memUsedMb : null;
  const busy = pending[s.id];
  const stopped = s.state === ServerState.Stopped || s.state === ServerState.Crashed;
  const up = s.state === ServerState.Running || s.state === ServerState.Starting;
  return (
    <tr>
      <td className={td}>
        <div className="flex flex-wrap items-center gap-1 [&>*]:whitespace-nowrap">
          <StateBadge state={s.state} healthNote={s.healthNote} />
          {s.updateAvailable && <UpdateBadge />}
          {s.modUpdateAvailable && <ModUpdateBadge />}
        </div>
      </td>
      <th scope="row" className={`${td} text-left font-medium`}>
        <Link href={`/servers/${s.id}`} className="break-words text-slate-100 hover:underline" title={s.crashReason ?? undefined}>
          {s.name}
        </Link>
      </th>
      {cols.game && <td className={td}>{GAME_LABELS[s.game]}</td>}
      <td className={td}>{mapLabel(s.map)}</td>
      {cols.cluster && (
        <td className={td}>{s.clusterId ? (clusterName(s.clusterId) ?? "Cluster") : <span className="text-slate-500">–</span>}</td>
      )}
      <td className={`${td} tabular-nums`}>{s.ports.game > 0 ? s.ports.game : <span className="text-slate-500">–</span>}</td>
      <td className={`${td} tabular-nums`}>
        {players != null ? (
          <span className={players > 0 ? "font-medium text-ark-accent" : ""}>
            {players}
            {st?.playersMax != null ? `/${st.playersMax}` : ""}
          </span>
        ) : (
          dash
        )}
      </td>
      <td className={`${td} tabular-nums`} title={cpu != null ? "CPU" : undefined}>
        {cpu != null ? `${cpu}%` : dash}
      </td>
      <td className={`${td} whitespace-nowrap tabular-nums`} title={ram != null ? "Memory used / limit" : undefined}>
        {ram != null ? (
          <>
            {mb(ram)}
            {st?.memLimitMb ? <span className="text-slate-500"> / {mb(st.memLimitMb)}</span> : null}
          </>
        ) : (
          dash
        )}
      </td>
      <td className={`${td} text-right`}>
        <div className="flex justify-end gap-1.5">
          {s.state === ServerState.Running && s.configDirty && (
            <button
              type="button"
              className="btn-primary h-8 py-0 text-xs"
              disabled={!!busy}
              onClick={() => onAct(s.id, "restart")}
              title="Settings changed since this server started: restart to apply them"
            >
              {busy === "restart" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" />} Restart
            </button>
          )}
          {up || s.state === ServerState.Stopping ? (
            <button
              type="button"
              className="btn-secondary h-8 py-0 text-xs"
              disabled={!!busy || s.state === ServerState.Stopping}
              onClick={() => onAct(s.id, "stop")}
            >
              {busy === "stop" || s.state === ServerState.Stopping ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Square className="h-3.5 w-3.5" />
              )}{" "}
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary h-8 py-0 text-xs"
              disabled={!!busy || !stopped}
              onClick={() => onAct(s.id, "start")}
            >
              {busy === "start" || s.state === ServerState.Installing || s.state === ServerState.Updating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}{" "}
              Start
            </button>
          )}
          <Link href={`/servers/${s.id}`} className="btn-secondary h-8 py-0 text-xs">
            <Settings2 className="h-3.5 w-3.5" /> Manage
          </Link>
        </div>
      </td>
    </tr>
  );
}
