"use client";

import {
  Archive, Bell, BookOpen, Calculator, ChartNoAxesCombined, CircleHelp, ClipboardCheck, CreditCard, FileText,
  FolderHeart, House, Landmark, LayoutGrid, ListFilter, LogOut, Menu, PanelLeftClose,
  PanelLeftOpen, Settings, ShieldCheck, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Brand } from "../brand";
import { ThemeSwitch } from "../appearance";

export type View = "home" | "wealth" | "protection" | "legacy" | "retirement" | "family" | "familyPack" | "calculators"
  | "claims" | "documents" | "professionals" | "guide" | "reports" | "reminders" | "billing" | "settings";

const destinations: Record<View, { label: string; icon: LucideIcon }> = {
  home: { label: "Overview", icon: House },
  familyPack: { label: "Family Pack", icon: FolderHeart },
  reminders: { label: "Reminders", icon: Bell },
  wealth: { label: "My Wealth", icon: Landmark },
  protection: { label: "Protection", icon: ShieldCheck },
  legacy: { label: "Legacy", icon: BookOpen },
  calculators: { label: "Calculators", icon: Calculator },
  retirement: { label: "Retirement", icon: ChartNoAxesCombined },
  family: { label: "Family", icon: Users },
  claims: { label: "Claims Centre", icon: ClipboardCheck },
  documents: { label: "Documents", icon: Archive },
  professionals: { label: "Professionals", icon: Users },
  reports: { label: "Reports", icon: FileText },
  guide: { label: "Vitala Guide", icon: CircleHelp },
  billing: { label: "Billing", icon: CreditCard },
  settings: { label: "Settings", icon: Settings },
};

const groups: { label: string; views: View[] }[] = [
  { label: "Workspace", views: ["home", "familyPack", "reminders"] },
  { label: "Planning", views: ["wealth", "protection", "legacy", "retirement", "calculators", "family"] },
  { label: "Resources", views: ["documents", "claims", "professionals", "reports", "guide"] },
  { label: "Account", views: ["billing", "settings"] },
];

export function selectedWorkspaceView(value: string | null): View {
  return value && Object.hasOwn(destinations, value) ? value as View : "home";
}

export function WorkspaceShell({
  view, navigate, accountEmail, plan, isAdmin, workspaceSwitch, signOut, children, sample = false,
}: {
  view: View; navigate: (view: View) => void; accountEmail?: string; plan?: string;
  isAdmin?: boolean; workspaceSwitch?: ReactNode; signOut?: () => void; children: ReactNode; sample?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("vitala-sidebar") === "collapsed"); } catch {}
    const media = matchMedia("(min-width: 901px)");
    const closeOnDesktop = () => { if (media.matches) drawer.current?.close(); };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("vitala-sidebar", next ? "collapsed" : "expanded"); } catch {}
  }

  function go(view: View) {
    drawer.current?.close();
    navigate(view);
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }

  function openMenu() {
    if (drawer.current && !drawer.current.open) {
      drawer.current.showModal();
      setMenuOpen(true);
    }
  }

  function menu(label: string) {
    const visible = sample ? groups.slice(0,2) : groups;
    return <nav className="workspace-menu" aria-label={label}>{visible.map(group => <section key={group.label}>
      <p>{group.label}</p>
      {group.views.map(id => {
        const { label, icon: Icon } = destinations[id];
        return <button type="button" key={id} onClick={() => go(id)} title={label} aria-label={label}
          aria-current={view === id ? "page" : undefined}><Icon aria-hidden="true" size={19} strokeWidth={1.85} /><span>{label}</span></button>;
      })}
    </section>)}</nav>;
  }

  function footer() {
    return <div className="workspace-account">
      {accountEmail && <span title={accountEmail}>{accountEmail}</span>}
      {isAdmin && <Link href="/admin" title="Owner dashboard"><LayoutGrid size={18} aria-hidden="true" /><span>Owner dashboard</span></Link>}
      {accountEmail ? <button type="button" onClick={() => { drawer.current?.close(); signOut?.(); }} title="Sign out" aria-label="Sign out">
        <LogOut size={18} aria-hidden="true" /><span>Sign out</span></button> : <Link href="/login" title="Sign in"><LogOut size={18} aria-hidden="true" /><span>Sign in</span></Link>}
    </div>;
  }

  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const sidebarLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return <div className="workspace-shell" data-collapsed={collapsed}>
    <aside className="workspace-sidebar">
      <Brand href={sample?"/demo":"/app"} />
      {workspaceSwitch&&<div className="workspace-switch">{workspaceSwitch}</div>}
      {menu("Workspace navigation")}
      {footer()}
    </aside>
    <dialog ref={drawer} className="workspace-drawer" aria-label="All pages" onClose={() => setMenuOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) {
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX > box.right || event.clientX < box.left) event.currentTarget.close();
      } }}>
      <div className="workspace-drawer-head"><Brand href={sample?"/demo":"/app"} />
        <button type="button" className="theme-switch" aria-label="Close menu" onClick={() => drawer.current?.close()}><X size={21} aria-hidden="true" /></button>
      </div>
      {workspaceSwitch&&<div className="workspace-switch">{workspaceSwitch}</div>}
      {menu("All pages")}
      {footer()}
    </dialog>
    <div className="workspace-body">
      <header className="workspace-topbar">
        <div className="workspace-header-title">
          <button type="button" className="theme-switch desktop-toggle" onClick={toggleSidebar} aria-label={sidebarLabel} title={sidebarLabel}>
            <SidebarIcon size={21} aria-hidden="true" />
          </button>
          <button type="button" className="theme-switch mobile-toggle" aria-label="Open navigation" aria-expanded={menuOpen} onClick={openMenu}>
            <Menu size={21} aria-hidden="true" />
          </button>
          <span>{destinations[view].label}</span>
        </div>
        <div className="workspace-header-tools">
          {accountEmail && <span className="workspace-plan">{plan || "free"}</span>}
          <ThemeSwitch />
          {accountEmail ? <button type="button" className="workspace-avatar" aria-label="Account settings"
            title="Account settings" onClick={() => go("settings")}>{accountEmail.slice(0,2).toUpperCase()}</button>
            : <Link className="text-link" href={sample?"/":"/login"}>{sample?"Exit demo":"Sign in"}</Link>}
        </div>
      </header>
      <main className="content workspace-content" ref={main} tabIndex={-1}>{children}</main>
    </div>
    <nav className="workspace-bottom" aria-label="Quick navigation">
      {(["home","wealth","familyPack"] as const).map(id => {
        const { label, icon: Icon } = destinations[id];
        return <button type="button" key={id} onClick={() => go(id)} aria-current={id === view ? "page" : undefined}>
          <Icon size={20} aria-hidden="true" /><span>{label}</span></button>;
      })}
      <button type="button" onClick={openMenu} aria-expanded={menuOpen}><ListFilter size={20} aria-hidden="true" /><span>More</span></button>
    </nav>
  </div>;
}
