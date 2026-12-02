// Generated from metrics.yaml by scripts/generate.mjs. Do not edit.
export const metrics = {
  "legend": {
    "bands": [
      0,
      35,
      50,
      65,
      80
    ],
    "palettes": {
      "default": [
        "#f2edd5",
        "#cbdc9c",
        "#85bd84",
        "#35805f",
        "#124a38"
      ],
      "high_contrast": [
        "#fde725",
        "#5ec962",
        "#1c807b",
        "#3b528b",
        "#440154"
      ]
    },
    "no_data": "#d4d4d4"
  },
  "criteria": {
    "levels": [
      "Off",
      "Nice",
      "Important",
      "Essential"
    ],
    "near_places_max_km": 25
  },
  "overall": {
    "grades": {
      "A": 80,
      "B": 65,
      "C": 50,
      "D": 35,
      "E": 0
    }
  },
  "layers": {
    "max_on_top": 3
  },
  "metrics": {
    "schools": {
      "label": "Schools",
      "description": "State schools close by, weighted by inspection result and distance.",
      "direction": "higher",
      "built": false,
      "in_tiles": true,
      "column": "schools_pct",
      "default_weight": 1,
      "sources": [
        "gias",
        "ofsted",
        "oa_centroids"
      ],
      "method": {
        "primary_radius_m": 2000,
        "secondary_radius_m": 3000,
        "outcome_order": [
          "report_card",
          "legacy_overall",
          "legacy_areas",
          "ungraded_named_grade",
          "distance_only"
        ],
        "outcome_weights": null,
        "distance_decay": null
      }
    },
    "safety": {
      "label": "Safety",
      "description": "Recorded crime per 1,000 residents over 24 months. Lower rates score higher.",
      "direction": "higher",
      "built": false,
      "in_tiles": true,
      "column": "safety_pct",
      "default_weight": 1,
      "sources": [
        "police",
        "census_ts001"
      ],
      "method": {
        "months": 24,
        "smoothing": "neighbouring_areas"
      }
    },
    "transport": {
      "label": "Transport",
      "description": "How near a rail, tube or tram stop is, and how many bus stops are close.",
      "direction": "higher",
      "built": false,
      "in_tiles": true,
      "column": "transport_pct",
      "default_weight": 1,
      "sources": [
        "naptan",
        "oa_centroids"
      ],
      "method": {
        "bus_radius_m": 400,
        "weights": null
      }
    },
    "amenities": {
      "label": "Amenities",
      "description": "Everyday shops and services within a walk.",
      "direction": "higher",
      "built": false,
      "in_tiles": true,
      "column": "amenities_pct",
      "default_weight": 1,
      "sources": [
        "openstreetmap",
        "oa_centroids"
      ],
      "method": {
        "radius_m": 800,
        "categories": [
          "supermarket",
          "cafe",
          "restaurant",
          "pub",
          "gym",
          "gp",
          "pharmacy",
          "park",
          "playground"
        ],
        "diminishing_returns": null
      }
    },
    "greenspace": {
      "label": "Green space",
      "description": "Public green space close by, and how near the closest park is.",
      "direction": "higher",
      "built": true,
      "in_tiles": true,
      "column": "greenspace_pct",
      "default_weight": 1,
      "sources": [
        "os_open_greenspace",
        "oa_centroids"
      ],
      "method": {
        "radius_m": 500,
        "park_search_m": 3000,
        "area_functions": [
          "Public Park Or Garden",
          "Play Space",
          "Playing Field",
          "Allotments Or Community Growing Spaces",
          "Cemetery",
          "Religious Grounds"
        ],
        "park_functions": [
          "Public Park Or Garden"
        ],
        "weights": {
          "area": 0.5,
          "nearest_park": 0.5
        }
      }
    },
    "deprivation": {
      "label": "Deprivation",
      "description": "The government's index of deprivation for the neighbourhood. Less deprived areas score higher.",
      "direction": "higher",
      "built": false,
      "in_tiles": true,
      "column": "deprivation_pct",
      "default_weight": 0,
      "sources": [
        "imd_2025"
      ],
      "method": {
        "geography": "lsoa"
      }
    }
  },
  "measures": {
    "flood_zone": {
      "label": "Flood zone",
      "in_tiles": true,
      "values": [
        1,
        2,
        3
      ],
      "area_share_threshold": 0.1,
      "sources": [
        "ea_flood_zones"
      ]
    },
    "surface_water_risk": {
      "label": "Surface water risk",
      "in_tiles": true,
      "values": [
        0,
        1,
        2,
        3
      ],
      "sources": [
        "ea_surface_water"
      ]
    },
    "nearest_station_m": {
      "label": "Distance to a station",
      "in_tiles": true,
      "sources": [
        "naptan"
      ]
    },
    "in_conservation_area": {
      "label": "Conservation area",
      "in_tiles": true,
      "sources": [
        "planning_conservation_areas"
      ]
    }
  },
  "prices": {
    "property_types": {
      "D": "Detached",
      "S": "Semi-detached",
      "T": "Terraced",
      "F": "Flat"
    },
    "window_months": 24,
    "stored_months": 60,
    "min_sales": 8,
    "levels": [
      "oa",
      "lsoa",
      "msoa"
    ],
    "in_tiles": true,
    "round_to_gbp": 1000,
    "sample_size_cap": 99,
    "sources": [
      "price_paid",
      "onspd"
    ]
  },
  "crime": {
    "window_months": 24,
    "min_count": 20,
    "levels": [
      "oa",
      "lsoa",
      "msoa"
    ]
  },
  "tags": {
    "great-high-street": {
      "label": "Great high street",
      "all": [
        {
          "metric": "amenities",
          "at_least": 75
        }
      ]
    },
    "green-and-leafy": {
      "label": "Green and leafy",
      "all": [
        {
          "metric": "greenspace",
          "at_least": 70
        }
      ]
    },
    "car-free-friendly": {
      "label": "Car-free friendly",
      "all": [
        {
          "metric": "transport",
          "at_least": 80
        },
        {
          "census": "households_without_car",
          "above": "national_median"
        }
      ]
    },
    "family-area": {
      "label": "Family area",
      "all": [
        {
          "census": "households_with_dependent_children",
          "top_share": 0.3
        }
      ]
    },
    "mostly-owner-occupied": {
      "label": "Mostly owner-occupied",
      "all": [
        {
          "census": "owner_occupied_share",
          "at_least": 0.65
        }
      ]
    },
    "flood-zone-3": {
      "label": "Flood zone 3",
      "warning": true,
      "all": [
        {
          "measure": "flood_zone",
          "at_least": 3
        }
      ]
    }
  },
  "profiles": {
    "balanced": {
      "label": "Balanced",
      "description": "A bit of everything",
      "weights": {
        "schools": 2,
        "greenspace": 2,
        "safety": 2,
        "transport": 2,
        "amenities": 2,
        "deprivation": 0
      }
    },
    "schools": {
      "label": "Schools first",
      "description": "Strong schools nearby",
      "weights": {
        "schools": 3,
        "greenspace": 2,
        "safety": 2,
        "transport": 1,
        "amenities": 1,
        "deprivation": 0
      }
    },
    "commute": {
      "label": "Easy to get around",
      "description": "Stations and stops close",
      "weights": {
        "schools": 0,
        "greenspace": 1,
        "safety": 1,
        "transport": 3,
        "amenities": 2,
        "deprivation": 0
      }
    },
    "green": {
      "label": "Green and calm",
      "description": "Parks and open space",
      "weights": {
        "schools": 1,
        "greenspace": 3,
        "safety": 3,
        "transport": 1,
        "amenities": 0,
        "deprivation": 0
      }
    },
    "lively": {
      "label": "Shops and cafés",
      "description": "Plenty within a walk",
      "weights": {
        "schools": 0,
        "greenspace": 1,
        "safety": 1,
        "transport": 2,
        "amenities": 3,
        "deprivation": 0
      }
    }
  },
  "at_a_glance": {
    "strength": {
      "label": "Strength",
      "score_at_least": 70
    },
    "worth_a_look": {
      "label": "Worth a look",
      "score_at_most": 30
    },
    "typical": {
      "label": "Typical"
    }
  },
  "home": {
    "sales_radius_m": 500,
    "school_radius_m": 1500,
    "crime_trend": {
      "months": 12,
      "min_count": 20,
      "about_the_same_within": 0.05
    },
    "hpi_provisional_months": 3,
    "value_tracker": {
      "max_sale_age_years": 20,
      "range_width": null
    },
    "like_mine_bands": {
      "essential": 80,
      "important": 70,
      "nice": 60
    },
    "cards": {
      "owner": [
        "sales",
        "price_trend",
        "crime_trend",
        "schools",
        "designations"
      ],
      "renter": [
        "crime_trend",
        "schools",
        "sales",
        "price_trend",
        "designations"
      ],
      "landlord": [
        "price_trend",
        "sales",
        "crime_trend",
        "designations",
        "schools"
      ],
      "watching": [
        "crime_trend",
        "designations",
        "sales",
        "schools",
        "price_trend"
      ]
    },
    "events": {
      "sale": {
        "source": "price_paid",
        "radius_m": 500,
        "instant": true
      },
      "school_inspection": {
        "source": "ofsted",
        "radius_m": 1500,
        "instant": true
      },
      "crime_trend": {
        "source": "police",
        "radius_m": null,
        "instant": false
      },
      "hpi_release": {
        "source": "uk_hpi",
        "radius_m": null,
        "instant": false
      }
    }
  }
} as const;
