import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { LoaderCircle, Save, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { api, ApiError, lookupOptions } from '@/lib/portal-api';
import { displayLabel, getTable, validateRecord, ValidationError, type Field, type Row, type Table } from '../../../shared/schema';
function ReferenceField({ field, value, onChange, error }: { field: Field; value: string; onChange: (value: string) => void; error: string | undefined }) {
  const [search, setSearch] = useState('');
  const reference = field.reference ? getTable(field.reference) : undefined;
  const { data: rows = [], isFetching, isError } = useQuery({ ...lookupOptions(field.reference ?? 'class', search), enabled: !!reference });
  if (!reference) return null;
  const selectedExists = rows.some(row => String(row[reference.pk]) === value);
  return <><div className="search-control w-full"><Search /><Input className="lookup-search" placeholder={`Find ${reference.singular}…`} aria-label={`Search ${reference.label.toLowerCase()}`} value={search} onChange={event => setSearch(event.target.value)} /></div>
    <select id={field.name} className="form-select" value={value} onChange={event => onChange(event.target.value)} required={field.required} aria-invalid={!!error}>
      <option value="">{isFetching ? 'Loading…' : `Select ${reference.singular}`}</option>
      {value && !selectedExists && <option value={value}>Selected {reference.singular} #{value}</option>}
      {rows.map(row => <option key={String(row[reference.pk])} value={String(row[reference.pk])}>{displayLabel(reference, row)}</option>)}
    </select>{isError && <p className="field-error">Related records could not be loaded.</p>}</>;
}
export function RecordForm({ table, row, available, onClose }: { table: Table; row: Row | null; available: boolean; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(table.fields.map(field => [field.name, row?.[field.name] === null ? '' : String(row?.[field.name] ?? field.default ?? '')])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  async function submit(event: FormEvent) {
    event.preventDefault(); setErrors({}); setMessage('');
    try {
      const input = Object.fromEntries(table.fields.map(field => [field.name, !field.required && values[field.name] === '' ? null : values[field.name]]));
      const payload = validateRecord(table, input);
      if (!available) { setMessage('Your local database must be connected before saving.'); return; }
      setSaving(true);
      await api(`/records/${table.name}${row ? `/${row[table.pk]}` : ''}`, { method: row ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      await queryClient.invalidateQueries();
      toast.success(`${table.singular.charAt(0).toUpperCase() + table.singular.slice(1)} ${row ? 'updated' : 'created'}.`);
      onClose();
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else if (error instanceof ApiError) { setErrors(error.fields); setMessage(error.message); }
      else setMessage('The record could not be saved. Try again.');
    } finally { setSaving(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}><DialogContent className="dialog-scroll max-w-xl" onInteractOutside={event => { if (saving) event.preventDefault(); }}><DialogHeader><DialogTitle>{row ? 'Edit' : 'New'} {table.singular}</DialogTitle><DialogDescription>{row ? `Record #${row[table.pk]}` : table.label}</DialogDescription></DialogHeader>
    <form onSubmit={event => void submit(event)} className="space-y-6"><div className="form-grid">{table.fields.map(field => <div key={field.name} className={`form-field ${field.type === 'textarea' || field.reference ? 'full-width' : ''}`}>
      <label htmlFor={field.name}>{field.label}{field.required && <span className="required-star">*</span>}</label>
      {field.reference ? <ReferenceField field={field} value={values[field.name] ?? ''} onChange={value => setValues(previous => ({ ...previous, [field.name]: value }))} error={errors[field.name]} /> : field.type === 'enum' ? <select id={field.name} className="form-select" value={values[field.name]} required={field.required} onChange={event => setValues(previous => ({ ...previous, [field.name]: event.target.value }))}><option value="">Select {field.label.toLowerCase()}</option>{field.choices?.map(choice => <option key={choice}>{choice}</option>)}</select> : field.type === 'textarea' ? <textarea id={field.name} rows={3} className="rounded-md border border-input bg-background p-3 focus:outline-primary" value={values[field.name]} onChange={event => setValues(previous => ({ ...previous, [field.name]: event.target.value }))} /> : <Input id={field.name} type={field.type === 'date' ? 'date' : 'text'} inputMode={field.type === 'decimal' ? 'decimal' : field.type === 'integer' ? 'numeric' : 'text'} min={field.type === 'date' ? '1000-01-01' : undefined} max={field.type === 'date' ? '9999-12-31' : undefined} maxLength={field.maxLength} required={field.required} value={values[field.name]} aria-invalid={!!errors[field.name]} onChange={event => setValues(previous => ({ ...previous, [field.name]: event.target.value }))} />}
      {errors[field.name] && <p role="alert" className="field-error">{errors[field.name]}</p>}
    </div>)}</div>
    {!available && <p className="text-xs leading-relaxed text-muted-foreground">Your local database is not connected. Records cannot be saved yet.</p>}
    {message && <p role="alert" className="field-error">{message}</p>}
    <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving || !available}>{saving ? <LoaderCircle className="animate-spin" /> : <Save />} {row ? 'Save changes' : 'Create record'}</Button></DialogFooter>
    </form></DialogContent></Dialog>;
}
