import { createFileRoute, ClientOnly } from '@tanstack/react-router';
import { Suspense } from 'react';
import { RecordModule, moduleSearch } from '@/components/portal/records';
import { PageLoading } from '@/components/portal/shell';
import { pageHead } from '@/lib/portal-api';
export const Route = createFileRoute('/teachers')({
  validateSearch: moduleSearch,
  head: () => pageHead('Teachers', 'Brightfield Academy teachers records, related school information, and record management.'),
  component: ModulePage,
});
function ModulePage() { return <ClientOnly fallback={<PageLoading />}><Suspense fallback={<PageLoading />}><RecordModule name="teacher" /></Suspense></ClientOnly>; }
