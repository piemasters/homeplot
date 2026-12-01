# WhereRoost

> WhereRoost is a working name.

A mobile-first map for finding where to live in England, built on openly licensed data.

**Status:** work in progress. Nothing is ready to use yet.

- [Blueprint](docs/blueprint/README.md): what is being built, and how
- [Progress](PROGRESS.md): what is done so far
- [Features by plan](docs/features.md): generated from the registry
- [Service setup](docs/ops/service-setup.md): how every outside service is configured, and how to rebuild it

## Licence

All rights reserved. See [LICENSE](LICENSE).

## Running it

Needs Node 24, pnpm, and for the data pipeline uv, tippecanoe and pmtiles. Copy `.env.local.example` to `.env.local` and fill it in.

```sh
pnpm install
pnpm dev                       # the map, at http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test
pnpm e2e                       # browser tests, with a made-up test map

cd etl
uv run python download.py      # fetch the sources in sources.yaml
uv run python run.py           # build, score, tile and check (changes nothing online)
uv run python run.py --publish # also load the database and upload the map file
uv run pytest
```

## Accounts

Sign-in is by an emailed code, and by invitation while this is a preview. To invite someone, add a user in the Supabase dashboard (**Authentication → Users → Add user → Create new user**, with **Auto Confirm User** ticked and a long random password that isn't kept). They then sign in at `/sign-in`. The sending and sign-up settings are listed in [§17](docs/blueprint/17-service-accounts.md).

