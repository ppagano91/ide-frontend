import { NavLink, Outlet } from "react-router";
import { text } from "../../i18n/messages.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../../features/auth/permissions.ts";
import { SessionBar } from "./SessionBar.tsx";

type NavItem = {
  to: string;
  label: string;
  end: boolean;
  permissions: readonly string[] | null;
};

const items: NavItem[] = [
  { to: "/admin", label: text("adminHome"), end: true, permissions: null },
  {
    to: "/admin/conexiones",
    label: text("connections"),
    end: false,
    permissions: [PERMISSIONS.dataSourcesManage],
  },
  {
    to: "/admin/recursos",
    label: text("resources"),
    end: false,
    permissions: [PERMISSIONS.dataResourcesDiscover, PERMISSIONS.dataResourcesManage],
  },
  {
    to: "/admin/registros",
    label: text("records"),
    end: false,
    permissions: [PERMISSIONS.dataResourcesDiscover],
  },
];

export function AdminLayout() {
  const { permissions } = useAuth();
  const visible = items.filter(
    (item) => item.permissions === null || hasAnyPermission(permissions, item.permissions),
  );
  return (
    <div className="shell">
      <a className="skip" href="#contenido">
        {text("skipToContent")}
      </a>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="eyebrow">{text("productName")}</span>
          <span className="brand-title">{text("appTitle")}</span>
        </NavLink>
        <SessionBar />
      </header>
      <div className="frame">
        <nav className="sidenav" aria-label={text("mainNavigation")}>
          {visible.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <main id="contenido" className="content admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
