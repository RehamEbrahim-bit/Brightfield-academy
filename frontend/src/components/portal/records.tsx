import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { useSearch, useNavigate } from '@tanstack/react-router';
import { Plus, Search, RefreshCw, Database, ChevronLeft, ChevronRight, Eye, Pencil, Trash2, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { api, recordsOptions } from '@/lib/portal-api';
import { getTable, type Row, type TableName } from '../../../shared/schema';
import { PageFooter } from './shell';
import { EmptyTable, StatusBadge } from './dashboard';
import { RecordForm } from './record-form';
const descriptions: Record<TableName, string> = {
  admission: 'Applications and the next chapter of student life.', student: 'Your student community, at a glance.', teacher: 'The people shaping bright futures.', class: 'Every classroom, every grade level.', subject: 'Your academy’s curriculum.', class_subject: 'Subjects and teachers assigned to each class.', attendance: 'Daily attendance across your school.', exam: 'Examinations and assessment schedules.', grade: 'Student results and exam scores.', fee: 'School fees and student accounts.', payment: 'A record of every fee payment.',
};
export const moduleSearch = (input: Record<string, unknown>): { create?: boolean } => input['create'] === true || input['create'] === 'true' ? { create: true } : {};
export function RecordModule({ name }: { name: TableName }) {
  const table = getTable(name);
  const searchParams = useSearch({ strict: false }) as { create?: boolean };
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filterField, setFilterField] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [form, setForm] = useState<{ row: Row | null } | null>(searchParams.create ? { row: null } : null);
  const [view, setView] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState('');
  const queryClient = useQueryClient();
  useEffect(() => { const timeout = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 250); return () => clearTimeout(timeout); }, [search]);
  useEffect(() => { if (searchParams.create) setForm({ row: null }); }, [searchParams.create]);
  const { data = { rows: [], total: 0, available: false }, isFetching } = useQuery({
  ...recordsOptions(name, debouncedSearch, page, filterField, filterValue),
  placeholderData: keepPreviousData,
  });
  const dependencies = useQuery({ queryKey: ['dependencies', name, deleting?.[table?.pk ?? '']], queryFn: () => api<{ dependencies: { label: string; count: number }[] }>(`/records/${name}/${deleting?.[table?.pk ?? '']}/dependencies`), enabled: !!deleting, retry: false });
  if (!table) return null;
  const filter = table.fields.find(field => field.name === filterField);
  async function closeForm() { setForm(null); if (searchParams.create) await navigate({ to: '.', search: {} }); }
  async function remove() {
    if (!deleting || !table) return;
    setDeletePending(true); setDeleteMessage('');
    try {
      // DELETE returns no body; handle it explicitly, unlike JSON record endpoints.
      const { apiBase } = await import('@/lib/portal-api');
      const response = await fetch(`${apiBase}/records/${name}/${deleting[table.pk]}`, { method: 'DELETE', signal: AbortSignal.timeout(10000) });
      if (!response.ok) { const result = await response.json(); throw new Error(result.message ?? 'The record could not be deleted.'); }
      await queryClient.invalidateQueries(); setDeleting(null); toast.success('Record deleted.');
    } catch (error) { setDeleteMessage(error instanceof Error ? error.message : 'The record could not be deleted.'); }
    finally { setDeletePending(false); }
  }
  return <div className="page-content">
    <div className="page-heading"><div><h1>{table.label}</h1><p>{descriptions[name]}</p></div><Button onClick={() => setForm({ row: null })}><Plus />New {table.singular}</Button></div>
    {!data.available && <div className="connection-notice"><Database /><div><strong>Database not connected</strong><p>{data.message}</p></div><Button variant="outline" size="sm" className="notice-action" onClick={() => void queryClient.invalidateQueries()}><RefreshCw />Retry</Button></div>}
    <div className="module-toolbar"><div className="search-control"><Search /><Input placeholder={`Search ${table.label.toLowerCase()}…`} aria-label={`Search ${table.label.toLowerCase()}`} value={search} onChange={event => setSearch(event.target.value)} /></div>
      <select className="form-select filter-select" aria-label="Filter field" value={filterField} onChange={event => { setFilterField(event.target.value); setFilterValue(''); setPage(1); }}><option value="">All records</option>{table.fields.map(field => <option value={field.name} key={field.name}>{field.label}</option>)}</select>
      {filterField && (filter?.choices ? <select className="form-select filter-select" aria-label="Filter value" value={filterValue} onChange={event => { setFilterValue(event.target.value); setPage(1); }}><option value="">All values</option>{filter.choices.map(choice => <option key={choice}>{choice}</option>)}</select> : <Input className="filter-select" aria-label="Filter value" placeholder={filter?.label} value={filterValue} onChange={event => { setFilterValue(event.target.value); setPage(1); }} />)}
      <span className="ml-auto text-[10px] text-muted-foreground">{data.available ? `${data.total} ${data.total === 1 ? 'record' : 'records'}` : 'Records unavailable'}</span><Button variant="outline" size="icon" title="Refresh table" aria-label="Refresh table" onClick={() => void queryClient.invalidateQueries({ queryKey: ['records', name] })}><RefreshCw className={isFetching ? 'animate-spin' : ''} /></Button>
    </div>
    <div className="module-table"><div className="data-table-wrap"><table className="data-table"><thead><tr><th>ID</th>{table.fields.map(field => <th key={field.name}>{field.label}</th>)}<th>Actions</th></tr></thead><tbody>{data.rows.map(row => <tr key={String(row[table.pk])}><td className="text-muted-foreground">#{row[table.pk]}</td>{table.fields.map(field => <td key={field.name}>{field.name === 'status' && row[field.name] !== null ? <StatusBadge value={String(row[field.name])} /> : field.reference ? `#${row[field.name]}` : String(row[field.name] ?? '—')}</td>)}<td><div className="row-actions"><Button variant="ghost" size="icon" title="View record" aria-label={`View record ${row[table.pk]}`} onClick={() => setView(row)}><Eye /></Button><Button variant="ghost" size="icon" title="Edit record" aria-label={`Edit record ${row[table.pk]}`} onClick={() => setForm({ row })}><Pencil /></Button><Button variant="ghost" size="icon" title="Delete record" aria-label={`Delete record ${row[table.pk]}`} onClick={() => { setDeleting(row); setDeleteMessage(''); }}><Trash2 /></Button></div></td></tr>)}</tbody></table></div>{!data.rows.length && <EmptyTable available={data.available} kind={debouncedSearch || filterValue ? 'Matching records' : table.label} />}</div>
    <div className="table-pagination"><span>{data.available && data.total ? `Showing ${(page - 1) * 10 + 1}–${Math.min(page * 10, data.total)} of ${data.total}` : 'No records to display'}</span><div className="pagination-actions"><Button variant="outline" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(previous => previous - 1)}><ChevronLeft /></Button><span>Page {page}</span><Button variant="outline" size="icon" aria-label="Next page" disabled={page * 10 >= data.total} onClick={() => setPage(previous => previous + 1)}><ChevronRight /></Button></div></div>
    <PageFooter />
    {form && <RecordForm key={String(form.row?.[table.pk] ?? 'new')} table={table} row={form.row} available={data.available} onClose={() => void closeForm()} />}
    <Dialog open={!!view} onOpenChange={open => { if (!open) setView(null); }}><DialogContent className="dialog-scroll max-w-xl"><DialogHeader><DialogTitle>{table.singular.charAt(0).toUpperCase() + table.singular.slice(1)} details</DialogTitle><DialogDescription>Record #{view?.[table.pk]}</DialogDescription></DialogHeader><dl className="detail-grid">{table.fields.map(field => <div key={field.name}><dt>{field.label}</dt><dd>{String(view?.[field.name] ?? '—')}</dd></div>)}</dl><DialogFooter><Button onClick={() => { setForm({ row: view }); setView(null); }}><Pencil />Edit record</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!deleting} onOpenChange={open => { if (!open && !deletePending) setDeleting(null); }}><DialogContent className="dialog-scroll"><DialogHeader><DialogTitle>Delete {table.singular}?</DialogTitle><DialogDescription>Record #{deleting?.[table.pk]}. This action cannot be undone.</DialogDescription></DialogHeader>
      {dependencies.isFetching ? <p className="text-xs text-muted-foreground">Checking linked records…</p> : dependencies.isError ? <p className="field-error">Related records could not be checked. Try again before deleting.</p> : dependencies.data?.dependencies.length ? <div><p className="text-xs text-destructive">This record cannot be deleted while linked records exist.</p><ul className="mt-3 space-y-2 text-xs text-muted-foreground">{dependencies.data.dependencies.map(item => <li key={item.label}>{item.label}: {item.count}</li>)}</ul></div> : <p className="text-xs text-muted-foreground">No linked records found.</p>}
      {deleteMessage && <p role="alert" className="field-error">{deleteMessage}</p>}
      <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setDeleting(null)} disabled={deletePending}>Cancel</Button><Button variant="destructive" disabled={deletePending || !dependencies.data || !!dependencies.data.dependencies.length || dependencies.isError || dependencies.isFetching} onClick={() => void remove()}>{deletePending ? <LoaderCircle className="animate-spin" /> : <Trash2 />}Delete record</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>;
}
