'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ApplicationsQueue } from '@/components/admin/applications-table';

function Q() {
  return <ApplicationsQueue kind="initial" initialRole={useSearchParams().get('role') ?? undefined} />;
}
export default function Page() {
  return (
    <Suspense>
      <Q />
    </Suspense>
  );
}
