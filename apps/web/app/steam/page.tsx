"use client";
import { useCallback, useEffect, useId, useState } from "react";
import { KeyRound } from "lucide-react";
import type { SteamAccountDto, SteamLoginResult } from "@ark/shared";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { useMe } from "@/lib/use-me";
import { confirmDialog, toast } from "@/components/dialogs";

type User = { id: string; username: string };

export default function SteamAccountsPage() {
  const me = useMe();
  const [accounts, setAccounts] = useState<SteamAccountDto[] | null>(null);
  const [users, setUsers] = useState<User[]>([]);

  const load = useCallback(async () => {
    try {
      setAccounts(await apiGet<SteamAccountDto[]>("/steam-accounts"));
    } catch (err) {
      toast.error(err);
    }
  }, []);

  useEffect(() => {
    void load();
    apiGet<User[]>("/steam-accounts/share-targets").then(setUsers, () => undefined);
  }, [load]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold">
        <KeyRound className="h-5 w-5 text-ark-accent" /> Steam accounts
      </h1>
      <p className="text-sm text-slate-400">
        Some game servers can only be downloaded by a Steam account that owns the game. Add yours here, then
        choose who on this Palisade may use it to set up servers. Palisade keeps only the sign-in Steam gives
        it, encrypted. Your password is never saved, and nobody, admins included, can see your Steam username
        or sign-in. To cut Palisade off at any time, use &quot;Deauthorize all devices&quot; in Steam.
      </p>

      {accounts?.map((a) => (
        <AccountCard key={a.id} account={a} users={users} isAdmin={me?.role === "admin"} onChange={load} />
      ))}
      {accounts?.length === 0 && <p className="text-sm text-slate-500">No Steam accounts yet.</p>}

      <SignInForm onDone={load} />
    </div>
  );
}

function AccountCard({
  account,
  users,
  isAdmin,
  onChange,
}: {
  account: SteamAccountDto;
  users: User[];
  isAdmin: boolean;
  onChange: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [relogin, setRelogin] = useState(false);
  const [all, setAll] = useState(account.sharedWithAll ?? false);
  const [picked, setPicked] = useState<Set<string>>(new Set(account.sharedWith?.map((u) => u.id)));
  const [busy, setBusy] = useState(false);

  const saveSharing = async (body: { all: boolean; userIds: string[] }) => {
    setBusy(true);
    try {
      await apiPatch(`/steam-accounts/${account.id}/sharing`, body);
      setEditing(false);
      await onChange();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirmDialog({
      title: `Remove ${account.label}?`,
      body: "Palisade forgets this Steam sign-in. Servers already set up keep their game files.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiDelete(`/steam-accounts/${account.id}`);
      await onChange();
    } catch (err) {
      toast.error(err);
    }
  };

  const sharing = account.sharedWithAll
    ? "Shared with everyone"
    : account.sharedWith?.length
      ? `Shared with ${account.sharedWith.map((u) => u.username).join(", ")}`
      : "Not shared";

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-slate-100">{account.label}</p>
          <p className="text-xs text-slate-500">
            {account.mine ? "Yours" : `Shared by ${account.ownerName}`}
            {account.sharedWith && ` · ${sharing}`}
          </p>
          {account.needsLogin && (
            <p className="mt-1 text-xs text-amber-400">
              Steam ended this sign-in. {account.mine ? "Sign in again to keep using it." : "Its owner must sign in again."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {account.mine && (
            <>
              <button className="btn-secondary" onClick={() => setEditing(!editing)}>Share</button>
              <button className="btn-secondary" onClick={() => setRelogin(!relogin)}>Sign in again</button>
            </>
          )}
          {!account.mine && isAdmin && (account.sharedWithAll || !!account.sharedWith?.length) && (
            <button className="btn-secondary" disabled={busy} onClick={() => void saveSharing({ all: false, userIds: [] })}>
              Stop sharing
            </button>
          )}
          {(account.mine || isAdmin) && (
            <button className="btn-danger" onClick={() => void remove()}>Remove</button>
          )}
        </div>
      </div>

      {editing && (
        <div className="space-y-2 border-t border-ark-border/60 pt-3 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Everyone on this Palisade
          </label>
          {!all &&
            users.map((u) => (
              <label key={u.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={picked.has(u.id)}
                  onChange={(e) => {
                    const next = new Set(picked);
                    if (e.target.checked) next.add(u.id);
                    else next.delete(u.id);
                    setPicked(next);
                  }}
                />
                {u.username}
              </label>
            ))}
          <p className="text-xs text-slate-500">
            People you share with can set up servers with this account. They see only its name, never your
            Steam login.
          </p>
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => void saveSharing({ all, userIds: all ? [] : [...picked] })}
          >
            Save sharing
          </button>
        </div>
      )}

      {relogin && (
        <div className="border-t border-ark-border/60 pt-3">
          <SignInForm
            accountId={account.id}
            onDone={async (ok) => {
              if (ok) setRelogin(false);
              await onChange();
            }}
          />
        </div>
      )}
    </div>
  );
}

/** Adds an account, or with `accountId` signs an existing one in again. */
function SignInForm({ accountId, onDone }: { accountId?: string; onDone: (ok: boolean) => Promise<void> }) {
  const uid = useId();
  const [label, setLabel] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [guardCode, setGuardCode] = useState("");
  const [guard, setGuard] = useState<"email" | "mobile" | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const code = guard ? { guardCode } : {};
      const res = accountId
        ? await apiPost<SteamLoginResult>(`/steam-accounts/${accountId}/login`, { password, ...code })
        : await apiPost<SteamLoginResult>("/steam-accounts", { label, username, password, ...code });
      if (res.status === "guard") {
        setGuard(res.kind);
        return;
      }
      toast.success(accountId ? "Signed in again." : "Steam account added.");
      setLabel("");
      setUsername("");
      setPassword("");
      setGuardCode("");
      setGuard(null);
      await onDone(true);
    } catch (err) {
      toast.error(err);
      // A proxy can drop a slow sign-in after the account was saved, so reload either way.
      await onDone(false);
    } finally {
      setBusy(false);
    }
  };

  const fields = (
    <>
      {!accountId && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor={`${uid}-label`} className="label">Name others will see</label>
            <input id={`${uid}-label`} className="input" placeholder="Mike's Steam" value={label} onChange={(e) => setLabel(e.target.value)} required />
          </div>
          <div>
            <label htmlFor={`${uid}-user`} className="label">Steam username</label>
            <input id={`${uid}-user`} className="input" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div>
            <label htmlFor={`${uid}-pw`} className="label">Steam password</label>
            <input id={`${uid}-pw`} type="password" className="input" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
        </div>
      )}
      {accountId && (
        <div>
          <label htmlFor={`${uid}-pw`} className="label">Steam password</label>
          <input id={`${uid}-pw`} type="password" className="input" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
      )}
      {guard && (
        <div>
          <label htmlFor={`${uid}-code`} className="label">Steam Guard code</label>
          <input id={`${uid}-code`} className="input" autoComplete="one-time-code" value={guardCode} onChange={(e) => setGuardCode(e.target.value)} required />
          <p className="mt-1 text-xs text-slate-500">
            {guard === "email"
              ? "Steam just emailed a code to this account's address. Enter it here."
              : "Enter the code the Steam Mobile app shows now. If the app asks you to approve the sign-in instead, approve it, then submit."}
          </p>
        </div>
      )}
    </>
  );

  return (
    <form onSubmit={submit} className={accountId ? "space-y-3" : "card space-y-3"}>
      {!accountId && <h2 className="text-sm font-semibold uppercase tracking-wide text-ark-accent2">Add a Steam account</h2>}
      {fields}
      <button className="btn-primary" disabled={busy}>
        {busy ? "Signing in to Steam… approve it in the Steam app if asked" : guard ? "Submit code" : "Sign in"}
      </button>
    </form>
  );
}
