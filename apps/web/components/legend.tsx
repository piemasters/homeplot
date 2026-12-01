import { bands, metrics } from '@app/shared';

export function Legend() {
  return (
    <div className="rounded-2xl bg-white px-3 py-2 shadow-lg">
      <p className="mb-1 text-[11px] font-bold">{metrics.metrics.greenspace.label} score · darker is more</p>
      <ul className="flex gap-0.5">
        {bands().map((band, i) => (
          <li
            key={band.label}
            className="flex h-6 w-12 items-center justify-center rounded border border-black/10 text-[11px] font-bold"
            style={{ background: band.colour, color: i >= 3 ? '#ffffff' : '#1f2421' }}
          >
            {band.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
