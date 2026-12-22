import {
  Database,
  Layers,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Rows3,
  Map,
  Server,
  Shield,
  Table2,
  Users,
  X,
} from "lucide-react";
import { useState, type ComponentType } from "react";
import { NavLink, Outlet } from "react-router";
import { text } from "../../i18n/messages.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../../features/auth/permissions.ts";
import { useMediaQuery } from "../../preferences/media.ts";
import { readSidebarChoice, writeSidebarChoice, type SidebarChoice } from "../../preferences/storage.ts";
import { IconButton } from "../IconButton.tsx";
import { ThemeControl } from "../ThemeControl.tsx";
import { ToastProvider } from "../ToastProvider.tsx";
import { useTooltip } from "../use-tooltip.tsx";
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
    to: "/admin/datasets",
    label: text("datasets"),
    end: false,
    icon: Layers,
    permissions: [PERMISSIONS.datasetsManage],
  },
  {
    to: "/admin/registros",
    label: text("records"),
    end: false,
    icon: Rows3,
    permissions: [PERMISSIONS.dataResourcesDiscover],
  },
  {
    to: "/admin/usuarios",
    label: text("users"),
    end: false,
    icon: Users,
    permissions: [PERMISSIONS.usersManage],
  },
  {
    to: "/admin/perfiles",
    label: text("profiles"),
    end: false,
    icon: Shield,
    permissions: [PERMISSIONS.profilesManage],
  },
  {
    to: "/admin/geoserver",
    label: text("geoserver"),
    end: false,
    icon: Server,
    permissions: [PERMISSIONS.geoserverManage],
  },
  {
    to: "/admin/publicaciones",
    label: text("publications"),
    end: false,
    icon: Map,
    permissions: [PERMISSIONS.publicationsManage],
  },
];

const narrowQuery = "(max-width: 760px)";

function SideLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const tip = useTooltip<HTMLAnchorElement>(item.label);
  const Icon = item.icon;
  return (
    <>
      <NavLink
        ref={collapsed ? tip.ref : undefined}
        to={item.to}
        end={item.end}
        className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
        aria-label={item.label}
        onClick={onNavigate}
        onPointerDown={collapsed ? tip.onPointerDown : undefined}
        onMouseEnter={collapsed ? tip.onMouseEnter : undefined}
        onMouseLeave={collapsed ? tip.onMouseLeave : undefined}
        onFocus={collapsed ? tip.onFocus : undefined}
        onBlur={collapsed ? tip.onBlur : undefined}
      >
        <Icon aria-hidden="true" size={18} />
        <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
      </NavLink>
      {collapsed ? tip.tooltip : null}
    </>
  );
}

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
    <ToastProvider>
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
          {visible.map((item) => (
            <SideLink
              key={item.to}
              item={item}
              collapsed={collapsed}
              onNavigate={() => {
                if (narrow) {
                  setDrawerOpen(false);
                }
              }}
            />
          ))}
        </nav>
        <main id="contenido" className="content admin-content">
          <Outlet />
        </main>
      </div>
    </div>
    </ToastProvider>
  );
}
