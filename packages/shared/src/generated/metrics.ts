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
  "metrics": {
    "greenspace": {
      "label": "Green space",
      "description": "Public green space close by, and how near the closest park is.",
      "direction": "higher",
      "in_tiles": true,
      "column": "greenspace_pct",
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
    }
  }
} as const;
