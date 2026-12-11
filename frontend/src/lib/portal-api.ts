import { queryOptions } from '@tanstack/react-query';
import type { Row, TableName } from '../../shared/schema';
export interface RecordList { rows: Row[]; total: number; available: boolean; message?: string }
export interface DashboardData { available: boolean; message?: string; counts: Partial<Record<TableName, number>>; admissions: Record<string, number>; recentAdmissions: Row[]; recentPayments: Row[]; feesTotal: string; paymentsTotal: string; attendance: { date: string; count: number }[] }
export const apiBase = String(import.meta.env['VITE_API_BASE_URL'] ?? '').replace(/\/$/, '');
export const authTokenKey = 'brightfield_access_token';
export function logout() { if (typeof window !== 'undefined') { window.sessionStorage.removeItem(authTokenKey); window.dispatchEvent(new Event('brightfield-auth-expired')); } }
export async function login(username: string, password: string): Promise<void> {
  if (!apiBase) throw new ApiError(disconnected);
  const response = await fetch(`${apiBase}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
  const body = await response.json();
  if (!response.ok || !body.token) throw new ApiError(body.message ?? 'Sign in failed.');
  window.sessionStorage.setItem(authTokenKey, body.token);
}
export const disconnected = 'Your local MySQL database is not connected.';
export class ApiError extends Error { constructor(message: string, public fields: Record<string, string> = {}) { super(message); } }
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (!apiBase) throw new ApiError(disconnected);
  try {
    const token = typeof window !== 'undefined' ? window.sessionStorage.getItem(authTokenKey) : null;
    const response = await fetch(`${apiBase}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers }, signal: AbortSignal.timeout(10000) });
    const body = await response.json();
    if (!response.ok) { if (response.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('brightfield-auth-expired')); throw new ApiError(body.message ?? 'The request could not be completed.', body.errors ?? {}); }
    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('The local school API is unavailable. Check that the API and XAMPP MySQL are running.');
  }
}
export function recordsOptions(table: TableName, search = '', page = 1, filterField = '', filterValue = '') {
  return queryOptions({ queryKey: ['records', table, search, page, filterField, filterValue], queryFn: async (): Promise<RecordList> => {
    try { return { ...await api<RecordList>(`/records/${table}?${new URLSearchParams({ search, page: String(page), limit: '10', filterField, filterValue })}`), available: true }; }
    catch (error) { return { rows: [], total: 0, available: false, message: error instanceof Error ? error.message : disconnected }; }
  }, staleTime: 15000 });
}
export function lookupOptions(table: TableName, search = '') {
  return queryOptions({ queryKey: ['lookup', table, search], queryFn: async (): Promise<Row[]> => {
    if (!apiBase) return [];
    return (await api<RecordList>(`/records/${table}?${new URLSearchParams({ search, page: '1', limit: '50' })}`)).rows;
  }, retry: false });
}
export const dashboardOptions = queryOptions({ queryKey: ['dashboard'], queryFn: async (): Promise<DashboardData> => {
  try { return { ...await api<DashboardData>('/dashboard'), available: true }; }
  catch (error) { return { available: false, message: error instanceof Error ? error.message : disconnected, counts: {}, admissions: {}, recentAdmissions: [], recentPayments: [], feesTotal: '0.00', paymentsTotal: '0.00', attendance: [] }; }
}, staleTime: 15000 });
export function pageHead(title: string, description: string) {
  return { meta: [{ title: `${title} | Brightfield Academy Portal` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} | Brightfield Academy Portal` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] };
}
