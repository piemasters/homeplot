import type { Metadata } from 'next';
import Link from 'next/link';
import { PageFrame } from '@/components/page-frame';

export const metadata: Metadata = { title: 'Matches' };

export default function Matches() {
  return (
    <PageFrame current="matches">
      <h1 className="text-2xl font-extrabold">Matches</h1>
      <p className="mt-2">Soon you’ll say what matters to you, and the map and this list will show how well each area fits. That’s the next piece of work. For now the map shows one score, for green space.</p>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-bold text-primary underline">Back to the map</Link>
    </PageFrame>
  );
}
