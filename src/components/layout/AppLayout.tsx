import { Database, LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen, Rows3, Table2, X } from "lucide-react";
import { useState, type ComponentType } from "react";
import { NavLink, Outlet } from "react-router";
import { text } from "../../i18n/messages.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../../features/auth/permissions.ts";
import { useMediaQuery } from "../../preferences/media.ts";
import { readSidebarChoice, writeSidebarChoice, type SidebarChoice } from "../../preferences/storage.ts";
import { IconButton } from "../IconButton.tsx";
import { ThemeControl } from "../ThemeControl.tsx";
import { SessionBar } from "./SessionBar.tsx";

type IconComponent = ComponentType<{ "aria-hidden": "true"; size: number }>;

type NavItem = {
  to: string;
  label: string;
  end: boolean;
  icon: IconComponent;
  permissions: readonly string[] | null;
};

const items: NavItem[] = [
  { to: "/admin", label: text("adminHome"), end: true, icon: LayoutDashboard, permissions: null },
  {
    to: "/admin/conexiones",
    label: text("connections"),
    end: false,
    icon: Database,
    permissions: [PERMISSIONS.dataSourcesManage],
  },
  {
    to: "/admin/recursos",
    label: text("resources"),
    end: false,
    icon: Table2,
    permissions: [PERMISSIONS.dataResourcesDiscover, PERMISSIONS.dataResourcesManage],
  },
  {
    to: "/admin/registros",
    label: text("records"),
    end: false,
    icon: Rows3,
    permissions: [PERMISSIONS.dataResourcesDiscover],
  },
];

const narrowQuery = "(max-width: 760px)";

export function AdminLayout() {
  const { permissions } = useAuth();
  const narrow = useMediaQuery(narrowQuery);
  const [choice, setChoice] = useState<SidebarChoice>(() => readSidebarChoice() ?? "expanded");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = !narrow && choice === "collapsed";
  const visible = items.filter(
    (item) => item.permissions === null || hasAnyPermission(permissions, item.permissions),
  );
  const menuLabel = narrow
    ? drawerOpen
      ? text("closeMenu")
      : text("openMenu")
    : collapsed
      ? text("expandSidebar")
      : text("collapseSidebar");

  return (
    <div className="shell">
      <a className="skip" href="#contenido">
        {text("skipToContent")}
      </a>
      <header className="topbar">
        <div className="brand-row">
          <IconButton
            label={menuLabel}
            aria-expanded={narrow ? drawerOpen : !collapsed}
            aria-controls="secciones"
            onClick={() => {
              if (narrow) {
                setDrawerOpen((open) => !open);
                return;
              }
              const next = collapsed ? "expanded" : "collapsed";
              writeSidebarChoice(next);
              setChoice(next);
            }}
          >
            {narrow ? (
              drawerOpen ? (
                <X aria-hidden="true" size={18} />
              ) : (
                <Menu aria-hidden="true" size={18} />
              )
            ) : collapsed ? (
              <PanelLeftOpen aria-hidden="true" size={18} />
            ) : (
              <PanelLeftClose aria-hidden="true" size={18} />
            )}
          </IconButton>
          <NavLink to="/" className="brand">
            <span className="eyebrow">{text("productName")}</span>
            <span className="brand-title">{text("appTitle")}</span>
          </NavLink>
        </div>
        <div className="header-tools">
          <ThemeControl />
          <SessionBar />
        </div>
      </header>
      <div className={collapsed ? "frame frame-collapsed" : "frame"} data-sidebar={choice}>
        {narrow && drawerOpen ? (
          <button type="button" className="drawer-backdrop" aria-label={text("closeMenu")} onClick={() => setDrawerOpen(false)} />
        ) : null}
        <nav
          id="secciones"
          className={narrow && drawerOpen ? "sidenav is-open" : "sidenav"}
          aria-label={text("mainNavigation")}
          hidden={narrow && !drawerOpen}
        >
          {visible.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                aria-label={item.label}
                onClick={() => {
                  if (narrow) {
                    setDrawerOpen(false);
                  }
                }}
              >
                <Icon aria-hidden="true" size={18} />
                <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
                <span className="tooltip" role="tooltip" aria-hidden="true">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </nav>
        <main id="contenido" className="content admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
