import { createContext, type FormEvent, type PropsWithChildren, useContext, useEffect, useState } from "react";
import { Navigate, Outlet, useNavigate, useSearchParams } from "react-router";
import { errorMessage } from "../../lib/api-client";
import { docsUrl, editorial, type User } from "./api";

type Session = { state: "loading" | "ready" | "error"; user: User | null; message?: string };

const SessionContext = createContext<Session & { updateUser: (user: User | null) => void }>({
  state: "loading", user: null, updateUser: () => undefined,
});

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session>({ state: "loading", user: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    editorial.session(controller.signal).then(
      ({ user }) => {
        if (!controller.signal.aborted) setSession({ state: "ready", user });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setSession({ state: "error", user: null, message: errorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setSession({ state: "loading", user: null });
    setAttempt((value) => value + 1);
  }

  return (
    <SessionContext.Provider value={{ ...session, updateUser: (user) => setSession({ state: "ready", user }) }}>
      {session.state === "error" && (
        <div className="inline-notice session-notice" role="alert">
          <span>{session.message}</span>
          <button type="button" className="button" onClick={retry}>Retry connection</button>
        </div>
      )}
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}

export function SignInLink({ documentId }: { documentId?: string }) {
  const suffix = documentId ? `?documento=${encodeURIComponent(documentId)}` : "";
  return <a href={`${import.meta.env.BASE_URL}ingresar${suffix}`} className="button button-primary">Sign in</a>;
}

export function SessionActions() {
  const { user, updateUser } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    setError("");
    try {
      await editorial.logout();
      updateUser(null);
      await navigate("/ingresar", { replace: true });
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  if (!user) return null;
  return (
    <div className="account-actions">
      <span>{user.name}</span>
      <button className="button" type="button" disabled={pending} onClick={logout}>Sign out</button>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

export function Login() {
  const session = useSession();
  const [query] = useSearchParams();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const returnToDocs = query.get("returnTo") === "/";
  const documentId = query.get("documento");
  const editorPath = documentId && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(documentId)
    ? `/documentos/${documentId}` : "/";

  useEffect(() => {
    if (session.user && returnToDocs) window.location.replace(docsUrl);
  }, [session.user, returnToDocs]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const { user } = await editorial.login(String(form.get("email") ?? "").trim(), String(form.get("password") ?? ""));
      session.updateUser(user);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  if (session.state === "loading") return <p role="status">Checking session…</p>;
  if (session.user && returnToDocs) return <p role="status">Opening documentation…</p>;
  if (session.user?.role === "admin") return <Navigate to={editorPath} replace />;

  return (
    <section className="login-panel">
      <h1>{session.user ? "Flight7 documentation" : "Sign in"}</h1>
      {session.user ? (
        <>
          <p>Your account can read the documentation.</p>
          <a className="button button-primary" href={docsUrl}>Open documentation</a>
        </>
      ) : (
        <form className="login-form" onSubmit={submit}>
          <label className="field">Email address
            <input name="email" type="email" required maxLength={254} autoComplete="username" />
          </label>
          <label className="field">Password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button-primary" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      )}
    </section>
  );
}

export function RequireAdministrator() {
  const session = useSession();

  if (session.state === "loading") return <p role="status">Checking session…</p>;
  if (session.state === "error") return null;
  if (session.user?.role === "admin") return <Outlet />;
  if (!session.user) return <Navigate to="/ingresar" replace />;

  return (
    <section className="login-panel">
      <h1>Documentation administration</h1>
      <p>Your account can read the documentation.</p>
      <a className="button button-primary" href={docsUrl}>Open documentation</a>
    </section>
  );
}
