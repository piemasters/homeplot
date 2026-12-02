import type { Metadata } from 'next';
import Link from 'next/link';
import { PageFrame } from '@/components/page-frame';

export const metadata: Metadata = { title: 'My Home' };

export default function MyHome() {
  return (
    <PageFrame current="my-home">
      <h1 className="text-2xl font-extrabold">My Home</h1>
      <p className="mt-2">This will show what’s going on around your home: recent sales, prices, crime and schools. It’s coming in a later step.</p>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-bold text-primary underline">Back to the map</Link>
    </PageFrame>
  );
}
