'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { DesignCompare } from '@/components/visualizer/designs/design-list';
import { MAX_COMPARE } from '@/domain/designs';

function Compare() {
  const sp = useSearchParams();
  const ids = [...new Set((sp.get('ids') ?? '').split(',').filter(Boolean))].slice(0, MAX_COMPARE);
  return <DesignCompare ids={ids} />;
}

export default function Page() {
  return (
    <Suspense>
      <Compare />
    </Suspense>
  );
}
