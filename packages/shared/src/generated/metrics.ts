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
      ],
      "blue": [
        "#d6e6f8",
        "#9ec5ee",
        "#5a9ad8",
        "#2468b0",
        "#0e3f7a"
      ]
    },
    "no_data": "#d4d4d4",
    "fail": "#d2d5d3",
    "no_data_dark": "#59605c",
    "fail_dark": "#d2d5d3",
    "fail_opacity": 0.6
  },
  "criteria": {
    "levels": [
      "Off",
      "Nice",
      "Important",
      "Essential"
    ],
    "min_match": 35,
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
      "built": true,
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
        "outcome_weights": {
          "report_card": {
            "Exceptional": 1,
            "Strong standard": 0.85,
            "Expected standard": 0.6,
            "Needs attention": 0.3,
            "Urgent improvement": 0
          },
          "legacy": {
            "1": 1,
            "2": 0.75,
            "3": 0.35,
            "4": 0
          },
          "ungraded": {
            "School remains Outstanding": 1,
            "School remains Good": 0.75,
            "School remains Good (Improving) - S5 Next": 0.75
          },
          "unknown_quality": 0.5
        },
        "distance_decay": "linear",
        "top_n": 3,
        "phase_weights": {
          "primary": 0.5,
          "secondary": 0.5
        },
        "min_schools": 15000,
        "max_distance_only_share": 0.3
      }
    },
    "safety": {
      "label": "Safety",
      "description": "Recorded crime per 1,000 residents over 24 months. Lower rates score higher.",
      "direction": "higher",
      "built": true,
      "in_tiles": true,
      "column": "safety_pct",
      "default_weight": 1,
      "sources": [
        "police",
        "census_ts001"
      ],
      "method": {
        "months": 24,
        "roll_up": true,
        "max_unscored_share": 0.06
      }
    },
    "transport": {
      "label": "Transport",
      "description": "How near a rail, tube or tram stop is, and how many bus stops are close.",
      "direction": "higher",
      "built": true,
      "in_tiles": true,
      "column": "transport_pct",
      "default_weight": 1,
      "sources": [
        "naptan",
        "oa_centroids"
      ],
      "method": {
        "rail_types": [
          "RSE",
          "RLY",
          "PLT",
          "TMU",
          "MET"
        ],
        "bus_types": [
          "BCT",
          "BCS"
        ],
        "rail_search_m": 5000,
        "bus_radius_m": 400,
        "weights": {
          "rail": 0.6,
          "bus": 0.4
        }
      }
    },
    "amenities": {
      "label": "Amenities",
      "description": "Everyday shops and services within a walk.",
      "direction": "higher",
      "built": true,
      "in_tiles": true,
      "column": "amenities_pct",
      "default_weight": 1,
      "sources": [
        "osm_england",
        "oa_centroids"
      ],
      "method": {
        "radius_m": 800,
        "categories": {
          "supermarket": {
            "shop": [
              "supermarket"
            ]
          },
          "cafe": {
            "amenity": [
              "cafe"
            ]
          },
          "restaurant": {
            "amenity": [
              "restaurant"
            ]
          },
          "pub": {
            "amenity": [
              "pub",
              "bar"
            ]
          },
          "gym": {
            "leisure": [
              "fitness_centre",
              "sports_centre"
            ]
          },
          "gp": {
            "amenity": [
              "doctors"
            ]
          },
          "pharmacy": {
            "amenity": [
              "pharmacy"
            ]
          },
          "playground": {
            "leisure": [
              "playground"
            ]
          }
        },
        "cap_per_category": 3,
        "min_places": 100000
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
      "built": true,
      "in_tiles": true,
      "column": "deprivation_pct",
      "default_weight": 0,
      "sources": [
        "imd25"
      ],
      "method": {
        "geography": "lsoa",
        "lsoa_column": "LSOA code (2021)",
        "score_column": "Index of Multiple Deprivation (IMD) Score"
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
      "shape_tolerance_degrees": 0.00005,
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
      "area_share_threshold": 0.1,
      "bands": {
        "High": 3,
        "Medium": 2,
        "Low": 1
      },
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
      "area_share_threshold": 0.1,
      "sources": [
        "conservation_areas"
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
    "shading_round_k": 10,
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
  "census": {
    "residents": {
      "source": "census_ts001",
      "total": "Residence type: Total"
    },
    "groups": {
      "household_types": {
        "source": "census_ts003",
        "total": "Household composition: Total",
        "parts": {
          "one_person": [
            "Household composition: One person household"
          ],
          "with_dependent_children": [
            "Household composition: Single family household: Married or civil partnership couple: Dependent children",
            "Household composition: Single family household: Cohabiting couple family: With dependent children",
            "Household composition: Single family household: Lone parent family: With dependent children",
            "Household composition: Other household types: With dependent children"
          ],
          "other": "rest"
        }
      },
      "homes": {
        "source": "census_ts044",
        "total": "Accommodation type: Total: All households",
        "parts": {
          "detached": [
            "Accommodation type: Detached"
          ],
          "semi_detached": [
            "Accommodation type: Semi-detached"
          ],
          "terraced": [
            "Accommodation type: Terraced"
          ],
          "flat": [
            "Accommodation type: In a purpose-built block of flats or tenement",
            "Accommodation type: Part of a converted or shared house, including bedsits",
            "Accommodation type: Part of another converted building, for example, former school, church or warehouse",
            "Accommodation type: In a commercial building, for example, in an office building, hotel or over a shop"
          ],
          "other": [
            "Accommodation type: A caravan or other mobile or temporary structure"
          ]
        }
      },
      "cars": {
        "source": "census_ts045",
        "total": "Number of cars or vans: Total: All households",
        "parts": {
          "none": [
            "Number of cars or vans: No cars or vans in household"
          ],
          "one": [
            "Number of cars or vans: 1 car or van in household"
          ],
          "two": [
            "Number of cars or vans: 2 cars or vans in household"
          ],
          "three_or_more": [
            "Number of cars or vans: 3 or more cars or vans in household"
          ]
        }
      },
      "tenure": {
        "source": "census_ts054",
        "total": "Tenure of household: Total: All households",
        "parts": {
          "owned_outright": [
            "Tenure of household: Owned: Owns outright"
          ],
          "mortgage": [
            "Tenure of household: Owned: Owns with a mortgage or loan"
          ],
          "shared_ownership": [
            "Tenure of household: Shared ownership"
          ],
          "social_rented": [
            "Tenure of household: Social rented"
          ],
          "private_rented": [
            "Tenure of household: Private rented"
          ],
          "rent_free": [
            "Tenure of household: Lives rent free"
          ]
        }
      },
      "work": {
        "source": "census_ts066",
        "total": "Economic activity status: Total: All usual residents aged 16 years and over",
        "parts": {
          "employed": [
            "Economic activity status: Economically active (excluding full-time students):In employment",
            "Economic activity status: Economically active and a full-time student:In employment"
          ],
          "unemployed": [
            "Economic activity status: Economically active (excluding full-time students): Unemployed",
            "Economic activity status: Economically active and a full-time student: Unemployed"
          ],
          "retired": [
            "Economic activity status: Economically inactive: Retired"
          ],
          "student": [
            "Economic activity status: Economically inactive: Student"
          ],
          "home_or_family": [
            "Economic activity status: Economically inactive: Looking after home or family"
          ],
          "other": "rest"
        }
      },
      "qualifications": {
        "source": "census_ts067",
        "total": "Highest level of qualification: Total: All usual residents aged 16 years and over",
        "parts": {
          "none": [
            "Highest level of qualification: No qualifications"
          ],
          "level_1": [
            "Highest level of qualification: Level 1 and entry level qualifications"
          ],
          "level_2": [
            "Highest level of qualification: Level 2 qualifications"
          ],
          "apprenticeship": [
            "Highest level of qualification: Apprenticeship"
          ],
          "level_3": [
            "Highest level of qualification: Level 3 qualifications"
          ],
          "level_4_plus": [
            "Highest level of qualification: Level 4 qualifications and above"
          ],
          "other": [
            "Highest level of qualification: Other qualifications"
          ]
        }
      },
      "occupations": {
        "source": "census_ts062",
        "total": "National Statistics Socio-economic Classification (NS-SEC): Total: All usual residents aged 16 years and over",
        "parts": {
          "higher_professional": [
            "National Statistics Socio-economic Classification (NS-SEC): L1, L2 and L3 Higher managerial, administrative and professional occupations"
          ],
          "lower_professional": [
            "National Statistics Socio-economic Classification (NS-SEC): L4, L5 and L6 Lower managerial, administrative and professional occupations"
          ],
          "intermediate": [
            "National Statistics Socio-economic Classification (NS-SEC): L7 Intermediate occupations"
          ],
          "small_employers": [
            "National Statistics Socio-economic Classification (NS-SEC): L8 and L9 Small employers and own account workers"
          ],
          "lower_supervisory": [
            "National Statistics Socio-economic Classification (NS-SEC): L10 and L11 Lower supervisory and technical occupations"
          ],
          "semi_routine": [
            "National Statistics Socio-economic Classification (NS-SEC): L12 Semi-routine occupations"
          ],
          "routine": [
            "National Statistics Socio-economic Classification (NS-SEC): L13 Routine occupations"
          ],
          "never_worked": [
            "National Statistics Socio-economic Classification (NS-SEC): L14.1 and L14.2 Never worked and long-term unemployed"
          ],
          "full_time_students": [
            "National Statistics Socio-economic Classification (NS-SEC): L15 Full-time students"
          ]
        }
      }
    }
  },
  "tiles": {
    "id_property": "code",
    "layers": [
      {
        "id": "msoa",
        "min_zoom": 9,
        "max_zoom": 10
      },
      {
        "id": "lsoa",
        "min_zoom": 11,
        "max_zoom": 12
      },
      {
        "id": "oa",
        "min_zoom": 13,
        "max_zoom": 14
      }
    ],
    "properties": {
      "schools": "schools",
      "schools_region": "schools_region",
      "safety": "safety",
      "safety_region": "safety_region",
      "transport": "transport",
      "transport_region": "transport_region",
      "amenities": "amenities",
      "amenities_region": "amenities_region",
      "greenspace": "greenspace",
      "greenspace_region": "greenspace_region",
      "deprivation": "deprivation",
      "deprivation_region": "deprivation_region",
      "flood_zone": "fz",
      "surface_water_risk": "sw",
      "nearest_station_m": "st",
      "flood_zone_best": "fzb",
      "surface_water_risk_best": "swb",
      "nearest_station_best_m": "stb",
      "in_conservation_area_best": "cvb",
      "lat": "lat",
      "lng": "lng",
      "name": "nm",
      "street": "sn",
      "in_conservation_area": "cv",
      "population": "pop"
    },
    "price_property_prefix": "p"
  },
  "crime": {
    "window_months": 24,
    "min_count": 20,
    "min_forces": 40,
    "left_out": [
      "Anti-social behaviour"
    ],
    "levels": [
      "oa",
      "lsoa",
      "msoa"
    ],
    "outcome_groups": [
      {
        "label": "Charged or awaiting court",
        "outcomes": [
          "Awaiting court outcome",
          "Suspect charged as part of another case"
        ]
      },
      {
        "label": "Dealt with without going to court",
        "outcomes": [
          "Local resolution",
          "Offender given a caution",
          "Offender given penalty notice",
          "Offender given a drugs possession warning"
        ]
      },
      {
        "label": "Suspect identified but not prosecuted",
        "outcomes": [
          "Unable to prosecute suspect"
        ]
      },
      {
        "label": "Not pursued",
        "outcomes": [
          "Further investigation is not in the public interest",
          "Further action is not in the public interest",
          "Formal action is not in the public interest",
          "Action to be taken by another organisation"
        ]
      },
      {
        "label": "No suspect identified",
        "outcomes": [
          "Investigation complete; no suspect identified"
        ]
      },
      {
        "label": "Still under investigation",
        "outcomes": [
          "Under investigation"
        ]
      },
      {
        "label": "Outcome not recorded",
        "outcomes": []
      }
    ]
  },
  "tag_measures": {
    "households_without_car": {
      "group": "cars",
      "parts": [
        "none"
      ]
    },
    "households_with_dependent_children": {
      "group": "household_types",
      "parts": [
        "with_dependent_children"
      ]
    },
    "owner_occupied_share": {
      "group": "tenure",
      "parts": [
        "owned_outright",
        "mortgage"
      ]
    }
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
      "about_the_same_within": 0.05,
      "min_type_count": 10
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
