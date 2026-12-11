import { createFileRoute, ClientOnly } from '@tanstack/react-router';
import { Suspense } from 'react';
import { RecordModule, moduleSearch } from '@/components/portal/records';
import { PageLoading } from '@/components/portal/shell';
import { pageHead } from '@/lib/portal-api';
export const Route = createFileRoute('/class-subjects')({
  validateSearch: moduleSearch,
  head: () => pageHead('Class Subjects', 'Brightfield Academy class subjects records, related school information, and record management.'),
  component: ModulePage,
});
function ModulePage() { return <ClientOnly fallback={<PageLoading />}><Suspense fallback={<PageLoading />}><RecordModule name="class_subject" /></Suspense></ClientOnly>; }
