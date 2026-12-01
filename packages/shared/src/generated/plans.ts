// Generated from plans.yaml by scripts/generate.mjs. Do not edit.
export const plans = {
  "free": {
    "name": "Free",
    "tier": "free",
    "requires_account": false,
    "features": {
      "area_map": true,
      "match_engine": true,
      "map_layers": true,
      "plot_boundaries": true,
      "area_panel": true,
      "ranked_list": true,
      "near_places": 3,
      "compare_within": true,
      "starting_profiles": true,
      "shortlist": true,
      "summary_reports": true,
      "moving_plan_local": 1,
      "home_local_save": true,
      "home_dashboard": true,
      "home_relationship": true,
      "home_whats_new": true,
      "home_council_link": true,
      "areas_like_mine": true,
      "home_extra_cards": true,
      "home_trackers_local": true
    }
  },
  "find_starter": {
    "name": "Find Starter",
    "product": "find",
    "tier": "starter",
    "requires_account": true,
    "inherits": [
      "free"
    ],
    "price": {
      "monthly": 4.99,
      "yearly": 39
    },
    "passes": {
      "1": 6.99,
      "3": 13.99,
      "6": 24.99
    },
    "stripe_lookup_keys": [
      "find_starter_monthly",
      "find_starter_yearly",
      "find_starter_pass_1m",
      "find_starter_pass_3m",
      "find_starter_pass_6m"
    ],
    "features": {
      "full_reports": true,
      "price_layers": true,
      "pdf_reports": 5,
      "saved_searches": 5,
      "polygon_search": true,
      "compare_areas": 2,
      "moving_plans": 1,
      "plain_english_search": 30
    }
  },
  "find_premium": {
    "name": "Find Premium",
    "product": "find",
    "tier": "premium",
    "requires_account": true,
    "inherits": [
      "find_starter"
    ],
    "price": {
      "monthly": 9.99,
      "yearly": 79
    },
    "passes": {
      "1": 13.99,
      "3": 27.99,
      "6": 49.99
    },
    "stripe_lookup_keys": [
      "find_premium_monthly",
      "find_premium_yearly",
      "find_premium_pass_1m",
      "find_premium_pass_3m",
      "find_premium_pass_6m"
    ],
    "trial_days": 0,
    "features": {
      "planning_layer": true,
      "pdf_reports": 30,
      "saved_searches": 25,
      "search_alerts": true,
      "compare_areas": 4,
      "export_csv": true,
      "early_access": true,
      "moving_plans": 3,
      "plain_english_search": 100
    }
  },
  "home_starter": {
    "name": "My Home Starter",
    "product": "home",
    "tier": "starter",
    "requires_account": true,
    "inherits": [
      "free"
    ],
    "price": {
      "monthly": 2.99,
      "yearly": 24
    },
    "stripe_lookup_keys": [
      "home_starter_monthly",
      "home_starter_yearly"
    ],
    "features": {
      "saved_homes": 1,
      "home_value_tracker": true,
      "home_timeline": true,
      "home_digest": true,
      "home_inbox": true,
      "home_epc": true,
      "home_trackers": 10
    }
  },
  "home_premium": {
    "name": "My Home Premium",
    "product": "home",
    "tier": "premium",
    "requires_account": true,
    "inherits": [
      "home_starter"
    ],
    "price": {
      "monthly": 5.99,
      "yearly": 49
    },
    "stripe_lookup_keys": [
      "home_premium_monthly",
      "home_premium_yearly"
    ],
    "features": {
      "saved_homes": 5,
      "home_trackers": 50,
      "home_alerts": true,
      "home_watch_settings": true,
      "home_reports": 5,
      "home_export_csv": true
    }
  },
  "bundle_starter": {
    "name": "Find + My Home Starter",
    "product": "bundle",
    "tier": "starter",
    "requires_account": true,
    "inherits": [
      "find_starter",
      "home_starter"
    ],
    "price": {
      "monthly": 6.49,
      "yearly": 49
    },
    "passes": {
      "1": 8.99,
      "3": 17.99,
      "6": 32.99
    },
    "stripe_lookup_keys": [
      "bundle_starter_monthly",
      "bundle_starter_yearly",
      "bundle_starter_pass_1m",
      "bundle_starter_pass_3m",
      "bundle_starter_pass_6m"
    ],
    "features": {}
  },
  "bundle_premium": {
    "name": "Find + My Home Premium",
    "product": "bundle",
    "tier": "premium",
    "requires_account": true,
    "inherits": [
      "find_premium",
      "home_premium"
    ],
    "price": {
      "monthly": 12.99,
      "yearly": 99
    },
    "passes": {
      "1": 17.99,
      "3": 35.99,
      "6": 64.99
    },
    "stripe_lookup_keys": [
      "bundle_premium_monthly",
      "bundle_premium_yearly",
      "bundle_premium_pass_1m",
      "bundle_premium_pass_3m",
      "bundle_premium_pass_6m"
    ],
    "features": {}
  }
} as const;
