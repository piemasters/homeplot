// Every analytics event the app may send (§14.2). An event or property that isn't here can't be sent.
// Never add emails, names, full postcodes, coordinates or typed text. My Home events carry no location.

export interface Events {
  search_performed: { result_type: 'postcode' | 'place' | 'street'; result_count: number };
  criteria_changed: { changed: string[]; weights: Record<string, number>; filters_active: string[]; compare_within: 'england' | 'region'; pins_count: number };
  results_list_opened: { scope: 'view' | 'near_place'; result_count: number };
  area_opened: { source: 'map' | 'list' | 'search'; oa_code: string; level?: 'oa' | 'lsoa' | 'msoa'; match_pct?: number; rank?: number };
  why_colour_opened: { oa_code: string };
  compare_within_toggled: { to: 'england' | 'region' };
  pin_added: { pins_count: number; max_km: number };
  plot_selected: { area_m2_band: string };
  report_viewed: { kind: 'street' | 'property'; entry: 'panel' | 'list' | 'search' };
  report_tab_opened: { kind: 'area' | 'street' | 'property'; tab: string; entry: 'tab_bar' | 'at_a_glance' | 'key_figure' };
  pdf_downloaded: { kind: string; mode: 'browser' | 'worker' };
  methodology_viewed: { section: string };
  pricing_viewed: { source: string };
  upgrade_prompt_shown: { feature_id: string; reason: 'not_signed_in' | 'plan' | 'quota' };
  preview_opened: { feature_id: string; source: string };
  interest_registered: { items: string[]; source: 'pricing' | 'locked_report' | 'locked_layer' | 'my_home' | 'compare' };
  profile_chosen: { profile_id: string };
  shortlist_changed: { action: 'added' | 'removed'; oa_code: string; count: number };
  layer_toggled: { layer_id: string; on: boolean; active_count: number };
  data_issue_reported: { metric_id: string };
  home_saved: { storage: 'browser' | 'account'; entry: 'plot' | 'report' | 'search' };
  home_dashboard_viewed: { card_count: number; storage: 'browser' | 'account' };
  home_card_opened: { card: string };
  home_value_viewed: { shown: boolean; reason?: string };
  home_watch_changed: { digest: 'on' | 'off'; alert_types: string[]; radius_band: string };
  home_report_downloaded: { mode: 'browser' | 'worker' };
  areas_like_mine_opened: { weights_set: number; price_filter: boolean };
  council_planning_link_clicked: Record<string, never>;
  home_whats_new_seen: { new_count: number };
  notification_opened: { channel: 'in_app' | 'email' | 'push'; kind: string };
  tracker_added: { type: string; source: 'user' | 'epc' | 'move'; storage: 'browser' | 'account' };
  tracker_done: { type: string; repeat: 'none' | 'monthly' | 'yearly' };
  moving_plan_created: { template: 'buying' | 'selling' | 'renting'; linked: boolean; entry: 'report' | 'area_panel' | 'menu'; storage: 'browser' | 'account' };
  moving_task_done: { stage: string; custom: boolean };
  moving_plan_completed: { template: 'buying' | 'selling' | 'renting'; handed_over: boolean };
  home_epc_viewed: { found: boolean };
  signed_in: { method: 'email_code' | 'google' | 'apple' };
  checkout_started: { plan_id: string; interval: string };
  subscription_started: { plan_id: string; interval: string };
}

export type EventName = keyof Events;

type PropertyList = { [E in EventName]: Record<keyof Events[E], true> };

/** The allowed property names of each event. The type makes sure this list matches the one above. */
export const EVENT_PROPERTIES: PropertyList = {
  search_performed: { result_type: true, result_count: true },
  criteria_changed: { changed: true, weights: true, filters_active: true, compare_within: true, pins_count: true },
  results_list_opened: { scope: true, result_count: true },
  area_opened: { source: true, oa_code: true, level: true, match_pct: true, rank: true },
  why_colour_opened: { oa_code: true },
  compare_within_toggled: { to: true },
  pin_added: { pins_count: true, max_km: true },
  plot_selected: { area_m2_band: true },
  report_viewed: { kind: true, entry: true },
  report_tab_opened: { kind: true, tab: true, entry: true },
  pdf_downloaded: { kind: true, mode: true },
  methodology_viewed: { section: true },
  pricing_viewed: { source: true },
  upgrade_prompt_shown: { feature_id: true, reason: true },
  preview_opened: { feature_id: true, source: true },
  interest_registered: { items: true, source: true },
  profile_chosen: { profile_id: true },
  shortlist_changed: { action: true, oa_code: true, count: true },
  layer_toggled: { layer_id: true, on: true, active_count: true },
  data_issue_reported: { metric_id: true },
  home_saved: { storage: true, entry: true },
  home_dashboard_viewed: { card_count: true, storage: true },
  home_card_opened: { card: true },
  home_value_viewed: { shown: true, reason: true },
  home_watch_changed: { digest: true, alert_types: true, radius_band: true },
  home_report_downloaded: { mode: true },
  areas_like_mine_opened: { weights_set: true, price_filter: true },
  council_planning_link_clicked: {},
  home_whats_new_seen: { new_count: true },
  notification_opened: { channel: true, kind: true },
  tracker_added: { type: true, source: true, storage: true },
  tracker_done: { type: true, repeat: true },
  moving_plan_created: { template: true, linked: true, entry: true, storage: true },
  moving_task_done: { stage: true, custom: true },
  moving_plan_completed: { template: true, handed_over: true },
  home_epc_viewed: { found: true },
  signed_in: { method: true },
  checkout_started: { plan_id: true, interval: true },
  subscription_started: { plan_id: true, interval: true },
};

/** Only the listed properties, even if something extra reaches here at run time. */
export function cleanProperties<E extends EventName>(event: E, properties: Events[E]): Record<string, unknown> {
  const allowed = EVENT_PROPERTIES[event] as Record<string, true>;
  return Object.fromEntries(Object.entries(properties as Record<string, unknown>).filter(([key]) => Object.hasOwn(allowed, key)));
}
