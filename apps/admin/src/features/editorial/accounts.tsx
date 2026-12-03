import { type FormEvent, useEffect, useState } from "react";
import { errorMessage } from "../../lib/api-client";
import { editorial, type Account } from "./api";
import { LoadError } from "./catalog";
import { useSession } from "./session";

export function Accounts() {
  const { user } = useSession();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState<string>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    editorial.users(controller.signal).then(
      ({ users }) => { if (!controller.signal.aborted) setAccounts(users); },
      (error: unknown) => { if (!controller.signal.aborted) setLoadError(errorMessage(error)); },
    ).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setLoadError("");
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const role = form.get("role") === "admin" ? "admin" : "reader";
    const password = String(form.get("password") ?? "");
    if (password.length < 12 || new TextEncoder().encode(password).length > 512) {
      setError("The password must be at least 12 characters and no more than 512 bytes.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { user: account } = await editorial.createUser({
        name: String(form.get("name") ?? "").trim(),
        email: String(form.get("email") ?? "").trim(),
        role,
        password,
      });
      setAccounts((current) => [...current, account].sort((first, second) => first.email.localeCompare(second.email)));
      setCreating(false);
      setNotice("Account created. Activate it to allow sign-in.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(account: Account) {
    if (account.active && !window.confirm(`Deactivate ${account.name}'s account?`)) return;
    setChanging(account.id);
    setError("");
    setNotice("");
    try {
      const { user: updated } = await editorial.setUserActive(account.id, !account.active);
      setAccounts((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(updated.active ? "Account activated." : "Account deactivated.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setChanging(undefined);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1>User accounts</h1>
        {!creating && (
          <button className="button button-primary" type="button" onClick={() => {
            setError("");
            setNotice("");
            setCreating(true);
          }}>
            New account
          </button>
        )}
      </div>
      {creating && (
        <form className="form-section" onSubmit={create}>
          <h2>New account</h2>
          <label className="field">Name<input name="name" maxLength={160} required autoComplete="off" /></label>
          <label className="field">Email address<input name="email" type="email" maxLength={254} required autoComplete="off" /></label>
          <label className="field">Role
            <select name="role">
              <option value="reader">Reader</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
          <label className="field">Initial password
            <input name="password" type="password" minLength={12} maxLength={512} required autoComplete="new-password" />
          </label>
          <p className="field-note">New accounts are inactive until enabled.</p>
          <div className="button-row">
            <button type="submit" className="button button-primary" disabled={saving}>{saving ? "Creating…" : "Create account"}</button>
            <button type="button" className="button" onClick={() => { setCreating(false); setError(""); }} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}
      {loading && <p role="status">Loading accounts…</p>}
      {loadError && <LoadError message={loadError} retry={reload} />}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {accounts.length > 0 && (
        <ul className="index-list" aria-label="Flight7 accounts">
          {accounts.map((account) => (
            <li key={account.id}>
              <div className="account-record">
                <strong>{account.name}</strong>
                <span>{account.email}</span>
                <span>{account.role === "admin" ? "Administrator" : "Reader"} · {account.active ? "Active" : "Inactive"}</span>
              </div>
              {account.id !== user?.id && (
                <button
                  className="button"
                  type="button"
                  disabled={Boolean(changing)}
                  aria-label={`${account.active ? "Deactivate" : "Activate"} ${account.name}`}
                  onClick={() => void toggle(account)}
                >
                  {changing === account.id ? "Saving…" : account.active ? "Deactivate" : "Activate"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
