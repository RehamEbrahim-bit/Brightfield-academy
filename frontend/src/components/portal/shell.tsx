import { Link, useRouterState, useHydrated } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { GraduationCap, LayoutDashboard, ClipboardList, Users, UserRound, School, BookOpen, Layers, CalendarCheck, FileText, Award, Wallet, CreditCard, ChevronRight, Menu, X, Settings2, RefreshCw, Building2, Database, LoaderCircle, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogHeader } from '@/components/ui/dialog';
import { api, apiBase, dashboardOptions, disconnected, logout } from '@/lib/portal-api';
export const navigation = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, group: '' },
  { label: 'Admissions', path: '/admissions', icon: ClipboardList, group: 'School management' },
  { label: 'Students', path: '/students', icon: Users, group: '' },
  { label: 'Teachers', path: '/teachers', icon: UserRound, group: '' },
  { label: 'Classes', path: '/classes', icon: School, group: '' },
  { label: 'Subjects', path: '/subjects', icon: BookOpen, group: 'Academics' },
  { label: 'Class Subjects', path: '/class-subjects', icon: Layers, group: '' },
  { label: 'Attendance', path: '/attendance', icon: CalendarCheck, group: '' },
  { label: 'Exams', path: '/exams', icon: FileText, group: '' },
  { label: 'Grades', path: '/grades', icon: Award, group: '' },
  { label: 'Fees', path: '/fees', icon: Wallet, group: 'Finance' },
  { label: 'Payments', path: '/payments', icon: CreditCard, group: '' },
] as const;
export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const title = navigation.find(item => item.path === pathname)?.label ?? 'Portal';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const hydrated = useHydrated();
  const queryClient = useQueryClient();
  const connection = useQuery({ ...dashboardOptions, enabled: hydrated });
  const available = connection.data?.available ?? false;
  async function checkConnection() {
    setTesting(true);
    try { const result = await api<{ connected: boolean; message: string }>('/health'); setTestMessage(result.message); await queryClient.invalidateQueries(); }
    catch (error) { setTestMessage(error instanceof Error ? error.message : disconnected); }
    finally { setTesting(false); }
  }
  return <div className="portal-shell">
    {mobileOpen && <div className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Main navigation">
      <Link to="/" className="brand" onClick={() => setMobileOpen(false)}>
        <div className="brand-mark"><GraduationCap size={25} strokeWidth={1.6} /></div>
        <div><div className="brand-name">Brightfield</div><div className="brand-subtitle">Academy Portal</div></div>
      </Link>
      <nav className="sidebar-nav">{navigation.map(item => <div key={item.path}>
        {item.group && <div className="nav-label">{item.group}</div>}
        <Link to={item.path} className={`nav-link ${pathname === item.path ? 'active' : ''}`} aria-current={pathname === item.path ? 'page' : undefined} onClick={() => setMobileOpen(false)}><item.icon strokeWidth={1.7} />{item.label}</Link>
      </div>)}</nav>
      <div className="sidebar-bottom"><div className="workspace-icon"><Building2 size={17} /></div><div><div className="workspace-title">Brightfield Academy</div><div className="workspace-subtitle">School workspace</div></div></div>
    </aside>
    <main className="portal-main">
      <header className="topbar">
        <div className="flex items-center gap-2"><Button variant="ghost" size="icon" className="mobile-toggle" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X /> : <Menu />}</Button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={12} /><strong>{title}</strong></div></div>
        <div className="topbar-end">
          <Button variant="ghost" size="sm" onClick={() => setConnectionOpen(true)} aria-label="Database connection"><span className={`status-pill ${available ? 'connected' : ''}`}><span className="status-dot" />{available ? 'MySQL connected' : 'Not connected'}</span></Button>
          <div className="topbar-divider" />
          <Button variant="ghost" size="icon" aria-label="Refresh records" title="Refresh records" onClick={() => void queryClient.invalidateQueries()}><RefreshCw className={connection.isFetching ? 'animate-spin' : ''} /></Button>
          <Button variant="ghost" size="icon" aria-label="Connection settings" title="Connection settings" onClick={() => setConnectionOpen(true)}><Settings2 /></Button>
          <Button variant="ghost" size="sm" onClick={logout} aria-label="Sign out"><LogOut size={15} />Sign out</Button><div className="avatar-mark" title="Brightfield Academy">BA</div>
        </div>
      </header>
      {children}
    </main>
    <Dialog open={connectionOpen} onOpenChange={setConnectionOpen}><DialogContent className="dialog-scroll"><DialogHeader><DialogTitle className="flex items-center gap-2"><Database size={20} /> Database connection</DialogTitle><DialogDescription>Your existing XAMPP MySQL database</DialogDescription></DialogHeader>
      <dl className="detail-grid"><div><dt>Status</dt><dd>{available ? 'Connected — data read successfully' : 'Not connected'}</dd></div><div><dt>Database</dt><dd>school_management</dd></div><div className="col-span-full"><dt>Local API address</dt><dd>{apiBase || 'Not configured'}</dd></div></dl>
      <p className="text-xs leading-relaxed text-muted-foreground">{apiBase ? 'Start XAMPP MySQL and the local school API, then test the connection.' : 'Run the downloaded project locally with its API address configured. Your database has not been accessed or changed.'}</p>
      {testMessage && <p role="status" className="text-xs leading-relaxed text-muted-foreground">{testMessage}</p>}
      <Button onClick={() => void checkConnection()} disabled={testing}>{testing ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}Test connection</Button>
    </DialogContent></Dialog>
  </div>;
}
export function PageFooter() { return <footer className="page-footer"><span>Brightfield Academy Portal</span><span>School management · All records in one place</span></footer>; }
export function PageLoading() { return <div className="page-content" aria-label="Loading page"><div className="h-9 w-48 animate-pulse rounded-md bg-muted" /><div className="metric-grid mt-8">{[1,2,3,4].map(i => <div key={i} className="h-36 animate-pulse rounded-lg bg-muted" />)}</div></div>; }
