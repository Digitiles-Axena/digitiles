'use client';
import { use } from 'react';
import { ProjectDetail } from '@/components/projects/project-view';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ProjectDetail id={id} base="/account/projects" canEditMilestones={false} />;
}
