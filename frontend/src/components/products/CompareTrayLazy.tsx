'use client';

import dynamic from 'next/dynamic';

const CompareTray = dynamic(() => import('./CompareTray'), { ssr: false });

export default function CompareTrayLazy() {
  return <CompareTray />;
}
