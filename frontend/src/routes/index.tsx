import { createFileRoute, ClientOnly } from '@tanstack/react-router';
import { Suspense } from 'react';
import { Dashboard } from '@/components/portal/dashboard';
import { PageLoading } from '@/components/portal/shell';
import { pageHead } from '@/lib/portal-api';
export const Route = createFileRoute('/')({
  head: () => pageHead('Dashboard', 'Brightfield Academy overview of students, teachers, classes, attendance, admissions, and school payments.'),
  component: Index,
});
function Index() { return <ClientOnly fallback={<PageLoading />}><Suspense fallback={<PageLoading />}><Dashboard /></Suspense></ClientOnly>; }
