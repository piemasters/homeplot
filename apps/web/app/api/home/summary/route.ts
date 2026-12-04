import { isOutputAreaCode, metrics } from '@app/shared';
import { summariseCrime, summariseSales, summariseTrend, type CrimeRow, type HomeSummary, type HpiRow, type SaleRow } from '@app/shared/home-summary';
import { db } from '@/lib/db';

// The home dashboard's figures for an Output Area (§7). Called with an area code, never an address, so a saved home's address
// stays on the device and the answer is the same for everyone in the area: it can be cached by the CDN. Free, public data.
export const dynamic = 'force-dynamic';

const CACHE = 'public, s-maxage=3600, stale-while-revalidate=86400';

const day = (value: Date | string): string => (value instanceof Date ? value.toISOString() : value).slice(0, 10);

export async function GET(request: Request) {
  const oa = new URL(request.url).searchParams.get('oa') ?? '';
  if (!isOutputAreaCode(oa)) return Response.json({ error: 'bad_oa' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  try {
    const sql = db();
    const [area] = await sql<{ lad_code: string; lng: number; lat: number }[]>`
      select lad_code, extensions.st_x(pop_centroid) as lng, extensions.st_y(pop_centroid) as lat
      from public.output_areas where oa_code = ${oa}`;
    if (!area) return Response.json({ error: 'unknown_area' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=3600' } });
    const [version] = await sql<{ id: number }[]>`select id from public.data_versions where is_current`;
    if (!version) return Response.json({ error: 'no_data' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

    const centre = sql`extensions.st_setsrid(extensions.st_makepoint(${area.lng}, ${area.lat}), 4326)`;
    // The box first (it uses the spatial index), then the exact distance in metres.
    const degrees = (metrics.home.sales_radius_m / 111_000) * 2;
    const [sales, hpi, crime, [council]] = await Promise.all([
      sql<{ price: number; transfer_date: Date; property_type: SaleRow['type']; street: string | null }[]>`
        select price, transfer_date, property_type, street
        from public.property_sales
        where geom && extensions.st_expand(${centre}, ${degrees})
          and extensions.st_dwithin(geom::extensions.geography, ${centre}::extensions.geography, ${metrics.home.sales_radius_m})
          and transfer_date >= (select max(transfer_date) from public.property_sales) - make_interval(months => ${metrics.prices.window_months})`,
      sql<{ month: Date; property_type: HpiRow['type']; average_price: number; provisional: boolean }[]>`
        select month, property_type, average_price, provisional
        from public.uk_hpi
        where data_version_id = ${version.id} and area_code = ${area.lad_code}
          and month >= (select max(month) from public.uk_hpi where data_version_id = ${version.id} and area_code = ${area.lad_code}) - interval '60 months'`,
      sql<{ level: CrimeRow['level']; crimes_recent: number | null; crimes_before: number | null; residents: number | null; rate_recent: number | null; rate_before: number | null; gaps: boolean | null; types: CrimeRow['types']; monthly: CrimeRow['monthly']; lad_rate: number | null; england_rate: number | null; outcomes: CrimeRow['outcomes'] }[]>`
        select level, crimes_recent, crimes_before, residents, rate_recent, rate_before, gaps, types, monthly, lad_rate, england_rate, outcomes
        from public.crime_trend where data_version_id = ${version.id} and oa_code = ${oa}`,
      // Whether any area in the council area has a trend: if none does, the police force there supplies no data.
      sql<{ has_data: boolean }[]>`
        select exists (
          select 1 from public.crime_trend t join public.output_areas o using (oa_code)
          where t.data_version_id = ${version.id} and o.lad_code = ${area.lad_code} and t.level is not null
        ) as has_data`,
    ]);

    const body: HomeSummary = {
      dataVersion: version.id,
      oa,
      sales: summariseSales(sales.map((row) => ({ price: row.price, date: day(row.transfer_date), type: row.property_type, street: row.street }))),
      trend: summariseTrend(area.lad_code, hpi.map((row) => ({ month: day(row.month), type: row.property_type, averagePrice: row.average_price, provisional: row.provisional }))),
      crime: summariseCrime(crime[0] && {
        level: crime[0].level, crimesRecent: crime[0].crimes_recent, crimesBefore: crime[0].crimes_before, residents: crime[0].residents,
        rateRecent: crime[0].rate_recent, rateBefore: crime[0].rate_before, gaps: crime[0].gaps, types: crime[0].types,
        monthly: crime[0].monthly, ladRate: crime[0].lad_rate, englandRate: crime[0].england_rate, outcomes: crime[0].outcomes,
      }, council?.has_data ?? true),
    };
    return Response.json(body, { headers: { 'Cache-Control': CACHE } });
  } catch (error) {
    // The message only: it never holds the area or anything about a visitor.
    console.error('home summary failed:', error instanceof Error ? error.message : 'unknown error');
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
