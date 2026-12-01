// Stage switches (§11.3). Phase 1b grows this into the full typed settings module.
export const appStage: 'prototype' | 'launch' = process.env.NEXT_PUBLIC_APP_STAGE === 'launch' ? 'launch' : 'prototype';

export const tilesBaseUrl = (process.env.NEXT_PUBLIC_TILES_BASE_URL ?? '').replace(/\/$/, '');
