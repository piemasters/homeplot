import type { Metadata } from 'next';
import { HomeSummary } from '@/components/home-summary';
import { PageFrame } from '@/components/page-frame';

export const metadata: Metadata = { title: 'My Home' };

export default function MyHome() {
  return (
    <PageFrame current="my-home">
      <h1 className="text-2xl font-extrabold">My Home</h1>
      <HomeSummary />
    </PageFrame>
  );
}
