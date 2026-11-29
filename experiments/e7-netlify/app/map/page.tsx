import Map from './map';

// E3 on the deployed site: read the test file straight from R2.
export default function Page() {
  const base = process.env.NEXT_PUBLIC_TILES_BASE_URL;
  if (!base) return <p id="status">NEXT_PUBLIC_TILES_BASE_URL is not set.</p>;
  return <Map url={`${base.replace(/\/$/, '')}/experiments/e3/oa.pmtiles`} />;
}
