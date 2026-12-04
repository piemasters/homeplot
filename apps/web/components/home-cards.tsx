import { metrics } from '@app/shared';

// The home dashboard's cards (§6.5). Their figures arrive in the next steps, so each one says what it will show and that it is coming soon.
// The order comes from `metrics.yaml`; a relationship setting (which changes the order) is a later step, so the owner's order is used.
type CardId = (typeof metrics.home.cards.owner)[number];

const CARDS: Record<CardId, { title: string; will: string; basis: string }> = {
  sales: {
    title: 'Recent sales nearby',
    will: 'What homes close by have sold for: date, price, type and street.',
    basis: 'From HM Land Registry sales within a short walk. Summary figures will say how many sales they are based on.',
  },
  price_trend: {
    title: 'Local price trend',
    will: 'How house prices in your council area have moved, for your type of home.',
    basis: 'From the UK House Price Index. The latest months are marked provisional.',
  },
  crime_trend: {
    title: 'Recorded crime',
    will: 'Whether recorded crime in your area is higher, lower or about the same as the year before.',
    basis: 'From police.uk recorded crime. Shown only when there’s enough to compare fairly.',
  },
  schools: {
    title: 'Schools nearby',
    will: 'Nearby schools with their latest inspection and the date.',
    basis: 'From Ofsted and the Department for Education.',
  },
  designations: {
    title: 'Flood risk and conservation',
    will: 'Whether your home is in a flood zone, at risk of surface water flooding, or in a conservation area.',
    basis: 'From the Environment Agency and Historic England.',
  },
};

/** The home dashboard's cards, in order. */
export function HomeCards() {
  return (
    <ul aria-label="What’s around your home" className="mt-4 flex flex-col gap-3">
      {metrics.home.cards.owner.map((id) => (
        <Card key={id} title={CARDS[id].title} will={CARDS[id].will} basis={CARDS[id].basis} />
      ))}
      <Card title="Council planning" will="A link to your council’s planning search, to see applications near you." basis="From your council’s own website." />
    </ul>
  );
}

function Card({ title, will, basis }: { title: string; will: string; basis: string }) {
  return (
    <li>
      <section aria-label={title} className="rounded-lg border border-border p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-extrabold">{title}</h2>
          <span className="flex-none rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">Coming soon</span>
        </div>
        <p className="mt-1 text-sm">{will}</p>
        <p className="mt-1 text-sm text-muted-foreground">{basis}</p>
      </section>
    </li>
  );
}
