import { lazy, Suspense } from "react";
import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router";
import { Accounts } from "../features/editorial/accounts";
import { docsUrl } from "../features/editorial/api";
import { ProjectDocumentsRoute, Projects } from "../features/editorial/catalog";
import { Login, RequireAdministrator, SessionActions, SessionProvider, useSession } from "../features/editorial/session";
import { HealthPage } from "../features/status/health-page";

const DocumentRoute = lazy(() => import("../features/editorial/document-page"));

function Header() {
  const { user } = useSession();
  return (
    <header className="shell-header">
      <Link className="brand" to="/">
        <img className="brand-mark" src={`${import.meta.env.BASE_URL}flyght7-logo.png`} alt="" width="32" height="32" />
        Flight7
      </Link>
      <nav aria-label="Panel de administración">
        {user?.role === "admin" && (
          <>
            <NavLink to="/" end>Proyectos</NavLink>
            <NavLink to="/cuentas">Cuentas</NavLink>
          </>
        )}
        <a href={docsUrl}>Documentación</a>
        <NavLink to="/estado">Estado de la API</NavLink>
      </nav>
      <SessionActions />
    </header>
  );
}

export function AdminRouter() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <SessionProvider>
        <Header />
        <main className="sheet">
          <div className="sheet-content">
            <Routes>
              <Route path="ingresar" element={<Login />} />
              <Route path="estado" element={<HealthPage />} />
              <Route element={<RequireAdministrator />}>
                <Route index element={<Projects />} />
                <Route path="proyectos/:projectId" element={<ProjectDocumentsRoute />} />
                <Route path="cuentas" element={<Accounts />} />
                <Route
                  path="documentos/:documentId"
                  element={<Suspense fallback={<p role="status">Cargando editor…</p>}><DocumentRoute /></Suspense>}
                />
              </Route>
              <Route path="*" element={
                <>
                  <h1>Página no encontrada</h1>
                  <Link to="/">Volver al inicio</Link>
                </>
              } />
            </Routes>
          </div>
        </main>
      </SessionProvider>
    </BrowserRouter>
  );
}
