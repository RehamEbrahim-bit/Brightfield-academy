import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useState, type CSSProperties } from 'react';
import { Users, UserRound, School, Wallet, CalendarDays, ArrowUpRight, Plus, CalendarCheck, ClipboardList, CreditCard, Database, FileText, CircleHelp, BarChart3 } from 'lucide-react';
import { dashboardOptions } from '@/lib/portal-api';
import { PageFooter } from './shell';
import type { Row } from '../../../shared/schema';
export function StatusBadge({ value }: { value: string }) { return <span className={`badge-status ${['Approved','Pending','Rejected'].includes(value) ? value.toLowerCase() : ''}`}>{value}</span>; }
export function EmptyTable({ available, kind }: { available: boolean; kind: string }) { return <div className="empty-table"><FileText strokeWidth={1.5} /><strong>{available ? `No ${kind.toLowerCase()} yet` : `${kind} unavailable`}</strong><p>{available ? 'No records to display.' : 'Connect your local database to see your records.'}</p></div>; }
export function Dashboard() {
  const { data } = useSuspenseQuery(dashboardOptions);
  const [date, setDate] = useState('');
  useEffect(() => setDate(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })), []);
  const metrics = [
    { label: 'Total students', value: data.counts.student, note: 'Enrolled students', icon: Users, tone: 'primary' },
    { label: 'Total teachers', value: data.counts.teacher, note: 'Teaching faculty', icon: UserRound, tone: 'info' },
    { label: 'Total classes', value: data.counts.class, note: 'Across all grade levels', icon: School, tone: 'success' },
    { label: 'Payments received', value: data.paymentsTotal, note: 'All recorded payments', icon: Wallet, tone: 'warning' },
  ];
  const totalAdmissions = Object.values(data.admissions).reduce((sum, count) => sum + count, 0);
  const maxAttendance = Math.max(1, ...data.attendance.map(item => item.count));
  return <div className="page-content">
    <div className="page-heading"><div><h1>Dashboard</h1><p>A clear view of your school, every day.</p></div><div className="heading-actions"><div className="date-chip"><CalendarDays />{date || 'School overview'}</div></div></div>
    <div className="metric-grid">{metrics.map(metric => <div className="metric-card" key={metric.label}><div className="metric-top"><span className="metric-label">{metric.label}</span><div className={`metric-icon tone-${metric.tone}`}><metric.icon strokeWidth={1.8} /></div></div><div className="metric-value">{data.available ? String(metric.value ?? 0) : '—'}</div><div className="metric-note">{data.available ? <span className="status-dot" /> : <CircleHelp />} {data.available ? metric.note : 'Awaiting database connection'}</div></div>)}</div>
    <div className="dashboard-analytics">
      <section><div className="section-head"><div><h2>Attendance overview</h2><p>Recorded attendance by day</p></div><span className="period-chip">Last 7 recorded days</span></div>
        <div className="attendance-chart"><div className="chart-y">{[1,.75,.5,.25,0].map(value => <span key={value}>{data.available && data.attendance.length ? Math.round(maxAttendance * value) : '—'}</span>)}</div><div className="chart-grid">{[1,2,3,4,5].map(i => <div key={i} className="gridline" />)}
          {data.attendance.length ? <div className="chart-bars">{data.attendance.map(item => <div key={item.date} className="chart-bar" style={{ '--bar-height': `${item.count / maxAttendance * 100}%` } as CSSProperties} title={`${item.date}: ${item.count} records`} />)}</div> : <div className="chart-empty"><BarChart3 strokeWidth={1.4} /><p>{data.available ? 'No attendance recorded' : 'Attendance data is not available'}</p><span>{data.available ? 'Your attendance records will appear here.' : 'Awaiting your local database'}</span></div>}
          <div className="chart-x">{data.attendance.length ? data.attendance.map(item => <span key={item.date}>{item.date.slice(5)}</span>) : ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <span key={day}>{day}</span>)}</div></div></div>
      </section>
      <section className="analytics-secondary"><div className="section-head"><div><h2>Admissions summary</h2><p>Application status at a glance</p></div><Link to="/admissions" className="text-link">View all<ArrowUpRight /></Link></div><div className="admission-breakdown"><div className="admission-ring"><strong>{data.available ? totalAdmissions : '—'}</strong><span>Applications</span></div><div className="admission-legend">{['Approved','Pending','Rejected'].map(status => <div key={status} className="legend-item"><span className={`legend-dot ${status.toLowerCase()}`} /><span>{status}</span><strong>{data.available ? data.admissions[status] ?? 0 : '—'}</strong></div>)}</div></div></section>
    </div>
    <section className="quick-section"><div className="section-head"><h2>Quick actions</h2><span className="text-[10px] text-muted-foreground">Your everyday essentials</span></div><div className="quick-grid">
      <Link to="/students" search={{ create: true }} className="quick-action"><div className="metric-icon tone-primary"><Plus /></div><div><strong>Add student</strong><span>Student enrollment</span></div><ArrowUpRight className="quick-arrow" /></Link>
      <Link to="/attendance" search={{ create: true }} className="quick-action"><div className="metric-icon tone-info"><CalendarCheck /></div><div><strong>Mark attendance</strong><span>Daily records</span></div><ArrowUpRight className="quick-arrow" /></Link>
      <Link to="/payments" search={{ create: true }} className="quick-action"><div className="metric-icon tone-success"><CreditCard /></div><div><strong>Record payment</strong><span>Fee collection</span></div><ArrowUpRight className="quick-arrow" /></Link>
      <Link to="/admissions" search={{ create: true }} className="quick-action"><div className="metric-icon tone-warning"><ClipboardList /></div><div><strong>New admission</strong><span>School applications</span></div><ArrowUpRight className="quick-arrow" /></Link>
    </div></section>
    <div className="recent-grid"><section><div className="section-head"><div><h2>Recent admissions</h2><p>The latest applications to your academy</p></div><Link to="/admissions" className="text-link">View all<ArrowUpRight /></Link></div><div className="data-table-wrap"><table className="data-table"><thead><tr><th>Applicant</th><th>Applied on</th><th>Status</th></tr></thead><tbody>{data.recentAdmissions.map((row: Row) => <tr key={row['admission_id']}><td>{row['applicant_first_name']} {row['applicant_last_name']}</td><td>{row['application_date']}</td><td><StatusBadge value={String(row['status'])} /></td></tr>)}</tbody></table></div>{!data.recentAdmissions.length && <EmptyTable available={data.available} kind="Admissions" />}</section>
      <section className="recent-secondary"><div className="section-head"><div><h2>Recent payments</h2><p>Latest fee collections</p></div><Link to="/payments" className="text-link">View all<ArrowUpRight /></Link></div><div className="data-table-wrap"><table className="data-table"><thead><tr><th>Student</th><th>Amount</th><th>Date</th></tr></thead><tbody>{data.recentPayments.map(row => <tr key={row['payment_id']}><td>{row['first_name']} {row['last_name']}</td><td>{row['amount_paid']}</td><td>{row['payment_date']}</td></tr>)}</tbody></table></div>{!data.recentPayments.length && <EmptyTable available={data.available} kind="Payments" />}</section></div>
    {data.available ? <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[10px] text-muted-foreground"><span>Total fees recorded: <strong className="text-foreground">{data.feesTotal}</strong></span><span>Total payments recorded: <strong className="text-foreground">{data.paymentsTotal}</strong></span></div> : <div className="mt-5 flex items-center gap-2 text-[10px] text-muted-foreground"><Database size={13} /><span>{data.message}</span></div>}
    <PageFooter />
  </div>;
}
