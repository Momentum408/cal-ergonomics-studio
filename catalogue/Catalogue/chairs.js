const chairCatalogue = [
  {
  "slug": "truly",
  "manufacturer": "OM Seating",
  "cutout": "media/runway-truly.webp",
  "name": "Truly.",
  "model": "TY64a8",
  "tour": {
    "viewer": "../Truly Chair Study/Truly — Interactive study.html?v=hc1",
    "model": "../Truly Chair Study/Truly.glb"
  },
  "category": "Task",
  "description": "A slotted TruFit™ polyback flexes with the sitter. Every seat, fabric, arm, control and base OM offers on Truly. is here, priced to the 2026 list.",
  "images": [
    "media/chair-ae46db504d71.webp",
    "media/chair-c746eecc0f15.webp",
    "media/chair-ee4bd506f915.webp",
    "media/chair-90d785983a41.webp",
    "media/chair-eaebfdd67f77.webp"
  ],
  "parts": [
    {
      "key": "polyback",
      "label": "Polyback",
      "point": [
        0.5,
        0.22
      ],
      "note": "The slotted TruFit™ polyback flexes with your spine. Six molded colors.",
      "options": [
        {
          "code": "BK02",
          "label": "Nitro Black (BK02)",
          "upcharge": 0,
          "image": "media/truly/options/poly-BK02.webp",
          "color": "#2a2a2a"
        },
        {
          "code": "GR07",
          "label": "Ash Grey (GR07)",
          "upcharge": 0,
          "image": "media/truly/options/poly-GR07.webp",
          "color": "#a5a5a5"
        },
        {
          "code": "WT05",
          "label": "Frost White (WT05)",
          "upcharge": 0,
          "image": "media/truly/options/poly-WT05.webp",
          "color": "#f2f2ee"
        },
        {
          "code": "BL03",
          "label": "Bay Marine (BL03)",
          "upcharge": 25,
          "image": "media/truly/options/poly-BL03.webp",
          "color": "#1fb1ae"
        },
        {
          "code": "GN02",
          "label": "Lemongrass (GN02)",
          "upcharge": 25,
          "image": "media/truly/options/poly-GN02.webp",
          "color": "#cac34c"
        },
        {
          "code": "GR02",
          "label": "Warm Slate (GR02)",
          "upcharge": 25,
          "image": "media/truly/options/poly-GR02.webp",
          "color": "#8b8376"
        }
      ]
    },
    {
      "key": "nameplate",
      "label": "Nameplate or headrest",
      "point": [
        0.5,
        0.08
      ],
      "note": "The Truly. nameplate caps the backshell. Match the polyback or contrast it, or swap it for the THR headrest.",
      "options": [
        {
          "code": "NBK02",
          "label": "Nitro Black (BK02) nameplate",
          "upcharge": 0,
          "image": "media/truly/options/Nitro_Black_nameplate.webp",
          "color": "#2a2a2a",
          "order": "BK02"
        },
        {
          "code": "NGR07",
          "label": "Ash Grey (GR07) nameplate",
          "upcharge": 0,
          "image": "media/truly/options/Ash_Grey_nameplate.webp",
          "color": "#a5a5a5",
          "order": "GR07"
        },
        {
          "code": "NWT05",
          "label": "Frost White (WT05) nameplate",
          "upcharge": 0,
          "image": "media/truly/options/Frost_White_nameplate.webp",
          "color": "#f2f2ee",
          "order": "WT05"
        },
        {
          "code": "NBL03",
          "label": "Bay Marine (BL03) nameplate",
          "upcharge": 0,
          "image": "media/truly/options/Bay_Marine_nameplate.webp",
          "color": "#1fb1ae",
          "order": "BL03"
        },
        {
          "code": "NGN02",
          "label": "Lemongrass (GN02) nameplate",
          "upcharge": 0,
          "image": "media/truly/options/Lemongrass_nameplate.webp",
          "color": "#cac34c",
          "order": "GN02"
        },
        {
          "code": "NGR02",
          "label": "Warm Slate (GR02) nameplate",
          "upcharge": 0,
          "image": "media/truly/options/Warm_Slate_nameplate.webp",
          "color": "#8b8376",
          "order": "GR02"
        },
        {
          "code": "HRD",
          "label": "Truly. Deluxe Headrest (THR)",
          "upcharge": 256,
          "image": "media/truly/options/HRD.webp",
          "order": "THR",
          "note": "Replaces the nameplate. Not offered with the Jacket back.",
          "excludes": {
            "back": [
              "J"
            ]
          }
        }
      ]
    },
    {
      "key": "back",
      "label": "Back upholstery",
      "point": [
        0.32,
        0.3
      ],
      "note": "Leave the polyback exposed, slip a Jacket over the front, or Wrap the whole back.",
      "options": [
        {
          "code": "PBK",
          "label": "Polyback, not upholstered",
          "upcharge": 0,
          "image": "media/truly/options/PBK.webp"
        },
        {
          "code": "J",
          "label": "Jacket (J)",
          "alt": "W",
          "upcharge": 0,
          "image": "media/truly/options/J.webp",
          "note": "A removable upholstered cover over the front of the polyback that wraps over the top of the backshell; the slotted polyback stays visible lower on the rear. Price depends on the back fabric grade.",
          "priceNote": "Priced with back fabric"
        },
        {
          "code": "W",
          "label": "Wrap (W)",
          "upcharge": 0,
          "image": "media/truly/options/W.webp",
          "note": "Fabric wraps the polyback around the backshell. Price depends on the back fabric grade.",
          "priceNote": "Priced with back fabric"
        }
      ]
    },
    {
      "key": "backFabric",
      "label": "Back fabric",
      "display": "swatches",
      "priceBy": "back",
      "when": {
        "back": [
          "J",
          "W"
        ]
      },
      "whenNote": "Applies only with a Jacket or Wrap back.",
      "note": "Fabric for the Jacket or Wrap. The upcharge is the back upholstery price at that grade. Grade 6 is priced by OM (Jacket +$246, Wrap +$209) but OM’s configurator lists no Grade 6 patterns: ask Cal Ergonomics for one.",
      "options": [
        {
          "code": "1031",
          "label": "1031 Charcoal",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1031.jpg",
          "texture": "media/truly/fabrics/1031.jpg",
          "tile": 3.2,
          "color": "#525252",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1032",
          "label": "1032 Grey",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1032.jpg",
          "texture": "media/truly/fabrics/1032.jpg",
          "tile": 3.2,
          "color": "#969795",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1034",
          "label": "1034 Navy",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1034.jpg",
          "texture": "media/truly/fabrics/1034.jpg",
          "tile": 3.2,
          "color": "#282b46",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1035",
          "label": "1035 Blue",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1035.jpg",
          "texture": "media/truly/fabrics/1035.jpg",
          "tile": 3.2,
          "color": "#33445f",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1039",
          "label": "1039 Burgundy",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1039.jpg",
          "texture": "media/truly/fabrics/1039.jpg",
          "tile": 3.2,
          "color": "#501417",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1030",
          "label": "1030 Black",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1030.jpg",
          "texture": "media/truly/fabrics/1030.jpg",
          "tile": 3.2,
          "color": "#141312",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1200",
          "label": "1200 Oberon",
          "grade": "Grade 1",
          "pattern": "Celestial",
          "image": "media/truly/fabrics/1200.jpg",
          "texture": "media/truly/fabrics/1200.jpg",
          "tile": 3.2,
          "color": "#201f1d",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1201",
          "label": "1201 Rhea",
          "grade": "Grade 1",
          "pattern": "Celestial",
          "image": "media/truly/fabrics/1201.jpg",
          "texture": "media/truly/fabrics/1201.jpg",
          "tile": 3.2,
          "color": "#4a4442",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "1204",
          "label": "1204 Titan",
          "grade": "Grade 1",
          "pattern": "Celestial",
          "image": "media/truly/fabrics/1204.jpg",
          "texture": "media/truly/fabrics/1204.jpg",
          "tile": 3.2,
          "color": "#1e2435",
          "upcharge": 0,
          "prices": {
            "J": 106
          }
        },
        {
          "code": "2400",
          "label": "2400 Spade",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2400.jpg",
          "texture": "media/truly/fabrics/2400.jpg",
          "tile": 3.2,
          "color": "#282d27",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2401",
          "label": "2401 Sherlock",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2401.jpg",
          "texture": "media/truly/fabrics/2401.jpg",
          "tile": 3.2,
          "color": "#9c917f",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2402",
          "label": "2402 Marlowe",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2402.jpg",
          "texture": "media/truly/fabrics/2402.jpg",
          "tile": 3.2,
          "color": "#aba99c",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2403",
          "label": "2403 Tracy",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2403.jpg",
          "texture": "media/truly/fabrics/2403.jpg",
          "tile": 3.2,
          "color": "#5c4c3e",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2404",
          "label": "2404 Hardy",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2404.jpg",
          "texture": "media/truly/fabrics/2404.jpg",
          "tile": 3.2,
          "color": "#35465b",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2406",
          "label": "2406 Drew",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2406.jpg",
          "texture": "media/truly/fabrics/2406.jpg",
          "tile": 3.2,
          "color": "#c8bea1",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2407",
          "label": "2407 Clouseau",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2407.jpg",
          "texture": "media/truly/fabrics/2407.jpg",
          "tile": 3.2,
          "color": "#994c39",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2408",
          "label": "2408 Friday",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2408.jpg",
          "texture": "media/truly/fabrics/2408.jpg",
          "tile": 3.2,
          "color": "#959558",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2409",
          "label": "2409 Agatha",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2409.jpg",
          "texture": "media/truly/fabrics/2409.jpg",
          "tile": 3.2,
          "color": "#5b5663",
          "upcharge": 0,
          "prices": {
            "J": 146
          }
        },
        {
          "code": "2700",
          "label": "2700 Traction",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2700.jpg",
          "texture": "media/truly/fabrics/2700.jpg",
          "tile": 3.2,
          "color": "#272320",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2701",
          "label": "2701 Clutch",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2701.jpg",
          "texture": "media/truly/fabrics/2701.jpg",
          "tile": 3.2,
          "color": "#404246",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2702",
          "label": "2702 Feint",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2702.jpg",
          "texture": "media/truly/fabrics/2702.jpg",
          "tile": 3.2,
          "color": "#9d9e99",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2704",
          "label": "2704 Apex",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2704.jpg",
          "texture": "media/truly/fabrics/2704.jpg",
          "tile": 3.2,
          "color": "#1e3c58",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2705",
          "label": "2705 Shift",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2705.jpg",
          "texture": "media/truly/fabrics/2705.jpg",
          "tile": 3.2,
          "color": "#5b8584",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2706",
          "label": "2706 Ember",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2706.jpg",
          "texture": "media/truly/fabrics/2706.jpg",
          "tile": 3.2,
          "color": "#be521f",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2707",
          "label": "2707 Redline",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2707.jpg",
          "texture": "media/truly/fabrics/2707.jpg",
          "tile": 3.2,
          "color": "#851c19",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2709",
          "label": "2709 Inertia",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2709.jpg",
          "texture": "media/truly/fabrics/2709.jpg",
          "tile": 3.2,
          "color": "#362535",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2589",
          "label": "2589 Bali",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2589.jpg",
          "texture": "media/truly/fabrics/2589.jpg",
          "tile": 3.2,
          "color": "#7883b0",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2570",
          "label": "2570 Graphene",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2570.jpg",
          "texture": "media/truly/fabrics/2570.jpg",
          "tile": 3.2,
          "color": "#292727",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2571",
          "label": "2571 Basalt",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2571.jpg",
          "texture": "media/truly/fabrics/2571.jpg",
          "tile": 3.2,
          "color": "#41444d",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2574",
          "label": "2574 Kelvin",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2574.jpg",
          "texture": "media/truly/fabrics/2574.jpg",
          "tile": 3.2,
          "color": "#132741",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2577",
          "label": "2577 Molten",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2577.jpg",
          "texture": "media/truly/fabrics/2577.jpg",
          "tile": 3.2,
          "color": "#850514",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2582",
          "label": "2582 Salina",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2582.jpg",
          "texture": "media/truly/fabrics/2582.jpg",
          "tile": 3.2,
          "color": "#808483",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2585",
          "label": "2585 Milos",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2585.jpg",
          "texture": "media/truly/fabrics/2585.jpg",
          "tile": 3.2,
          "color": "#6c8a98",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "2588",
          "label": "2588 Etna",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2588.jpg",
          "texture": "media/truly/fabrics/2588.jpg",
          "tile": 3.2,
          "color": "#b7ba8f",
          "upcharge": 0,
          "prices": {
            "J": 146,
            "W": 89
          }
        },
        {
          "code": "3800",
          "label": "3800 Bae",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3800.jpg",
          "texture": "media/truly/fabrics/3800.jpg",
          "tile": 3.2,
          "color": "#36322f",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3802",
          "label": "3802 Deary",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3802.jpg",
          "texture": "media/truly/fabrics/3802.jpg",
          "tile": 3.2,
          "color": "#797572",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3803",
          "label": "3803 Honey",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3803.jpg",
          "texture": "media/truly/fabrics/3803.jpg",
          "tile": 3.2,
          "color": "#bf9146",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3804",
          "label": "3804 Bubs",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3804.jpg",
          "texture": "media/truly/fabrics/3804.jpg",
          "tile": 3.2,
          "color": "#364a67",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3806",
          "label": "3806 Cupcake",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3806.jpg",
          "texture": "media/truly/fabrics/3806.jpg",
          "tile": 3.2,
          "color": "#9b8f81",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3807",
          "label": "3807 Amore",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3807.jpg",
          "texture": "media/truly/fabrics/3807.jpg",
          "tile": 3.2,
          "color": "#952529",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3808",
          "label": "3808 Darling",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3808.jpg",
          "texture": "media/truly/fabrics/3808.jpg",
          "tile": 3.2,
          "color": "#647f7b",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3809",
          "label": "3809 Cutie",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3809.jpg",
          "texture": "media/truly/fabrics/3809.jpg",
          "tile": 3.2,
          "color": "#5a4049",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3810",
          "label": "3810 Sweetie",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3810.jpg",
          "texture": "media/truly/fabrics/3810.jpg",
          "tile": 3.2,
          "color": "#b24d53",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3900",
          "label": "3900 Honeymoon",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3900.jpg",
          "texture": "media/truly/fabrics/3900.jpg",
          "tile": 3.2,
          "color": "#433a33",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3901",
          "label": "3901 Vows",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3901.jpg",
          "texture": "media/truly/fabrics/3901.jpg",
          "tile": 3.2,
          "color": "#5a574e",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3902",
          "label": "3902 Veil",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3902.jpg",
          "texture": "media/truly/fabrics/3902.jpg",
          "tile": 3.2,
          "color": "#afada3",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3904",
          "label": "3904 Proposal",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3904.jpg",
          "texture": "media/truly/fabrics/3904.jpg",
          "tile": 3.2,
          "color": "#393939",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3905",
          "label": "3905 Garter",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3905.jpg",
          "texture": "media/truly/fabrics/3905.jpg",
          "tile": 3.2,
          "color": "#354c62",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3906",
          "label": "3906 Toast",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3906.jpg",
          "texture": "media/truly/fabrics/3906.jpg",
          "tile": 3.2,
          "color": "#493c36",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3908",
          "label": "3908 Bouquet",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3908.jpg",
          "texture": "media/truly/fabrics/3908.jpg",
          "tile": 3.2,
          "color": "#676534",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P30",
          "label": "3P30 Noir",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P30.jpg",
          "texture": "media/truly/fabrics/3P30.jpg",
          "tile": 3.2,
          "color": "#292929",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P31",
          "label": "3P31 Academy",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P31.jpg",
          "texture": "media/truly/fabrics/3P31.jpg",
          "tile": 3.2,
          "color": "#4e4f4a",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P32",
          "label": "3P32 Ensemble",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P32.jpg",
          "texture": "media/truly/fabrics/3P32.jpg",
          "tile": 3.2,
          "color": "#736a69",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P33",
          "label": "3P33 Icon",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P33.jpg",
          "texture": "media/truly/fabrics/3P33.jpg",
          "tile": 3.2,
          "color": "#4e4137",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P34",
          "label": "3P34 Blockbuster",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P34.jpg",
          "texture": "media/truly/fabrics/3P34.jpg",
          "tile": 3.2,
          "color": "#22374c",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P36",
          "label": "3P36 Cue",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P36.jpg",
          "texture": "media/truly/fabrics/3P36.jpg",
          "tile": 3.2,
          "color": "#907f6d",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P37",
          "label": "3P37 Thriller",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P37.jpg",
          "texture": "media/truly/fabrics/3P37.jpg",
          "tile": 3.2,
          "color": "#492d29",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P38",
          "label": "3P38 Cameo",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P38.jpg",
          "texture": "media/truly/fabrics/3P38.jpg",
          "tile": 3.2,
          "color": "#73754e",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3P40",
          "label": "3P40 Casablanca",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P40.jpg",
          "texture": "media/truly/fabrics/3P40.jpg",
          "tile": 3.2,
          "color": "#fafbf6",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V80",
          "label": "3V80 Houdini",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V80.jpg",
          "texture": "media/truly/fabrics/3V80.jpg",
          "tile": 3.2,
          "color": "#242424",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V81",
          "label": "3V81 Teller",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V81.jpg",
          "texture": "media/truly/fabrics/3V81.jpg",
          "tile": 3.2,
          "color": "#333333",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V83",
          "label": "3V83 Blaine",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V83.jpg",
          "texture": "media/truly/fabrics/3V83.jpg",
          "tile": 3.2,
          "color": "#b7452d",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V84",
          "label": "3V84 Penn",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V84.jpg",
          "texture": "media/truly/fabrics/3V84.jpg",
          "tile": 3.2,
          "color": "#1e2829",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V85",
          "label": "3V85 Roy",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V85.jpg",
          "texture": "media/truly/fabrics/3V85.jpg",
          "tile": 3.2,
          "color": "#c9d2d9",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V86",
          "label": "3V86 Copperfield",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V86.jpg",
          "texture": "media/truly/fabrics/3V86.jpg",
          "tile": 3.2,
          "color": "#736250",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V87",
          "label": "3V87 Burton",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V87.jpg",
          "texture": "media/truly/fabrics/3V87.jpg",
          "tile": 3.2,
          "color": "#4a2021",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V88",
          "label": "3V88 Siegfried",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V88.jpg",
          "texture": "media/truly/fabrics/3V88.jpg",
          "tile": 3.2,
          "color": "#7899a2",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V89",
          "label": "3V89 Angel",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V89.jpg",
          "texture": "media/truly/fabrics/3V89.jpg",
          "tile": 3.2,
          "color": "#412231",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V50",
          "label": "3V50 Cats",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V50.jpg",
          "texture": "media/truly/fabrics/3V50.jpg",
          "tile": 3.2,
          "color": "#232323",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V52",
          "label": "3V52 Chicago",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V52.jpg",
          "texture": "media/truly/fabrics/3V52.jpg",
          "tile": 3.2,
          "color": "#505c6c",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V53",
          "label": "3V53 Grease",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V53.jpg",
          "texture": "media/truly/fabrics/3V53.jpg",
          "tile": 3.2,
          "color": "#392c26",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V54",
          "label": "3V54 Frozen",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V54.jpg",
          "texture": "media/truly/fabrics/3V54.jpg",
          "tile": 3.2,
          "color": "#206285",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V55",
          "label": "3V55 Aida",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V55.jpg",
          "texture": "media/truly/fabrics/3V55.jpg",
          "tile": 3.2,
          "color": "#1f2e47",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V56",
          "label": "3V56 Hamilton",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V56.jpg",
          "texture": "media/truly/fabrics/3V56.jpg",
          "tile": 3.2,
          "color": "#a18e86",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V57",
          "label": "3V57 Phantom",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V57.jpg",
          "texture": "media/truly/fabrics/3V57.jpg",
          "tile": 3.2,
          "color": "#4b2632",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V58",
          "label": "3V58 Shrek",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V58.jpg",
          "texture": "media/truly/fabrics/3V58.jpg",
          "tile": 3.2,
          "color": "#a4a563",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3V59",
          "label": "3V59 Fame",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V59.jpg",
          "texture": "media/truly/fabrics/3V59.jpg",
          "tile": 3.2,
          "color": "#a83319",
          "upcharge": 0,
          "prices": {
            "J": 186,
            "W": 139
          }
        },
        {
          "code": "3702",
          "label": "3702 Roses",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3702.jpg",
          "texture": "media/truly/fabrics/3702.jpg",
          "tile": 3.2,
          "color": "#9b8368",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "3703",
          "label": "3703 Forever",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3703.jpg",
          "texture": "media/truly/fabrics/3703.jpg",
          "tile": 3.2,
          "color": "#91835e",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "3704",
          "label": "3704 Soulmate",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3704.jpg",
          "texture": "media/truly/fabrics/3704.jpg",
          "tile": 3.2,
          "color": "#748788",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "3706",
          "label": "3706 Mine",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3706.jpg",
          "texture": "media/truly/fabrics/3706.jpg",
          "tile": 3.2,
          "color": "#8e8674",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "3707",
          "label": "3707 Cupid",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3707.jpg",
          "texture": "media/truly/fabrics/3707.jpg",
          "tile": 3.2,
          "color": "#854a42",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "3708",
          "label": "3708 Crush",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3708.jpg",
          "texture": "media/truly/fabrics/3708.jpg",
          "tile": 3.2,
          "color": "#47654c",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "3709",
          "label": "3709 Hearts",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3709.jpg",
          "texture": "media/truly/fabrics/3709.jpg",
          "tile": 3.2,
          "color": "#8c7974",
          "upcharge": 0,
          "prices": {
            "J": 186
          }
        },
        {
          "code": "4V10",
          "label": "4V10 Cinder",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V10.jpg",
          "texture": "media/truly/fabrics/4V10.jpg",
          "tile": 3.2,
          "color": "#79797d",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V12",
          "label": "4V12 Grass",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V12.jpg",
          "texture": "media/truly/fabrics/4V12.jpg",
          "tile": 3.2,
          "color": "#aeab82",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V13",
          "label": "4V13 Ahoy",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V13.jpg",
          "texture": "media/truly/fabrics/4V13.jpg",
          "tile": 3.2,
          "color": "#ad9b94",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V14",
          "label": "4V14 Cori",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V14.jpg",
          "texture": "media/truly/fabrics/4V14.jpg",
          "tile": 3.2,
          "color": "#747d84",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V15",
          "label": "4V15 Fjord",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V15.jpg",
          "texture": "media/truly/fabrics/4V15.jpg",
          "tile": 3.2,
          "color": "#7998a9",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V16",
          "label": "4V16 Twine",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V16.jpg",
          "texture": "media/truly/fabrics/4V16.jpg",
          "tile": 3.2,
          "color": "#d8cbad",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V17",
          "label": "4V17 Koi",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V17.jpg",
          "texture": "media/truly/fabrics/4V17.jpg",
          "tile": 3.2,
          "color": "#db7a60",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V18",
          "label": "4V18 Hemlock",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V18.jpg",
          "texture": "media/truly/fabrics/4V18.jpg",
          "tile": 3.2,
          "color": "#699088",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4V19",
          "label": "4V19 Mystic",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V19.jpg",
          "texture": "media/truly/fabrics/4V19.jpg",
          "tile": 3.2,
          "color": "#92878f",
          "upcharge": 0,
          "prices": {
            "J": 206,
            "W": 149
          }
        },
        {
          "code": "4500",
          "label": "4500 Ink",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4500.jpg",
          "texture": "media/truly/fabrics/4500.jpg",
          "tile": 3.2,
          "color": "#1c1115",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4501",
          "label": "4501 Graphite",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4501.jpg",
          "texture": "media/truly/fabrics/4501.jpg",
          "tile": 3.2,
          "color": "#3e3a37",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4504",
          "label": "4504 Navy",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4504.jpg",
          "texture": "media/truly/fabrics/4504.jpg",
          "tile": 3.2,
          "color": "#201f41",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4507",
          "label": "4507 Flame",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4507.jpg",
          "texture": "media/truly/fabrics/4507.jpg",
          "tile": 3.2,
          "color": "#9c0a15",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C00",
          "label": "4C00 Jet",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C00.jpg",
          "texture": "media/truly/fabrics/4C00.jpg",
          "tile": 3.2,
          "color": "#2d2926",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C04",
          "label": "4C04 Indigo",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C04.jpg",
          "texture": "media/truly/fabrics/4C04.jpg",
          "tile": 3.2,
          "color": "#3d4254",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C01",
          "label": "4C01 Gunmetal",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C01.jpg",
          "texture": "media/truly/fabrics/4C01.jpg",
          "tile": 3.2,
          "color": "#4a4849",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C02",
          "label": "4C02 Platinum",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C02.jpg",
          "texture": "media/truly/fabrics/4C02.jpg",
          "tile": 3.2,
          "color": "#ada8a3",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C03",
          "label": "4C03 Syracuse",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C03.jpg",
          "texture": "media/truly/fabrics/4C03.jpg",
          "tile": 3.2,
          "color": "#bb5438",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C05",
          "label": "4C05 Vesper",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C05.jpg",
          "texture": "media/truly/fabrics/4C05.jpg",
          "tile": 3.2,
          "color": "#787575",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C06",
          "label": "4C06 Oat",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C06.jpg",
          "texture": "media/truly/fabrics/4C06.jpg",
          "tile": 3.2,
          "color": "#c7b9a3",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C07",
          "label": "4C07 Russet",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C07.jpg",
          "texture": "media/truly/fabrics/4C07.jpg",
          "tile": 3.2,
          "color": "#952b2a",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "4C08",
          "label": "4C08 Sorrel",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C08.jpg",
          "texture": "media/truly/fabrics/4C08.jpg",
          "tile": 3.2,
          "color": "#999744",
          "upcharge": 0,
          "prices": {
            "J": 206
          }
        },
        {
          "code": "5700",
          "label": "5700 Gehry",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5700.jpg",
          "texture": "media/truly/fabrics/5700.jpg",
          "tile": 3.2,
          "color": "#3a3e41",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5701",
          "label": "5701 Gaudi",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5701.jpg",
          "texture": "media/truly/fabrics/5701.jpg",
          "tile": 3.2,
          "color": "#63636c",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5702",
          "label": "5702 Kahn",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5702.jpg",
          "texture": "media/truly/fabrics/5702.jpg",
          "tile": 3.2,
          "color": "#8a929b",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5704",
          "label": "5704 Meier",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5704.jpg",
          "texture": "media/truly/fabrics/5704.jpg",
          "tile": 3.2,
          "color": "#2d3749",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5705",
          "label": "5705 Pei",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5705.jpg",
          "texture": "media/truly/fabrics/5705.jpg",
          "tile": 3.2,
          "color": "#335472",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5706",
          "label": "5706 Yamasaki",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5706.jpg",
          "texture": "media/truly/fabrics/5706.jpg",
          "tile": 3.2,
          "color": "#8e7d6c",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5708",
          "label": "5708 Hadid",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5708.jpg",
          "texture": "media/truly/fabrics/5708.jpg",
          "tile": 3.2,
          "color": "#949777",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5709",
          "label": "5709 Wright",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5709.jpg",
          "texture": "media/truly/fabrics/5709.jpg",
          "tile": 3.2,
          "color": "#3c2327",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5200",
          "label": "5200 Hades",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5200.jpg",
          "texture": "media/truly/fabrics/5200.jpg",
          "tile": 3.2,
          "color": "#1b1b1b",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5201",
          "label": "5201 Persephone",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5201.jpg",
          "texture": "media/truly/fabrics/5201.jpg",
          "tile": 3.2,
          "color": "#6a6260",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5202",
          "label": "5202 Perseus",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5202.jpg",
          "texture": "media/truly/fabrics/5202.jpg",
          "tile": 3.2,
          "color": "#beb8a2",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5203",
          "label": "5203 Hermes",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5203.jpg",
          "texture": "media/truly/fabrics/5203.jpg",
          "tile": 3.2,
          "color": "#fd5e0b",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5204",
          "label": "5204 Poseidon",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5204.jpg",
          "texture": "media/truly/fabrics/5204.jpg",
          "tile": 3.2,
          "color": "#0e183e",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5205",
          "label": "5205 Zeus",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5205.jpg",
          "texture": "media/truly/fabrics/5205.jpg",
          "tile": 3.2,
          "color": "#2193a7",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5206",
          "label": "5206 Hercules",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5206.jpg",
          "texture": "media/truly/fabrics/5206.jpg",
          "tile": 3.2,
          "color": "#3d2a23",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5207",
          "label": "5207 Ares",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5207.jpg",
          "texture": "media/truly/fabrics/5207.jpg",
          "tile": 3.2,
          "color": "#75271b",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "5208",
          "label": "5208 Medusa",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5208.jpg",
          "texture": "media/truly/fabrics/5208.jpg",
          "tile": 3.2,
          "color": "#7baa20",
          "upcharge": 0,
          "prices": {
            "J": 226,
            "W": 159
          }
        },
        {
          "code": "LDEL",
          "label": "LDEL Lena Delphina",
          "grade": "Leather LG2",
          "pattern": "LG2-Lena",
          "image": "media/truly/fabrics/LDEL.jpg",
          "texture": "media/truly/fabrics/LDEL.jpg",
          "tile": 2.6,
          "color": "#665950",
          "upcharge": 0,
          "prices": {
            "J": 249,
            "W": 249
          }
        },
        {
          "code": "LLUT",
          "label": "LLUT Lena Lutra",
          "grade": "Leather LG2",
          "pattern": "LG2-Lena",
          "image": "media/truly/fabrics/LLUT.jpg",
          "texture": "media/truly/fabrics/LLUT.jpg",
          "tile": 2.6,
          "color": "#3e2918",
          "upcharge": 0,
          "prices": {
            "J": 249,
            "W": 249
          }
        },
        {
          "code": "LORC",
          "label": "LORC Orca",
          "grade": "Leather LG2",
          "pattern": "LG2-Lena",
          "image": "media/truly/fabrics/LORC.jpg",
          "texture": "media/truly/fabrics/LORC.jpg",
          "tile": 2.6,
          "color": "#1d1d1d",
          "upcharge": 0,
          "prices": {
            "J": 249,
            "W": 249
          }
        },
        {
          "code": "LMIT",
          "label": "LMIT Vulcano Mithril",
          "grade": "Leather LG3",
          "pattern": "LG3-Vulcano",
          "image": "media/truly/fabrics/LMIT.jpg",
          "texture": "media/truly/fabrics/LMIT.jpg",
          "tile": 2.6,
          "color": "#777873",
          "upcharge": 0,
          "prices": {
            "J": 259,
            "W": 259
          }
        },
        {
          "code": "LSTG",
          "label": "LSTG Vulcano Sting",
          "grade": "Leather LG3",
          "pattern": "LG3-Vulcano",
          "image": "media/truly/fabrics/LSTG.jpg",
          "texture": "media/truly/fabrics/LSTG.jpg",
          "tile": 2.6,
          "color": "#181c1b",
          "upcharge": 0,
          "prices": {
            "J": 259,
            "W": 259
          }
        },
        {
          "code": "2300",
          "label": "2300 Scorpio",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2300.jpg",
          "texture": "media/truly/fabrics/2300.jpg",
          "tile": 3.2,
          "color": "#1d1d1d",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2301",
          "label": "2301 Gemini",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2301.jpg",
          "texture": "media/truly/fabrics/2301.jpg",
          "tile": 3.2,
          "color": "#32303b",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2302",
          "label": "2302 Virgo",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2302.jpg",
          "texture": "media/truly/fabrics/2302.jpg",
          "tile": 3.2,
          "color": "#989898",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2303",
          "label": "2303 Taurus",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2303.jpg",
          "texture": "media/truly/fabrics/2303.jpg",
          "tile": 3.2,
          "color": "#564c46",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2304",
          "label": "2304 Capricorn",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2304.jpg",
          "texture": "media/truly/fabrics/2304.jpg",
          "tile": 3.2,
          "color": "#2f3647",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2305",
          "label": "2305 Pisces",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2305.jpg",
          "texture": "media/truly/fabrics/2305.jpg",
          "tile": 3.2,
          "color": "#3e4557",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2306",
          "label": "2306 Aquarius",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2306.jpg",
          "texture": "media/truly/fabrics/2306.jpg",
          "tile": 3.2,
          "color": "#203353",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2307",
          "label": "2307 Leo",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2307.jpg",
          "texture": "media/truly/fabrics/2307.jpg",
          "tile": 3.2,
          "color": "#721728",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2308",
          "label": "2308 Aries",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2308.jpg",
          "texture": "media/truly/fabrics/2308.jpg",
          "tile": 3.2,
          "color": "#23372c",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2309",
          "label": "2309 Sagittarius",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2309.jpg",
          "texture": "media/truly/fabrics/2309.jpg",
          "tile": 3.2,
          "color": "#4d252e",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "2310",
          "label": "2310 Libra",
          "grade": "Grade 4",
          "pattern": "Zodiac Mesh",
          "image": "media/truly/fabrics/2310.jpg",
          "texture": "media/truly/fabrics/2310.jpg",
          "tile": 3.2,
          "color": "#d65922",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "5501",
          "label": "5501 Flint",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5501.jpg",
          "texture": "media/truly/fabrics/5501.jpg",
          "tile": 3.2,
          "color": "#151515",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "5502",
          "label": "5502 Monarch",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5502.jpg",
          "texture": "media/truly/fabrics/5502.jpg",
          "tile": 3.2,
          "color": "#181a27",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "5503",
          "label": "5503 Smoke",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5503.jpg",
          "texture": "media/truly/fabrics/5503.jpg",
          "tile": 3.2,
          "color": "#525252",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "5506",
          "label": "5506 Cappuchino",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5506.jpg",
          "texture": "media/truly/fabrics/5506.jpg",
          "tile": 3.2,
          "color": "#7a6b54",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "5512",
          "label": "5512 Xanadu",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5512.jpg",
          "texture": "media/truly/fabrics/5512.jpg",
          "tile": 3.2,
          "color": "#83865a",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "5515",
          "label": "5515 Baltic",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5515.jpg",
          "texture": "media/truly/fabrics/5515.jpg",
          "tile": 3.2,
          "color": "#303f56",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "5539",
          "label": "5539 Wine",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5539.jpg",
          "texture": "media/truly/fabrics/5539.jpg",
          "tile": 3.2,
          "color": "#1d090b",
          "upcharge": 0,
          "prices": {
            "W": 159
          }
        },
        {
          "code": "KC_100",
          "label": "KC_100_Horsetail",
          "grade": "Grade 5",
          "pattern": "Free",
          "image": "media/truly/fabrics/KC_100.jpg",
          "texture": "media/truly/fabrics/KC_100.jpg",
          "tile": 3.2,
          "color": "#353537",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "KC_101",
          "label": "KC_101_Hannoki",
          "grade": "Grade 5",
          "pattern": "Free",
          "image": "media/truly/fabrics/KC_101.jpg",
          "texture": "media/truly/fabrics/KC_101.jpg",
          "tile": 3.2,
          "color": "#aba3a3",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "KC_104",
          "label": "KC_104_Niagara",
          "grade": "Grade 5",
          "pattern": "Free",
          "image": "media/truly/fabrics/KC_104.jpg",
          "texture": "media/truly/fabrics/KC_104.jpg",
          "tile": 3.2,
          "color": "#17365c",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "KC_106",
          "label": "KC_106_Havasu",
          "grade": "Grade 5",
          "pattern": "Free",
          "image": "media/truly/fabrics/KC_106.jpg",
          "texture": "media/truly/fabrics/KC_106.jpg",
          "tile": 3.2,
          "color": "#5c4d4a",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        },
        {
          "code": "KC_109",
          "label": "KC_109_Victoria",
          "grade": "Grade 5",
          "pattern": "Free",
          "image": "media/truly/fabrics/KC_109.jpg",
          "texture": "media/truly/fabrics/KC_109.jpg",
          "tile": 3.2,
          "color": "#570e22",
          "upcharge": 0,
          "prices": {
            "W": 149
          }
        }
      ]
    },
    {
      "key": "seat",
      "label": "Seat size",
      "point": [
        0.5,
        0.55
      ],
      "note": "Three seat profiles fit the person, not an average.",
      "options": [
        {
          "code": "TYP",
          "label": "Petite (TYP) · 18\" wide",
          "upcharge": 0,
          "image": "media/truly/options/TYP.webp"
        },
        {
          "code": "TYS",
          "label": "Standard (TYS) · 19\" wide",
          "upcharge": 0,
          "image": "media/truly/options/TYS.webp"
        },
        {
          "code": "TYF",
          "label": "Full (TYF) · 20.75\" wide",
          "upcharge": 0,
          "image": "media/truly/options/TYF.webp"
        }
      ]
    },
    {
      "key": "seatFabric",
      "label": "Seat fabric",
      "display": "swatches",
      "point": [
        0.6,
        0.5
      ],
      "note": "Seat textiles from OM’s Truly. Figure Tool, grouped by grade. Search by code, pattern or color. Grade 6 seats are priced by OM (+$100) but no Grade 6 patterns are listed: ask Cal Ergonomics for one.",
      "options": [
        {
          "code": "COM",
          "label": "COM · customer supplies upholstery",
          "priceNote": "No upholstery surcharge shown",
          "grade": "COM",
          "pattern": "Illustrative upholstery",
          "note": "Supply your own OM-approved textile; material cost is not in this estimate. OM lists 1 yd. of COM per seat; for big pattern repeats, check with OM. Confirm approval with OM before ordering. The 3D model shows a neutral illustrative weave, not a real textile.",
          "upcharge": 0,
          "image": "media/truly/fabrics/com-illustrative.jpg?v=2",
          "texture": "media/truly/fabrics/com-illustrative.jpg?v=2",
          "tile": 1.6,
          "color": "#96918a"
        },
        {
          "code": "1031",
          "label": "1031 Charcoal",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1031.jpg",
          "texture": "media/truly/fabrics/1031.jpg",
          "tile": 3.2,
          "color": "#525252",
          "upcharge": 0
        },
        {
          "code": "1032",
          "label": "1032 Grey",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1032.jpg",
          "texture": "media/truly/fabrics/1032.jpg",
          "tile": 3.2,
          "color": "#969795",
          "upcharge": 0
        },
        {
          "code": "1034",
          "label": "1034 Navy",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1034.jpg",
          "texture": "media/truly/fabrics/1034.jpg",
          "tile": 3.2,
          "color": "#282b46",
          "upcharge": 0
        },
        {
          "code": "1035",
          "label": "1035 Blue",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1035.jpg",
          "texture": "media/truly/fabrics/1035.jpg",
          "tile": 3.2,
          "color": "#33445f",
          "upcharge": 0
        },
        {
          "code": "1039",
          "label": "1039 Burgundy",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1039.jpg",
          "texture": "media/truly/fabrics/1039.jpg",
          "tile": 3.2,
          "color": "#501417",
          "upcharge": 0
        },
        {
          "code": "1030",
          "label": "1030 Black",
          "grade": "Grade 1",
          "pattern": "Basic 2.0",
          "image": "media/truly/fabrics/1030.jpg",
          "texture": "media/truly/fabrics/1030.jpg",
          "tile": 3.2,
          "color": "#141312",
          "upcharge": 0
        },
        {
          "code": "1200",
          "label": "1200 Oberon",
          "grade": "Grade 1",
          "pattern": "Celestial",
          "image": "media/truly/fabrics/1200.jpg",
          "texture": "media/truly/fabrics/1200.jpg",
          "tile": 3.2,
          "color": "#201f1d",
          "upcharge": 0
        },
        {
          "code": "1201",
          "label": "1201 Rhea",
          "grade": "Grade 1",
          "pattern": "Celestial",
          "image": "media/truly/fabrics/1201.jpg",
          "texture": "media/truly/fabrics/1201.jpg",
          "tile": 3.2,
          "color": "#4a4442",
          "upcharge": 0
        },
        {
          "code": "1204",
          "label": "1204 Titan",
          "grade": "Grade 1",
          "pattern": "Celestial",
          "image": "media/truly/fabrics/1204.jpg",
          "texture": "media/truly/fabrics/1204.jpg",
          "tile": 3.2,
          "color": "#1e2435",
          "upcharge": 0
        },
        {
          "code": "2400",
          "label": "2400 Spade",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2400.jpg",
          "texture": "media/truly/fabrics/2400.jpg",
          "tile": 3.2,
          "color": "#282d27",
          "upcharge": 20
        },
        {
          "code": "2401",
          "label": "2401 Sherlock",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2401.jpg",
          "texture": "media/truly/fabrics/2401.jpg",
          "tile": 3.2,
          "color": "#9c917f",
          "upcharge": 20
        },
        {
          "code": "2402",
          "label": "2402 Marlowe",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2402.jpg",
          "texture": "media/truly/fabrics/2402.jpg",
          "tile": 3.2,
          "color": "#aba99c",
          "upcharge": 20
        },
        {
          "code": "2403",
          "label": "2403 Tracy",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2403.jpg",
          "texture": "media/truly/fabrics/2403.jpg",
          "tile": 3.2,
          "color": "#5c4c3e",
          "upcharge": 20
        },
        {
          "code": "2404",
          "label": "2404 Hardy",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2404.jpg",
          "texture": "media/truly/fabrics/2404.jpg",
          "tile": 3.2,
          "color": "#35465b",
          "upcharge": 20
        },
        {
          "code": "2406",
          "label": "2406 Drew",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2406.jpg",
          "texture": "media/truly/fabrics/2406.jpg",
          "tile": 3.2,
          "color": "#c8bea1",
          "upcharge": 20
        },
        {
          "code": "2407",
          "label": "2407 Clouseau",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2407.jpg",
          "texture": "media/truly/fabrics/2407.jpg",
          "tile": 3.2,
          "color": "#994c39",
          "upcharge": 20
        },
        {
          "code": "2408",
          "label": "2408 Friday",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2408.jpg",
          "texture": "media/truly/fabrics/2408.jpg",
          "tile": 3.2,
          "color": "#959558",
          "upcharge": 20
        },
        {
          "code": "2409",
          "label": "2409 Agatha",
          "grade": "Grade 2",
          "pattern": "Clue",
          "image": "media/truly/fabrics/2409.jpg",
          "texture": "media/truly/fabrics/2409.jpg",
          "tile": 3.2,
          "color": "#5b5663",
          "upcharge": 20
        },
        {
          "code": "2700",
          "label": "2700 Traction",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2700.jpg",
          "texture": "media/truly/fabrics/2700.jpg",
          "tile": 3.2,
          "color": "#272320",
          "upcharge": 20
        },
        {
          "code": "2701",
          "label": "2701 Clutch",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2701.jpg",
          "texture": "media/truly/fabrics/2701.jpg",
          "tile": 3.2,
          "color": "#404246",
          "upcharge": 20
        },
        {
          "code": "2702",
          "label": "2702 Feint",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2702.jpg",
          "texture": "media/truly/fabrics/2702.jpg",
          "tile": 3.2,
          "color": "#9d9e99",
          "upcharge": 20
        },
        {
          "code": "2704",
          "label": "2704 Apex",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2704.jpg",
          "texture": "media/truly/fabrics/2704.jpg",
          "tile": 3.2,
          "color": "#1e3c58",
          "upcharge": 20
        },
        {
          "code": "2705",
          "label": "2705 Shift",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2705.jpg",
          "texture": "media/truly/fabrics/2705.jpg",
          "tile": 3.2,
          "color": "#5b8584",
          "upcharge": 20
        },
        {
          "code": "2706",
          "label": "2706 Ember",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2706.jpg",
          "texture": "media/truly/fabrics/2706.jpg",
          "tile": 3.2,
          "color": "#be521f",
          "upcharge": 20
        },
        {
          "code": "2707",
          "label": "2707 Redline",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2707.jpg",
          "texture": "media/truly/fabrics/2707.jpg",
          "tile": 3.2,
          "color": "#851c19",
          "upcharge": 20
        },
        {
          "code": "2709",
          "label": "2709 Inertia",
          "grade": "Grade 2",
          "pattern": "Drift",
          "image": "media/truly/fabrics/2709.jpg",
          "texture": "media/truly/fabrics/2709.jpg",
          "tile": 3.2,
          "color": "#362535",
          "upcharge": 20
        },
        {
          "code": "2589",
          "label": "2589 Bali",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2589.jpg",
          "texture": "media/truly/fabrics/2589.jpg",
          "tile": 3.2,
          "color": "#7883b0",
          "upcharge": 20
        },
        {
          "code": "2570",
          "label": "2570 Graphene",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2570.jpg",
          "texture": "media/truly/fabrics/2570.jpg",
          "tile": 3.2,
          "color": "#292727",
          "upcharge": 20
        },
        {
          "code": "2571",
          "label": "2571 Basalt",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2571.jpg",
          "texture": "media/truly/fabrics/2571.jpg",
          "tile": 3.2,
          "color": "#41444d",
          "upcharge": 20
        },
        {
          "code": "2574",
          "label": "2574 Kelvin",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2574.jpg",
          "texture": "media/truly/fabrics/2574.jpg",
          "tile": 3.2,
          "color": "#132741",
          "upcharge": 20
        },
        {
          "code": "2577",
          "label": "2577 Molten",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2577.jpg",
          "texture": "media/truly/fabrics/2577.jpg",
          "tile": 3.2,
          "color": "#850514",
          "upcharge": 20
        },
        {
          "code": "2582",
          "label": "2582 Salina",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2582.jpg",
          "texture": "media/truly/fabrics/2582.jpg",
          "tile": 3.2,
          "color": "#808483",
          "upcharge": 20
        },
        {
          "code": "2585",
          "label": "2585 Milos",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2585.jpg",
          "texture": "media/truly/fabrics/2585.jpg",
          "tile": 3.2,
          "color": "#6c8a98",
          "upcharge": 20
        },
        {
          "code": "2588",
          "label": "2588 Etna",
          "grade": "Grade 2",
          "pattern": "SoftSit",
          "image": "media/truly/fabrics/2588.jpg",
          "texture": "media/truly/fabrics/2588.jpg",
          "tile": 3.2,
          "color": "#b7ba8f",
          "upcharge": 20
        },
        {
          "code": "3800",
          "label": "3800 Bae",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3800.jpg",
          "texture": "media/truly/fabrics/3800.jpg",
          "tile": 3.2,
          "color": "#36322f",
          "upcharge": 40
        },
        {
          "code": "3802",
          "label": "3802 Deary",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3802.jpg",
          "texture": "media/truly/fabrics/3802.jpg",
          "tile": 3.2,
          "color": "#797572",
          "upcharge": 40
        },
        {
          "code": "3803",
          "label": "3803 Honey",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3803.jpg",
          "texture": "media/truly/fabrics/3803.jpg",
          "tile": 3.2,
          "color": "#bf9146",
          "upcharge": 40
        },
        {
          "code": "3804",
          "label": "3804 Bubs",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3804.jpg",
          "texture": "media/truly/fabrics/3804.jpg",
          "tile": 3.2,
          "color": "#364a67",
          "upcharge": 40
        },
        {
          "code": "3806",
          "label": "3806 Cupcake",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3806.jpg",
          "texture": "media/truly/fabrics/3806.jpg",
          "tile": 3.2,
          "color": "#9b8f81",
          "upcharge": 40
        },
        {
          "code": "3807",
          "label": "3807 Amore",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3807.jpg",
          "texture": "media/truly/fabrics/3807.jpg",
          "tile": 3.2,
          "color": "#952529",
          "upcharge": 40
        },
        {
          "code": "3808",
          "label": "3808 Darling",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3808.jpg",
          "texture": "media/truly/fabrics/3808.jpg",
          "tile": 3.2,
          "color": "#647f7b",
          "upcharge": 40
        },
        {
          "code": "3809",
          "label": "3809 Cutie",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3809.jpg",
          "texture": "media/truly/fabrics/3809.jpg",
          "tile": 3.2,
          "color": "#5a4049",
          "upcharge": 40
        },
        {
          "code": "3810",
          "label": "3810 Sweetie",
          "grade": "Grade 3",
          "pattern": "Beau",
          "image": "media/truly/fabrics/3810.jpg",
          "texture": "media/truly/fabrics/3810.jpg",
          "tile": 3.2,
          "color": "#b24d53",
          "upcharge": 40
        },
        {
          "code": "3900",
          "label": "3900 Honeymoon",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3900.jpg",
          "texture": "media/truly/fabrics/3900.jpg",
          "tile": 3.2,
          "color": "#433a33",
          "upcharge": 40
        },
        {
          "code": "3901",
          "label": "3901 Vows",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3901.jpg",
          "texture": "media/truly/fabrics/3901.jpg",
          "tile": 3.2,
          "color": "#5a574e",
          "upcharge": 40
        },
        {
          "code": "3902",
          "label": "3902 Veil",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3902.jpg",
          "texture": "media/truly/fabrics/3902.jpg",
          "tile": 3.2,
          "color": "#afada3",
          "upcharge": 40
        },
        {
          "code": "3904",
          "label": "3904 Proposal",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3904.jpg",
          "texture": "media/truly/fabrics/3904.jpg",
          "tile": 3.2,
          "color": "#393939",
          "upcharge": 40
        },
        {
          "code": "3905",
          "label": "3905 Garter",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3905.jpg",
          "texture": "media/truly/fabrics/3905.jpg",
          "tile": 3.2,
          "color": "#354c62",
          "upcharge": 40
        },
        {
          "code": "3906",
          "label": "3906 Toast",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3906.jpg",
          "texture": "media/truly/fabrics/3906.jpg",
          "tile": 3.2,
          "color": "#493c36",
          "upcharge": 40
        },
        {
          "code": "3908",
          "label": "3908 Bouquet",
          "grade": "Grade 3",
          "pattern": "Bliss",
          "image": "media/truly/fabrics/3908.jpg",
          "texture": "media/truly/fabrics/3908.jpg",
          "tile": 3.2,
          "color": "#676534",
          "upcharge": 40
        },
        {
          "code": "3P30",
          "label": "3P30 Noir",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P30.jpg",
          "texture": "media/truly/fabrics/3P30.jpg",
          "tile": 3.2,
          "color": "#292929",
          "upcharge": 40
        },
        {
          "code": "3P31",
          "label": "3P31 Academy",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P31.jpg",
          "texture": "media/truly/fabrics/3P31.jpg",
          "tile": 3.2,
          "color": "#4e4f4a",
          "upcharge": 40
        },
        {
          "code": "3P32",
          "label": "3P32 Ensemble",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P32.jpg",
          "texture": "media/truly/fabrics/3P32.jpg",
          "tile": 3.2,
          "color": "#736a69",
          "upcharge": 40
        },
        {
          "code": "3P33",
          "label": "3P33 Icon",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P33.jpg",
          "texture": "media/truly/fabrics/3P33.jpg",
          "tile": 3.2,
          "color": "#4e4137",
          "upcharge": 40
        },
        {
          "code": "3P34",
          "label": "3P34 Blockbuster",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P34.jpg",
          "texture": "media/truly/fabrics/3P34.jpg",
          "tile": 3.2,
          "color": "#22374c",
          "upcharge": 40
        },
        {
          "code": "3P36",
          "label": "3P36 Cue",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P36.jpg",
          "texture": "media/truly/fabrics/3P36.jpg",
          "tile": 3.2,
          "color": "#907f6d",
          "upcharge": 40
        },
        {
          "code": "3P37",
          "label": "3P37 Thriller",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P37.jpg",
          "texture": "media/truly/fabrics/3P37.jpg",
          "tile": 3.2,
          "color": "#492d29",
          "upcharge": 40
        },
        {
          "code": "3P38",
          "label": "3P38 Cameo",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P38.jpg",
          "texture": "media/truly/fabrics/3P38.jpg",
          "tile": 3.2,
          "color": "#73754e",
          "upcharge": 40
        },
        {
          "code": "3P40",
          "label": "3P40 Casablanca",
          "grade": "Grade 3",
          "pattern": "Cinema",
          "image": "media/truly/fabrics/3P40.jpg",
          "texture": "media/truly/fabrics/3P40.jpg",
          "tile": 3.2,
          "color": "#fafbf6",
          "upcharge": 40
        },
        {
          "code": "3V80",
          "label": "3V80 Houdini",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V80.jpg",
          "texture": "media/truly/fabrics/3V80.jpg",
          "tile": 3.2,
          "color": "#242424",
          "upcharge": 40
        },
        {
          "code": "3V81",
          "label": "3V81 Teller",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V81.jpg",
          "texture": "media/truly/fabrics/3V81.jpg",
          "tile": 3.2,
          "color": "#333333",
          "upcharge": 40
        },
        {
          "code": "3V83",
          "label": "3V83 Blaine",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V83.jpg",
          "texture": "media/truly/fabrics/3V83.jpg",
          "tile": 3.2,
          "color": "#b7452d",
          "upcharge": 40
        },
        {
          "code": "3V84",
          "label": "3V84 Penn",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V84.jpg",
          "texture": "media/truly/fabrics/3V84.jpg",
          "tile": 3.2,
          "color": "#1e2829",
          "upcharge": 40
        },
        {
          "code": "3V85",
          "label": "3V85 Roy",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V85.jpg",
          "texture": "media/truly/fabrics/3V85.jpg",
          "tile": 3.2,
          "color": "#c9d2d9",
          "upcharge": 40
        },
        {
          "code": "3V86",
          "label": "3V86 Copperfield",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V86.jpg",
          "texture": "media/truly/fabrics/3V86.jpg",
          "tile": 3.2,
          "color": "#736250",
          "upcharge": 40
        },
        {
          "code": "3V87",
          "label": "3V87 Burton",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V87.jpg",
          "texture": "media/truly/fabrics/3V87.jpg",
          "tile": 3.2,
          "color": "#4a2021",
          "upcharge": 40
        },
        {
          "code": "3V88",
          "label": "3V88 Siegfried",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V88.jpg",
          "texture": "media/truly/fabrics/3V88.jpg",
          "tile": 3.2,
          "color": "#7899a2",
          "upcharge": 40
        },
        {
          "code": "3V89",
          "label": "3V89 Angel",
          "grade": "Grade 3",
          "pattern": "Illusion",
          "image": "media/truly/fabrics/3V89.jpg",
          "texture": "media/truly/fabrics/3V89.jpg",
          "tile": 3.2,
          "color": "#412231",
          "upcharge": 40
        },
        {
          "code": "3V50",
          "label": "3V50 Cats",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V50.jpg",
          "texture": "media/truly/fabrics/3V50.jpg",
          "tile": 3.2,
          "color": "#232323",
          "upcharge": 40
        },
        {
          "code": "3V52",
          "label": "3V52 Chicago",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V52.jpg",
          "texture": "media/truly/fabrics/3V52.jpg",
          "tile": 3.2,
          "color": "#505c6c",
          "upcharge": 40
        },
        {
          "code": "3V53",
          "label": "3V53 Grease",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V53.jpg",
          "texture": "media/truly/fabrics/3V53.jpg",
          "tile": 3.2,
          "color": "#392c26",
          "upcharge": 40
        },
        {
          "code": "3V54",
          "label": "3V54 Frozen",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V54.jpg",
          "texture": "media/truly/fabrics/3V54.jpg",
          "tile": 3.2,
          "color": "#206285",
          "upcharge": 40
        },
        {
          "code": "3V55",
          "label": "3V55 Aida",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V55.jpg",
          "texture": "media/truly/fabrics/3V55.jpg",
          "tile": 3.2,
          "color": "#1f2e47",
          "upcharge": 40
        },
        {
          "code": "3V56",
          "label": "3V56 Hamilton",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V56.jpg",
          "texture": "media/truly/fabrics/3V56.jpg",
          "tile": 3.2,
          "color": "#a18e86",
          "upcharge": 40
        },
        {
          "code": "3V57",
          "label": "3V57 Phantom",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V57.jpg",
          "texture": "media/truly/fabrics/3V57.jpg",
          "tile": 3.2,
          "color": "#4b2632",
          "upcharge": 40
        },
        {
          "code": "3V58",
          "label": "3V58 Shrek",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V58.jpg",
          "texture": "media/truly/fabrics/3V58.jpg",
          "tile": 3.2,
          "color": "#a4a563",
          "upcharge": 40
        },
        {
          "code": "3V59",
          "label": "3V59 Fame",
          "grade": "Grade 3",
          "pattern": "Stage",
          "image": "media/truly/fabrics/3V59.jpg",
          "texture": "media/truly/fabrics/3V59.jpg",
          "tile": 3.2,
          "color": "#a83319",
          "upcharge": 40
        },
        {
          "code": "3702",
          "label": "3702 Roses",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3702.jpg",
          "texture": "media/truly/fabrics/3702.jpg",
          "tile": 3.2,
          "color": "#9b8368",
          "upcharge": 40
        },
        {
          "code": "3703",
          "label": "3703 Forever",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3703.jpg",
          "texture": "media/truly/fabrics/3703.jpg",
          "tile": 3.2,
          "color": "#91835e",
          "upcharge": 40
        },
        {
          "code": "3704",
          "label": "3704 Soulmate",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3704.jpg",
          "texture": "media/truly/fabrics/3704.jpg",
          "tile": 3.2,
          "color": "#748788",
          "upcharge": 40
        },
        {
          "code": "3706",
          "label": "3706 Mine",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3706.jpg",
          "texture": "media/truly/fabrics/3706.jpg",
          "tile": 3.2,
          "color": "#8e8674",
          "upcharge": 40
        },
        {
          "code": "3707",
          "label": "3707 Cupid",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3707.jpg",
          "texture": "media/truly/fabrics/3707.jpg",
          "tile": 3.2,
          "color": "#854a42",
          "upcharge": 40
        },
        {
          "code": "3708",
          "label": "3708 Crush",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3708.jpg",
          "texture": "media/truly/fabrics/3708.jpg",
          "tile": 3.2,
          "color": "#47654c",
          "upcharge": 40
        },
        {
          "code": "3709",
          "label": "3709 Hearts",
          "grade": "Grade 3",
          "pattern": "XOX",
          "image": "media/truly/fabrics/3709.jpg",
          "texture": "media/truly/fabrics/3709.jpg",
          "tile": 3.2,
          "color": "#8c7974",
          "upcharge": 40
        },
        {
          "code": "4V10",
          "label": "4V10 Cinder",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V10.jpg",
          "texture": "media/truly/fabrics/4V10.jpg",
          "tile": 3.2,
          "color": "#79797d",
          "upcharge": 60
        },
        {
          "code": "4V12",
          "label": "4V12 Grass",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V12.jpg",
          "texture": "media/truly/fabrics/4V12.jpg",
          "tile": 3.2,
          "color": "#aeab82",
          "upcharge": 60
        },
        {
          "code": "4V13",
          "label": "4V13 Ahoy",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V13.jpg",
          "texture": "media/truly/fabrics/4V13.jpg",
          "tile": 3.2,
          "color": "#ad9b94",
          "upcharge": 60
        },
        {
          "code": "4V14",
          "label": "4V14 Cori",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V14.jpg",
          "texture": "media/truly/fabrics/4V14.jpg",
          "tile": 3.2,
          "color": "#747d84",
          "upcharge": 60
        },
        {
          "code": "4V15",
          "label": "4V15 Fjord",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V15.jpg",
          "texture": "media/truly/fabrics/4V15.jpg",
          "tile": 3.2,
          "color": "#7998a9",
          "upcharge": 60
        },
        {
          "code": "4V16",
          "label": "4V16 Twine",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V16.jpg",
          "texture": "media/truly/fabrics/4V16.jpg",
          "tile": 3.2,
          "color": "#d8cbad",
          "upcharge": 60
        },
        {
          "code": "4V17",
          "label": "4V17 Koi",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V17.jpg",
          "texture": "media/truly/fabrics/4V17.jpg",
          "tile": 3.2,
          "color": "#db7a60",
          "upcharge": 60
        },
        {
          "code": "4V18",
          "label": "4V18 Hemlock",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V18.jpg",
          "texture": "media/truly/fabrics/4V18.jpg",
          "tile": 3.2,
          "color": "#699088",
          "upcharge": 60
        },
        {
          "code": "4V19",
          "label": "4V19 Mystic",
          "grade": "Grade 4",
          "pattern": "Hopsack",
          "image": "media/truly/fabrics/4V19.jpg",
          "texture": "media/truly/fabrics/4V19.jpg",
          "tile": 3.2,
          "color": "#92878f",
          "upcharge": 60
        },
        {
          "code": "4500",
          "label": "4500 Ink",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4500.jpg",
          "texture": "media/truly/fabrics/4500.jpg",
          "tile": 3.2,
          "color": "#1c1115",
          "upcharge": 60
        },
        {
          "code": "4501",
          "label": "4501 Graphite",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4501.jpg",
          "texture": "media/truly/fabrics/4501.jpg",
          "tile": 3.2,
          "color": "#3e3a37",
          "upcharge": 60
        },
        {
          "code": "4504",
          "label": "4504 Navy",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4504.jpg",
          "texture": "media/truly/fabrics/4504.jpg",
          "tile": 3.2,
          "color": "#201f41",
          "upcharge": 60
        },
        {
          "code": "4507",
          "label": "4507 Flame",
          "grade": "Grade 4",
          "pattern": "Rocket",
          "image": "media/truly/fabrics/4507.jpg",
          "texture": "media/truly/fabrics/4507.jpg",
          "tile": 3.2,
          "color": "#9c0a15",
          "upcharge": 60
        },
        {
          "code": "4C00",
          "label": "4C00 Jet",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C00.jpg",
          "texture": "media/truly/fabrics/4C00.jpg",
          "tile": 3.2,
          "color": "#2d2926",
          "upcharge": 60
        },
        {
          "code": "4C04",
          "label": "4C04 Indigo",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C04.jpg",
          "texture": "media/truly/fabrics/4C04.jpg",
          "tile": 3.2,
          "color": "#3d4254",
          "upcharge": 60
        },
        {
          "code": "4C01",
          "label": "4C01 Gunmetal",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C01.jpg",
          "texture": "media/truly/fabrics/4C01.jpg",
          "tile": 3.2,
          "color": "#4a4849",
          "upcharge": 60
        },
        {
          "code": "4C02",
          "label": "4C02 Platinum",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C02.jpg",
          "texture": "media/truly/fabrics/4C02.jpg",
          "tile": 3.2,
          "color": "#ada8a3",
          "upcharge": 60
        },
        {
          "code": "4C03",
          "label": "4C03 Syracuse",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C03.jpg",
          "texture": "media/truly/fabrics/4C03.jpg",
          "tile": 3.2,
          "color": "#bb5438",
          "upcharge": 60
        },
        {
          "code": "4C05",
          "label": "4C05 Vesper",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C05.jpg",
          "texture": "media/truly/fabrics/4C05.jpg",
          "tile": 3.2,
          "color": "#787575",
          "upcharge": 60
        },
        {
          "code": "4C06",
          "label": "4C06 Oat",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C06.jpg",
          "texture": "media/truly/fabrics/4C06.jpg",
          "tile": 3.2,
          "color": "#c7b9a3",
          "upcharge": 60
        },
        {
          "code": "4C07",
          "label": "4C07 Russet",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C07.jpg",
          "texture": "media/truly/fabrics/4C07.jpg",
          "tile": 3.2,
          "color": "#952b2a",
          "upcharge": 60
        },
        {
          "code": "4C08",
          "label": "4C08 Sorrel",
          "grade": "Grade 4",
          "pattern": "Cover Cloth",
          "image": "media/truly/fabrics/4C08.jpg",
          "texture": "media/truly/fabrics/4C08.jpg",
          "tile": 3.2,
          "color": "#999744",
          "upcharge": 60
        },
        {
          "code": "5700",
          "label": "5700 Gehry",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5700.jpg",
          "texture": "media/truly/fabrics/5700.jpg",
          "tile": 3.2,
          "color": "#3a3e41",
          "upcharge": 80
        },
        {
          "code": "5701",
          "label": "5701 Gaudi",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5701.jpg",
          "texture": "media/truly/fabrics/5701.jpg",
          "tile": 3.2,
          "color": "#63636c",
          "upcharge": 80
        },
        {
          "code": "5702",
          "label": "5702 Kahn",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5702.jpg",
          "texture": "media/truly/fabrics/5702.jpg",
          "tile": 3.2,
          "color": "#8a929b",
          "upcharge": 80
        },
        {
          "code": "5704",
          "label": "5704 Meier",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5704.jpg",
          "texture": "media/truly/fabrics/5704.jpg",
          "tile": 3.2,
          "color": "#2d3749",
          "upcharge": 80
        },
        {
          "code": "5705",
          "label": "5705 Pei",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5705.jpg",
          "texture": "media/truly/fabrics/5705.jpg",
          "tile": 3.2,
          "color": "#335472",
          "upcharge": 80
        },
        {
          "code": "5706",
          "label": "5706 Yamasaki",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5706.jpg",
          "texture": "media/truly/fabrics/5706.jpg",
          "tile": 3.2,
          "color": "#8e7d6c",
          "upcharge": 80
        },
        {
          "code": "5708",
          "label": "5708 Hadid",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5708.jpg",
          "texture": "media/truly/fabrics/5708.jpg",
          "tile": 3.2,
          "color": "#949777",
          "upcharge": 80
        },
        {
          "code": "5709",
          "label": "5709 Wright",
          "grade": "Grade 5",
          "pattern": "Architect",
          "image": "media/truly/fabrics/5709.jpg",
          "texture": "media/truly/fabrics/5709.jpg",
          "tile": 3.2,
          "color": "#3c2327",
          "upcharge": 80
        },
        {
          "code": "5501",
          "label": "5501 Flint",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5501.jpg",
          "texture": "media/truly/fabrics/5501.jpg",
          "tile": 3.2,
          "color": "#151515",
          "upcharge": 80
        },
        {
          "code": "5502",
          "label": "5502 Monarch",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5502.jpg",
          "texture": "media/truly/fabrics/5502.jpg",
          "tile": 3.2,
          "color": "#181a27",
          "upcharge": 80
        },
        {
          "code": "5503",
          "label": "5503 Smoke",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5503.jpg",
          "texture": "media/truly/fabrics/5503.jpg",
          "tile": 3.2,
          "color": "#525252",
          "upcharge": 80
        },
        {
          "code": "5506",
          "label": "5506 Cappuchino",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5506.jpg",
          "texture": "media/truly/fabrics/5506.jpg",
          "tile": 3.2,
          "color": "#7a6b54",
          "upcharge": 80
        },
        {
          "code": "5512",
          "label": "5512 Xanadu",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5512.jpg",
          "texture": "media/truly/fabrics/5512.jpg",
          "tile": 3.2,
          "color": "#83865a",
          "upcharge": 80
        },
        {
          "code": "5515",
          "label": "5515 Baltic",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5515.jpg",
          "texture": "media/truly/fabrics/5515.jpg",
          "tile": 3.2,
          "color": "#303f56",
          "upcharge": 80
        },
        {
          "code": "5539",
          "label": "5539 Wine",
          "grade": "Grade 5",
          "pattern": "Comfortknit Solids",
          "image": "media/truly/fabrics/5539.jpg",
          "texture": "media/truly/fabrics/5539.jpg",
          "tile": 3.2,
          "color": "#1d090b",
          "upcharge": 80
        },
        {
          "code": "5200",
          "label": "5200 Hades",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5200.jpg",
          "texture": "media/truly/fabrics/5200.jpg",
          "tile": 3.2,
          "color": "#1b1b1b",
          "upcharge": 80
        },
        {
          "code": "5201",
          "label": "5201 Persephone",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5201.jpg",
          "texture": "media/truly/fabrics/5201.jpg",
          "tile": 3.2,
          "color": "#6a6260",
          "upcharge": 80
        },
        {
          "code": "5202",
          "label": "5202 Perseus",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5202.jpg",
          "texture": "media/truly/fabrics/5202.jpg",
          "tile": 3.2,
          "color": "#beb8a2",
          "upcharge": 80
        },
        {
          "code": "5203",
          "label": "5203 Hermes",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5203.jpg",
          "texture": "media/truly/fabrics/5203.jpg",
          "tile": 3.2,
          "color": "#fd5e0b",
          "upcharge": 80
        },
        {
          "code": "5204",
          "label": "5204 Poseidon",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5204.jpg",
          "texture": "media/truly/fabrics/5204.jpg",
          "tile": 3.2,
          "color": "#0e183e",
          "upcharge": 80
        },
        {
          "code": "5205",
          "label": "5205 Zeus",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5205.jpg",
          "texture": "media/truly/fabrics/5205.jpg",
          "tile": 3.2,
          "color": "#2193a7",
          "upcharge": 80
        },
        {
          "code": "5206",
          "label": "5206 Hercules",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5206.jpg",
          "texture": "media/truly/fabrics/5206.jpg",
          "tile": 3.2,
          "color": "#3d2a23",
          "upcharge": 80
        },
        {
          "code": "5207",
          "label": "5207 Ares",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5207.jpg",
          "texture": "media/truly/fabrics/5207.jpg",
          "tile": 3.2,
          "color": "#75271b",
          "upcharge": 80
        },
        {
          "code": "5208",
          "label": "5208 Medusa",
          "grade": "Grade 5",
          "pattern": "Myth",
          "image": "media/truly/fabrics/5208.jpg",
          "texture": "media/truly/fabrics/5208.jpg",
          "tile": 3.2,
          "color": "#7baa20",
          "upcharge": 80
        },
        {
          "code": "LBLK",
          "label": "LBLK Evita Black",
          "grade": "Leather LG1",
          "pattern": "LG1-Evita Leather",
          "image": "media/truly/fabrics/LBLK.jpg",
          "texture": "media/truly/fabrics/LBLK.jpg",
          "tile": 2.6,
          "color": "#212126",
          "upcharge": 145
        },
        {
          "code": "LSTN",
          "label": "LSTN Evita Stone",
          "grade": "Leather LG1",
          "pattern": "LG1-Evita Leather",
          "image": "media/truly/fabrics/LSTN.jpg",
          "texture": "media/truly/fabrics/LSTN.jpg",
          "tile": 2.6,
          "color": "#7b796c",
          "upcharge": 145
        },
        {
          "code": "LVAN",
          "label": "LVAN Evita Vanilla",
          "grade": "Leather LG1",
          "pattern": "LG1-Evita Leather",
          "image": "media/truly/fabrics/LVAN.jpg",
          "texture": "media/truly/fabrics/LVAN.jpg",
          "tile": 2.6,
          "color": "#b49d7d",
          "upcharge": 145
        },
        {
          "code": "LWHT",
          "label": "LWHT Evita White",
          "grade": "Leather LG1",
          "pattern": "LG1-Evita Leather",
          "image": "media/truly/fabrics/LWHT.jpg",
          "texture": "media/truly/fabrics/LWHT.jpg",
          "tile": 2.6,
          "color": "#d6d2c8",
          "upcharge": 145
        },
        {
          "code": "LDEL",
          "label": "LDEL Lena Delphina",
          "grade": "Leather LG2",
          "pattern": "LG2-Lena",
          "image": "media/truly/fabrics/LDEL.jpg",
          "texture": "media/truly/fabrics/LDEL.jpg",
          "tile": 2.6,
          "color": "#665950",
          "upcharge": 160
        },
        {
          "code": "LLUT",
          "label": "LLUT Lena Lutra",
          "grade": "Leather LG2",
          "pattern": "LG2-Lena",
          "image": "media/truly/fabrics/LLUT.jpg",
          "texture": "media/truly/fabrics/LLUT.jpg",
          "tile": 2.6,
          "color": "#3e2918",
          "upcharge": 160
        },
        {
          "code": "LORC",
          "label": "LORC Orca",
          "grade": "Leather LG2",
          "pattern": "LG2-Lena",
          "image": "media/truly/fabrics/LORC.jpg",
          "texture": "media/truly/fabrics/LORC.jpg",
          "tile": 2.6,
          "color": "#1d1d1d",
          "upcharge": 160
        },
        {
          "code": "LMIT",
          "label": "LMIT Vulcano Mithril",
          "grade": "Leather LG3",
          "pattern": "LG3-Vulcano",
          "image": "media/truly/fabrics/LMIT.jpg",
          "texture": "media/truly/fabrics/LMIT.jpg",
          "tile": 2.6,
          "color": "#777873",
          "upcharge": 175
        },
        {
          "code": "LSTG",
          "label": "LSTG Vulcano Sting",
          "grade": "Leather LG3",
          "pattern": "LG3-Vulcano",
          "image": "media/truly/fabrics/LSTG.jpg",
          "texture": "media/truly/fabrics/LSTG.jpg",
          "tile": 2.6,
          "color": "#181c1b",
          "upcharge": 175
        }
      ]
    },
    {
      "key": "mechanism",
      "label": "Control",
      "point": [
        0.5,
        0.64
      ],
      "note": "The control under the seat sets how the chair reclines and adjusts.",
      "options": [
        {
          "code": "0",
          "label": "Simple Synchro (-0)",
          "upcharge": 0,
          "image": "media/truly/options/mech-0.webp",
          "note": "Seat Height · Seat Slider · 1 Position Tilt Lock (push in to engage) · Tilt Tension"
        },
        {
          "code": "1",
          "label": "Management Synchro (-1)",
          "upcharge": 50,
          "image": "media/truly/options/mech-1.webp",
          "note": "Seat Height · Seat Slider · 3 Position Tilt Lock* · Tilt Tension  *Positive Back Release After unlocking the (C.)Tilt Lock lever, lean into the backrest to release the tilt lock & resume normal tilt recline motion."
        },
        {
          "code": "2",
          "label": "Executive Synchro (-2)",
          "upcharge": 158,
          "image": "media/truly/options/mech-2.webp",
          "note": "Seat Height · Seat Slider · 5 position Tilt Lock · Tilt Tension (telescopes out / in) · Independent Back Angle"
        },
        {
          "code": "4a",
          "label": "Quick-Adjust Synchro (Simple) (-4a)",
          "upcharge": 103,
          "image": "media/truly/options/mech-4a.webp",
          "note": "Seat Height · Seat Slider · 5-Tilt Range Limiter Positions · 7-Tilt Tension Quick Adjust Settings"
        },
        {
          "code": "4b",
          "label": "Quick-Adjust Synchro (Advanced) (-4b)",
          "upcharge": 142,
          "image": "media/truly/options/mech-4b.webp",
          "note": "Seat Height · Seat Slider · 5-Tilt Range Limiter Positions · 7-Tilt Tension Quick Adjust Settings · Independent Back Angle · Forward Seat Angle (for perching & back relief)"
        },
        {
          "code": "6",
          "label": "Body-Activated Motion (-6)",
          "upcharge": 50,
          "image": "media/truly/options/mech-6.webp",
          "note": "Seat Height · Seat Slider · 3 Position Tilt Lock*  Note: This model operates based on user body weight. (No Tilt Tension Adjustment)  *Positive Back Release After unlocking the (C.)Tilt Lock lever, lean into the backrest to release the tilt lock & resume normal tilt recline motion."
        },
        {
          "code": "7b",
          "label": "Simple Multi-Function (-7b)",
          "upcharge": 39,
          "image": "media/truly/options/mech-7b.webp",
          "note": "Seat Height · Seat Slider · Seat/BackTilt and Lock · Independent Back Angle"
        },
        {
          "code": "8b",
          "label": "Full Multi-Function (-8b)",
          "upcharge": 89,
          "image": "media/truly/options/mech-8b.webp",
          "note": "Seat Height · Seat Slider · Seat/BackTilt and Lock · Independent Back Angle · Tilt Tension · Forward Seat Angle (for perching & back relief)"
        }
      ]
    },
    {
      "key": "arms",
      "label": "Arms",
      "point": [
        0.8,
        0.42
      ],
      "note": "All 38 arm frames OM lists for Truly., plus armless.",
      "options": [
        {
          "code": "N",
          "label": "No Arms (N)",
          "upcharge": 0,
          "image": "media/truly/options/NoArms_Truly.webp",
          "geometry": "N"
        },
        {
          "code": "AR81",
          "label": "AR81 · 1D motion",
          "upcharge": 210,
          "image": "media/truly/options/AR81.webp",
          "geometry": "AR81",
          "note": "1D MOTION: Width adjustable, fixed height polished aluminum loop top arm"
        },
        {
          "code": "AR82BLK",
          "label": "AR82-BLK · Fixed",
          "upcharge": 195,
          "image": "media/truly/options/AR82-BLK.webp",
          "geometry": "AR82BLK",
          "note": "FIXED ARMS: Black powdercoated reverse cantilever with standard OM black leather arm pads"
        },
        {
          "code": "AR82PLH",
          "label": "AR82-PLH · Fixed",
          "upcharge": 210,
          "image": "media/truly/options/AR82-PLH.webp",
          "geometry": "AR82PLH",
          "note": "FIXED ARMS: Polished aluminum reverse cantilever with standard OM black leather arm pads"
        },
        {
          "code": "AR485",
          "label": "AR485 · 3D motion",
          "upcharge": 365,
          "image": "media/truly/options/AR485.webp",
          "geometry": "AR485",
          "note": "3D MOTION: Height and width adjustable polished aluminum loop top arms with pivoting motion"
        },
        {
          "code": "JR39",
          "label": "JR39 · 2D motion",
          "upcharge": 125,
          "image": "media/truly/options/JR39.webp",
          "geometry": "KR200",
          "note": "2D MOTION: Height and width adjustable forward slanting T-arms with soft touch width adjustment trigger"
        },
        {
          "code": "JR39M",
          "label": "JR39M · 2D motion",
          "upcharge": 170,
          "image": "media/truly/options/JR39M.webp",
          "geometry": "KR200",
          "note": "2D MOTION: Height and width adjustable forward slanting T-arms with soft touch width adjustment trigger"
        },
        {
          "code": "JR49",
          "label": "JR49 · 4D motion",
          "upcharge": 215,
          "image": "media/truly/options/JR49.webp",
          "geometry": "KR200",
          "note": "4D MOTION: Height and width adjustable, forward slanting T-arms with soft touch width adjustment trigger, fore-aft, side-side and inward pivoting arm tops (RP-45)"
        },
        {
          "code": "JR59",
          "label": "JR59 · 4D+ Motion",
          "upcharge": 225,
          "image": "media/truly/options/JR59.webp",
          "geometry": "KR200",
          "note": "4D+ MOTION: Height and width adjustable, forward slanting T-arms with soft touch width adjustment and 6-way ultra adjustable, omni directional arm top (RP-50)"
        },
        {
          "code": "JR69",
          "label": "JR69 · 4D motion",
          "upcharge": 215,
          "image": "media/truly/options/JR69.webp",
          "geometry": "KR200",
          "note": "4D MOTION: Height and width adjustable, forward slanting T-arm with soft touch width adjustment trigger, lockable arm top, fore-aft, sideside, pivoting arm top (RP-65)"
        },
        {
          "code": "KR21",
          "label": "KR21 · 1D motion",
          "upcharge": 70,
          "image": "media/truly/options/KR-21.webp",
          "geometry": "KR21",
          "note": "1D MOTION: Fixed width, turn-knob height adjustable T-arms"
        },
        {
          "code": "KR23",
          "label": "KR23 · 1D motion",
          "upcharge": 70,
          "image": "media/truly/options/KR23.webp",
          "geometry": "KR23",
          "note": "1D MOTION: Fixed width, height adjustable T-arms"
        },
        {
          "code": "KR2345",
          "label": "KR23-45",
          "upcharge": 160,
          "image": "media/truly/options/KR-23-45.webp",
          "geometry": "KR23"
        },
        {
          "code": "KR2350",
          "label": "KR23-50",
          "upcharge": 170,
          "image": "media/truly/options/KR-23-50.webp",
          "geometry": "KR23"
        },
        {
          "code": "KR2365",
          "label": "KR23-65",
          "upcharge": 160,
          "image": "media/truly/options/KR-23-65.webp",
          "geometry": "KR23"
        },
        {
          "code": "KR300",
          "label": "KR300 · 2D motion, Tall Height",
          "upcharge": 125,
          "image": "media/truly/options/KR300.webp",
          "geometry": "KR300",
          "note": "2D MOTION | TALL Height: Height and width adjustable, removable T-arms with natural grip control"
        },
        {
          "code": "KR300M",
          "label": "KR300M · 2D motion, Tall Height",
          "upcharge": 170,
          "image": "media/truly/options/KR-300-M.webp",
          "geometry": "KR300",
          "note": "2D MOTION | TALL Height: Height and width adjustable, removable T-arms with natural grip control"
        },
        {
          "code": "KR30045",
          "label": "KR300-45 · 4D motion, Tall Height",
          "upcharge": 215,
          "image": "media/truly/options/KR300-45.webp",
          "geometry": "KR300",
          "note": "4D MOTION | TALL Height: Height and width adjustable, removable T-arms with fore-aft, side-side, and inward pivoting arm top (RP-45)"
        },
        {
          "code": "KR30050",
          "label": "KR300-50 (formerly KR-600) · 4D+ Motion, Tall Height",
          "upcharge": 225,
          "image": "media/truly/options/KR300-45.webp",
          "geometry": "KR300",
          "note": "4D+ MOTION | TALL Height: Height and width adjustable, removable T-arms with 6-way ultra adjustable, omni directional arm top (RP-50)"
        },
        {
          "code": "KR30065",
          "label": "KR300-65 · 4D motion, Tall Height",
          "upcharge": 215,
          "image": "media/truly/options/KR300-65.webp",
          "geometry": "KR300",
          "note": "4D MOTION | TALL Height: Height and width adjustable, removable T-arms with lockable arm top, fore-aft, side-side, pivoting arm top (RP-65)"
        },
        {
          "code": "KR25",
          "label": "KR25 · 1D motion",
          "upcharge": 70,
          "image": "media/truly/options/KR25.webp",
          "geometry": "KR23",
          "note": "1D MOTION: Fixed width, height adjustable T-arms featuring natural grip control"
        },
        {
          "code": "KR25M",
          "label": "KR25M · 1D motion",
          "upcharge": 115,
          "image": "media/truly/options/KR25M.webp",
          "geometry": "KR23",
          "note": "1D MOTION: Fixed width, height adjustable T-arms featuring natural grip control"
        },
        {
          "code": "KR2545",
          "label": "KR25-45",
          "upcharge": 160,
          "image": "media/truly/options/KR25-45.webp",
          "geometry": "KR23"
        },
        {
          "code": "KR2550",
          "label": "KR25-50",
          "upcharge": 170,
          "image": "media/truly/options/KR25-50.webp",
          "geometry": "KR23"
        },
        {
          "code": "KR2565",
          "label": "KR25-65",
          "upcharge": 160,
          "image": "media/truly/options/KR25-65.webp",
          "geometry": "KR23"
        },
        {
          "code": "KR100M",
          "label": "KR100M (formerly KR-240M) · 2D motion, Low Height",
          "upcharge": 170,
          "image": "media/truly/options/KR240M.webp",
          "geometry": "KR100",
          "note": "2D MOTION | LOW Height: Height and width adjustable, removable T-arms with natural grip control and Memosoft arm pads"
        },
        {
          "code": "KR10045",
          "label": "KR100-45 (formerly KR-445) · 4D motion, Low Height",
          "upcharge": 215,
          "image": "media/truly/options/KR-100-45.webp",
          "geometry": "KR100",
          "note": "4D MOTION | LOW Height: Height and width adjustable, removable T-arms with fore-aft, side-side, and inward pivoting arm top (RP-45)"
        },
        {
          "code": "KR10050",
          "label": "KR100-50 (formerly KR-540) · 4D+ Motion, Low Height",
          "upcharge": 225,
          "image": "media/truly/options/KR540.webp",
          "geometry": "KR100",
          "note": "4D+ MOTION | LOW Height: Height and width adjustable, removable T-arms with 6-way ultra adjustable, omni directional arm top (RP-50)"
        },
        {
          "code": "KR10065",
          "label": "KR100-65 (formerly KR-465) · 4D motion, Low Height",
          "upcharge": 215,
          "image": "media/truly/options/KR100-65.webp",
          "geometry": "KR100",
          "note": "4D MOTION | LOW Height: Height and width adjustable, removable T-arms with lockable arm top, fore-aft, side-side, pivoting arm top (RP-65)"
        },
        {
          "code": "KR200",
          "label": "KR200 · 2D motion, Average Height",
          "upcharge": 125,
          "image": "media/truly/options/KR200.webp",
          "geometry": "KR200",
          "note": "2D MOTION | AVERAGE Height: Height and width adjustable, removable T-arms with natural grip control"
        },
        {
          "code": "KR200M",
          "label": "KR200M · 2D motion, Average Height",
          "upcharge": 170,
          "image": "media/truly/options/KR-200-M.webp",
          "geometry": "KR200",
          "note": "2D MOTION | AVERAGE Height: Height and width adjustable, removable T-arms with natural grip control"
        },
        {
          "code": "KR20045",
          "label": "KR200-45 · 4D motion, Average Height",
          "upcharge": 215,
          "image": "media/truly/options/KR200-45.webp",
          "geometry": "KR200",
          "note": "4D MOTION | AVERAGE Height: Height and width adjustable, removable T-arms with fore-aft, side-side, and inward pivoting arm top (RP-45)"
        },
        {
          "code": "KR20050",
          "label": "KR200-50 (formerly KR-500) · 4D+ Motion, Average Height",
          "upcharge": 225,
          "image": "media/truly/options/KR500.webp",
          "geometry": "KR200",
          "note": "4D+ MOTION | AVERAGE Height: Height and width adjustable, removable T-arms with 6-way ultra adjustable, omni directional arm top (RP-50 arm tops)"
        },
        {
          "code": "KR20065",
          "label": "KR200-65 · 4D motion, Average Height",
          "upcharge": 215,
          "image": "media/truly/options/KR200-65.webp",
          "geometry": "KR200",
          "note": "4D MOTION | AVERAGE Height: Height and width adjustable, removable T-arms with lockable arm top, fore-aft, side-side, pivoting arm top (RP-65)"
        },
        {
          "code": "KR48",
          "label": "KR48 · Fixed",
          "upcharge": 110,
          "image": "media/truly/options/KR48.webp",
          "geometry": "KR48",
          "note": "FIXED ARMS: Fixed loop arms"
        },
        {
          "code": "JR77",
          "label": "JR77 · 1D motion",
          "upcharge": 100,
          "image": "media/truly/options/JR77.webp",
          "geometry": "KR21",
          "note": "1D MOTION: Fixed width, height adjustable T-arms with molded arm pads"
        },
        {
          "code": "JR77M",
          "label": "JR77M · 1D motion",
          "upcharge": 145,
          "image": "media/truly/options/JR77M.webp",
          "geometry": "KR21",
          "note": "1D MOTION: Fixed width, height adjustable T-arms with molded arm pads"
        },
        {
          "code": "JRBN",
          "label": "JRBN · 1D motion",
          "upcharge": 275,
          "image": "media/truly/options/JRBN.webp",
          "geometry": "KR21",
          "note": "1D MOTION: Fixed width T-arms with fold back feature and trigger-style height control with ballistic nylon upholstered arm pads"
        },
        {
          "code": "JRPD",
          "label": "JRPD · 1D motion",
          "upcharge": 275,
          "image": "media/truly/options/JRPD.webp",
          "geometry": "KR21",
          "note": "1D MOTION: Fixed width T-arms with fold back feature and trigger-style height control with Memosoft arm pads"
        }
      ]
    },
    {
      "key": "base",
      "label": "Base package",
      "point": [
        0.5,
        0.84
      ],
      "note": "Each package pairs a seat height range with a base, yoke and cylinder finish.",
      "options": [
        {
          "code": "XSB",
          "label": "Low, black (XSB) · 15.5\"–19.5\"",
          "upcharge": 0,
          "image": "media/truly/options/XSB.webp",
          "note": "Base 27\" black powdercoated aluminum (27BYS) · Yoke black powdercoat (BLK) · Cylinder 4\" black (4HD) · Casters 55MSTY. Low-height base shape differs from Standard."
        },
        {
          "code": "STDB",
          "label": "Standard, black (STDB) · 17\"–22\"",
          "upcharge": 0,
          "image": "media/truly/options/STDB.webp",
          "note": "Base 27\" black nylon (27BTY) · Yoke black powdercoat (BLK) · Cylinder 5\" black (5BTY) · Casters 55MSTY."
        },
        {
          "code": "XSP",
          "label": "Low, polished (XSP) · 15.5\"–19.5\"",
          "upcharge": 65,
          "image": "media/truly/options/XSP.webp",
          "note": "Base 27\" polished aluminum (27PYS) · Yoke polished aluminum (PLH) · Cylinder 4\" black (4HD) · Casters 55MSTY. Low-height base shape differs from Standard."
        },
        {
          "code": "STDP",
          "label": "Standard, polished (STDP) · 17\"–22\"",
          "upcharge": 30,
          "image": "media/truly/options/STDP.webp",
          "note": "Base 27\" polished aluminum (27PTY) · Yoke polished aluminum (PLH) · Cylinder 5\" chrome (5CTY) · Casters 55MSTY."
        }
      ]
    },
    {
      "key": "yoke",
      "label": "Yoke",
      "note": "The yoke ties the back to the control. Its finish comes with the base package (BLK with black packages, PLH with polished); either can be specified instead at no charge.",
      "options": [
        {
          "code": "PKG",
          "label": "Included with base package",
          "upcharge": 0,
          "image": "media/truly/options/Polished_Aluminum.webp",
          "order": ""
        },
        {
          "code": "BLK",
          "label": "Black Powdercoat (BLK)",
          "upcharge": 0,
          "image": "media/truly/options/Black_Powdercoat.webp"
        },
        {
          "code": "PLH",
          "label": "Polished Aluminum (PLH)",
          "upcharge": 0,
          "image": "media/truly/options/Polished_Aluminum.webp"
        }
      ]
    },
    {
      "key": "cylinder",
      "label": "Cylinder",
      "when": {
        "base": [
          "STDB",
          "STDP"
        ]
      },
      "whenNote": "Applies only with a standard height package (STDB or STDP).",
      "note": "Standard packages can take the taller 5AF cylinder for a 19\"–24\" seat height.",
      "options": [
        {
          "code": "PKG",
          "label": "Included with base package (4HD, 5BTY or 5CTY)",
          "upcharge": 0,
          "image": "media/truly/options/5CTY.webp",
          "order": ""
        },
        {
          "code": "5AF",
          "label": "5\" Black (5AF) · 19\"–24\"",
          "upcharge": 0,
          "image": "media/truly/options/5AF.webp"
        }
      ]
    },
    {
      "key": "casters",
      "label": "Casters",
      "point": [
        0.28,
        0.95
      ],
      "note": "Truly.’s own soft casters roll on carpet and hard floors.",
      "options": [
        {
          "code": "55MSTY",
          "label": "55mm Truly. multi-surface soft casters (55MSTY) · included with base package",
          "upcharge": 0,
          "image": "media/truly/options/55MSTY.webp",
          "order": ""
        },
        {
          "code": "65MS",
          "label": "65mm Grey two-tone multi-surface soft casters (65MS)",
          "upcharge": 25,
          "image": "media/truly/options/65MS.webp"
        },
        {
          "code": "50R",
          "label": "50mm Reverse braking casters (50R)",
          "upcharge": 35,
          "image": "media/truly/options/50R.webp",
          "note": "Restricts chair movement when the chair is in use."
        },
        {
          "code": "GLDR",
          "label": "Glides (GLDR)",
          "upcharge": 0,
          "image": "media/truly/options/Glide.webp"
        }
      ]
    },
    {
      "key": "foam",
      "label": "Foam insert",
      "note": "An extra comfort foam layer in the seat.",
      "options": [
        {
          "code": "NONE",
          "label": "Standard seat foam",
          "upcharge": 0,
          "image": "media/truly/options/TYS.webp",
          "order": ""
        },
        {
          "code": "CFT",
          "label": "Comfort foam insert (CFT)",
          "upcharge": 66,
          "image": "media/truly/options/CFT.webp"
        }
      ]
    },
    {
      "key": "fire",
      "label": "Fire barrier",
      "note": "For TB133 codes. Check your state’s rules. OM offers TB133 only where permitted. Confirm project requirements and local restrictions with Cal Ergonomics before ordering.",
      "options": [
        {
          "code": "NONE",
          "plain": "no fire barrier",
          "label": "None specified",
          "upcharge": 0,
          "image": "media/truly/options/Fire_Barrier_none.webp",
          "order": "",
          "priceNote": "Standard",
          "note": "No TB133 barrier specified. A barrier does not by itself certify project code compliance; check your state’s rules."
        },
        {
          "code": "CA133",
          "plain": "the barrier covers the seat only, not the back",
          "label": "TB133 barrier, seat only (TB133-1)",
          "upcharge": 80,
          "image": "media/truly/options/Fire_Barrier_seat.webp",
          "order": "TB133-1",
          "excludes": {
            "back": [
              "J",
              "W"
            ]
          },
          "alt": "TB133",
          "note": "Seat-only barrier, for the Polyback (PBK) back. With a Jacket or Wrap, choose TB133-3. OM offers TB133 only where permitted. Confirm project requirements and local restrictions with Cal Ergonomics before ordering."
        },
        {
          "code": "TB133",
          "plain": "the barrier covers the seat and the back",
          "label": "TB133 barrier, seat and back cover (TB133-3)",
          "upcharge": 158,
          "image": "media/truly/options/Fire_Barrier_seat_back.webp",
          "order": "TB133-3",
          "excludes": {
            "back": [
              "PBK"
            ]
          },
          "alt": "CA133",
          "note": "Covers the full seat and the Jacket or Wrap, so it needs an upholstered back (J or W). OM offers TB133 only where permitted. Confirm project requirements and local restrictions with Cal Ergonomics before ordering."
        }
      ]
    }
  ],
  "source": "https://www.omseating.com/series/truly/#figuretool=&spread=&option=&chair=4080",
  "views": [
    "Front",
    "Three-quarter",
    "Profile",
    "Rear three-quarter",
    "Rear"
  ],
  "basePrice": 937,
  "priceBasis": "OM July 2026 list pricing: model and mechanism as priced by OM (TY608 $937 to TY628 $1,095; TY64a8 $1,040), plus options. Dealer net pricing, freight, installation and tax are not included.",
  "defaults": [
    3,
    3,
    0,
    5,
    1,
    0,
    3,
    4,
    3,
    0,
    0,
    0,
    0,
    0
  ],
  "priceSheet": "https://www.omseating.com/wp-content/uploads/2026/07/19.2026_PRICE-LIST_Truly.pdf",
  "photoSequence": [
    {
      "src": "media/om-truly-1.jpg",
      "label": "Front",
      "placement": [
        3.686,
        -14.035,
        92.057,
        112.704
      ]
    },
    {
      "src": "media/om-truly-2.jpg",
      "label": "Three-quarter",
      "placement": [
        4.633,
        -14.46,
        92.414,
        113.142
      ]
    },
    {
      "src": "media/om-truly-3.jpg",
      "label": "Profile",
      "placement": [
        3.841,
        -13.867,
        91.879,
        112.487
      ]
    },
    {
      "src": "media/om-truly-4.jpg",
      "label": "Rear three-quarter",
      "placement": [
        3.399,
        -13.911,
        92.101,
        112.759
      ]
    },
    {
      "src": "media/om-truly-5.jpg",
      "label": "Rear",
      "placement": [
        3.395,
        -14.027,
        92.459,
        113.197
      ]
    }
  ],
  "modelCode": "TY6{mechanism}8",
  "nomenclature": [
    "seat",
    "arms",
    "polyback",
    "nameplate",
    "back",
    "backFabric",
    "seatFabric",
    "base",
    "casters",
    "yoke",
    "cylinder",
    "foam",
    "fire"
  ],
  "nomenclatureSource": "Field order 1-8 of the Truly. order worksheet, OM 2026 price list; substitutions follow as other options.",
  "priceVersion": "OM Seating July 2026 list pricing",
  "specs": [["Weight capacity", "300 lb", "OM Truly. price list 2026, p.5"], ["Warranty", "Lifetime Limited Warranty", "OM Truly. price list 2026, p.5"], ["Overall size", "27\" W × 27\" D × 38.25\"-47.5\" H", "OM Truly. price list 2026, p.6"], ["Seat (standard TYS)", "19\" W; depth 17.5\"-20.6\"; height 17\"-22\"", "OM Truly. price list 2026, p.6"], ["Back", "20\" W × 24\" H; TruFit self-conforming Polyback; EZ-back height travel 4.25\"; lumbar depth adjustment", "OM Truly. price list 2026, p.5; OM Truly. price list 2026, p.6"], ["Control on this chair", "Quick-Adjust Synchro (Simple), TY64a8: 5 tilt range limiter positions, 7 tilt tension quick-adjust settings", "OM Truly. price list 2026, p.5"], ["Step-up control", "TY64b8 Quick-Adjust Synchro (Advanced) adds independent back angle and forward seat angle (+$39 list)", "OM Truly. price list 2026, p.5"], ["Seat sizes", "Petite TYP 18\" W, depth 16.5\"-19.6\"; Full TYF 20.75\" W, depth 18\"-21.1\" (0.6\" less depth on TY628)", "OM Truly. price list 2026, p.5; OM Truly. price list 2026, p.6"], ["Seat height options", "19\"-24\" with the 5AF cylinder; 15.5\"-19.5\" with the XSB/XSP low packages", "OM Truly. price list 2026, p.5; OM Truly. price list 2026, p.6"], ["Back upholstery", "Jacket and Wrap carry a 1\" foam layer; Polyback is not upholstered. COM seat needs 1 yd", "OM Truly. price list 2026, p.5; OM Truly. price list 2026, p.6"], ["Shipping", "Carton 70 lb; FedEx billed weight 101 lb", "OM Truly. price list 2026, p.6"], ["Fire barrier", "TB133 is offered only in states where it is permitted; confirm before ordering", "OM Truly. price list 2026, p.5"]],
  "resources": [["Design files", "Revit families", "https://www.omseating.com/wp-content/uploads/2024/09/Truly.-REVIT.zip", "ZIP"], ["Design files", "DWG 2D and 3D", "https://www.omseating.com/wp-content/uploads/2023/08/CAD_Truly_Series.zip", "ZIP"], ["Install and end of life", "Assembly instructions", "https://www.omseating.com/wp-content/uploads/2023/08/Assembly_Instructions_Truly-Series.pdf", "PDF"], ["Install and end of life", "Disassembly and recycling", "https://www.omseating.com/wp-content/uploads/2023/08/Disassembly_Recycling_Instructions_Truly-1.pdf", "PDF"], ["Certificates", "BIFMA LEVEL certificate", "https://www.omseating.com/wp-content/uploads/2024/07/OMSeating_2025_SCS-SCF-07218_s.pdf", "PDF"], ["Certificates", "GREENGUARD certificate", "https://www.omseating.com/wp-content/uploads/2026/10/GREENGUARD_Certificate_Truly_Series_1.pdf", "PDF"], ["Materials and pricing", "Approved tested materials", "https://www.omseating.com/wp-content/uploads/2026/01/Truly.-Approved-Tested-Materials.pdf", "PDF"], ["Materials and pricing", "Price list 2026", "https://www.omseating.com/wp-content/uploads/2026/07/19.2026_PRICE-LIST_Truly.pdf", "PDF"], ["Materials and pricing", "Brochure 2026", "https://www.omseating.com/wp-content/uploads/2026/06/2026-Truly.%C2%AE-Brochure.pdf", "PDF"], ["Materials and pricing", "Sales tutorial", "https://www.omseating.com/wp-content/uploads/2023/08/Truly-Sales-Tutorial.pdf", "PDF"]],
  "resourcesChecked": "2026-12-21",
  "resourcesPage": "https://www.omseating.com/series/truly/",
  "specGroups": [
    [
      "Back",
      [
        "polyback",
        "nameplate",
        "back",
        "backFabric"
      ]
    ],
    [
      "Seat",
      [
        "seat",
        "seatFabric",
        "foam"
      ]
    ],
    [
      "Adjustments",
      [
        "mechanism",
        "arms"
      ]
    ],
    [
      "Base and mobility",
      [
        "base",
        "yoke",
        "cylinder",
        "casters"
      ]
    ],
    [
      "Compliance",
      [
        "fire"
      ]
    ]
  ]
},
  {
    "slug": "yes",
    "manufacturer": "OM Seating",
    "cutout": "media/runway-yes.webp",
    "name": "Yes",
    "model": "YS78",
    "tour": {
      "viewer": "tours/yes.html",
      "model": "tours/yes.glb"
    },
    "category": "Task",
    "description": "An open mesh back sits above a contoured cushion. Explore the movement under the seat and the fittings at floor level.",
    "images": [
      "media/chair-201e5fe3583f.webp",
      "media/chair-4992c633dc16.webp",
      "media/chair-878ddb13359c.webp"
    ],
    "parts": [
      {
        "label": "Cushion",
        "point": [
          0.5,
          0.53
        ],
        "note": "Compare the standard saddle seat with the optional memory foam cushion.",
        "options": [
          {
            "label": "Standard saddle seat",
            "image": "media/ys-saddle.webp",
            "code": "STD",
            "upcharge": 0
          },
          {
            "label": "Seat Cushion (DCSYS)",
            "image": "media/part-daa84b19c698.webp",
            "code": "DCSYS",
            "upcharge": 98
          }
        ]
      },
      {
        "label": "Control",
        "point": [
          0.5,
          0.65
        ],
        "note": "The management synchro control combines a seat slider, tilt lock and tension adjustment.",
        "options": [
          {
            "label": "Management Synchro (-1)",
            "image": "media/part-f95ab8b3682a.webp",
            "code": "-1",
            "upcharge": 0
          }
        ]
      },
      {
        "label": "Arms",
        "point": [
          0.75,
          0.37
        ],
        "note": "Compare arm assemblies from the YS78 option list.",
        "options": [
          {
            "label": "No Arms (N)",
            "image": "media/part-887b4db94aa4.webp",
            "code": "N",
            "upcharge": 0
          },
          {
            "label": "AR82-PLH",
            "image": "media/part-8765c6dd2af3.webp",
            "code": "AR82-PLH",
            "upcharge": 210
          },
          {
            "label": "KR21",
            "image": "media/part-dfc5cadf12a4.webp",
            "code": "KR21",
            "upcharge": 70
          },
          {
            "label": "KR48",
            "image": "media/part-4ede39be8f6e.webp",
            "code": "KR48",
            "upcharge": 110
          },
          {
            "label": "KR100M",
            "image": "media/part-29dcfeb34fbe.webp",
            "code": "KR100M",
            "upcharge": 170
          }
        ]
      },
      {
        "label": "Casters",
        "point": [
          0.79,
          0.86
        ],
        "note": "Compare the standard twin-wheel caster and four optional tread or brake designs.",
        "options": [
          {
            "label": "Standard twin-wheel caster (55MSTY)",
            "image": "media/ys-caster.webp",
            "code": "55MSTY",
            "upcharge": 0
          },
          {
            "label": "65mm Grey Two-Tone Multi-Surface Soft Caster (65MS)",
            "image": "media/part-17ad49826d7c.webp",
            "code": "65MS",
            "upcharge": 25
          },
          {
            "label": "50mm Reverse Braking Caster (50R)",
            "image": "media/part-8c12999087b5.webp",
            "code": "50R",
            "upcharge": 35
          },
          {
            "label": "50mm Safety Soft Caster (50SS)",
            "image": "media/part-dfbfd1c12cf4.webp",
            "code": "50SS",
            "upcharge": 25
          },
          {
            "label": "Rubber Caster (RUB)",
            "image": "media/part-a4471e13eff9.webp",
            "code": "RUB",
            "upcharge": 25
          }
        ]
      }
    ],
    "source": "https://www.omseating.com/series/yes-series/#figuretool=&spread=&option=&chair=4143",
    "views": [
      "Front",
      "Profile",
      "Alternate finish"
    ],
    "basePrice": 726,
    "priceBasis": "Grade 1 seat and standard mesh back.",
    "defaults": [
      0,
      0,
      2,
      0
    ],
    "priceSheet": "https://www.omseating.com/wp-content/uploads/2026/07/22.2026_PRICE-LIST_YS.pdf",
    "photoSequence": [
      {
        "src": "media/om-yes-1.jpg",
        "label": "Front",
        "placement": [
          2.427,
          -16.143,
          94.245,
          115.384
        ]
      },
      {
        "src": "media/om-yes-2.jpg",
        "label": "Profile",
        "placement": [
          4.006,
          -16.061,
          93.873,
          114.928
        ]
      },
      {
        "src": "media/om-yes-3.jpg",
        "label": "Alternate finish · front",
        "placement": [
          2.19,
          -16.517,
          94.714,
          115.958
        ]
      }
    ]
  },
  {
    "slug": "om5active",
    "manufacturer": "OM Seating",
    "cutout": "media/runway-om5active.webp",
    "name": "OM5 Active",
    "model": "OM5-AG",
    "tour": {
      "viewer": "tours/om5active.html",
      "model": "tours/om5active.glb"
    },
    "category": "Collaborative",
    "description": "An articulating shell on four legs makes a light guest chair for meeting and training rooms.",
    "images": [
      "media/chair-151fd491db34.webp",
      "media/chair-f2f103892857.webp",
      "media/chair-18fe3c9b6dd0.webp",
      "media/chair-88c553af7d78.webp"
    ],
    "parts": [
      {
        "label": "Shell color",
        "point": [
          0.43,
          0.28
        ],
        "note": "Compare molded PolyFlex shell colors.",
        "options": [
          {
            "label": "Modern Black (BK01)",
            "image": "media/part-e26590a12519.webp",
            "code": "BK01",
            "upcharge": 0
          },
          {
            "label": "Palladium Grey (GR01)",
            "image": "media/part-93a855fe4f8c.webp",
            "code": "GR01",
            "upcharge": 0
          },
          {
            "label": "Arctic White (WT01)",
            "image": "media/part-fb0a8da52327.webp",
            "code": "WT01",
            "upcharge": 0
          },
          {
            "label": "Graphite (GR04)",
            "image": "media/part-e3e54aac8a48.webp",
            "code": "GR04",
            "upcharge": 0
          },
          {
            "label": "Navy Blue (BL02)",
            "image": "media/part-516b2fbe2435.webp",
            "code": "BL02",
            "upcharge": 0
          },
          {
            "label": "Crimson Red (RD02)",
            "image": "media/part-5b5f50f95fa7.webp",
            "code": "RD02",
            "upcharge": 0
          },
          {
            "label": "Seafoam Green (GN03)",
            "image": "media/part-78aa71f668ef.webp",
            "code": "GN03",
            "upcharge": 0
          },
          {
            "label": "Canary Yellow (YL01)",
            "image": "media/part-7ab0cfd7730a.webp",
            "code": "YL01",
            "upcharge": 0
          }
        ]
      },
      {
        "label": "Arms & tablet",
        "point": [
          0.53,
          0.45
        ],
        "note": "Compare an open side, arms and handed tablet arms.",
        "options": [
          {
            "label": "No Arms (N)",
            "image": "media/part-668606ec2145.webp",
            "code": "N",
            "upcharge": 0
          },
          {
            "label": "With Arms (A)",
            "image": "media/part-a2f438e71457.webp",
            "code": "A",
            "upcharge": 43
          },
          {
            "label": "Right Handed Tablet Arm (TABR)",
            "image": "media/part-30ede631e119.webp",
            "code": "TABR",
            "upcharge": 125
          },
          {
            "label": "Left Handed Tablet Arm (TABL)",
            "image": "media/part-7b73355ea22b.webp",
            "code": "TABL",
            "upcharge": 125
          }
        ]
      },
      {
        "label": "Frame finish",
        "point": [
          0.62,
          0.63
        ],
        "note": "Inspect the finishes for the four-leg frame.",
        "options": [
          {
            "label": "Modern Black Color Match (BKCM)",
            "image": "media/part-f3d2f773c380.webp",
            "code": "BKCM",
            "upcharge": 0
          },
          {
            "label": "Palladium Grey Color Match (GRCM)",
            "image": "media/part-2ff0f682bb35.webp",
            "code": "GRCM",
            "upcharge": 0
          },
          {
            "label": "Palladium Grey and Modern Black (GRBK)",
            "image": "media/part-467e47e66fe1.webp",
            "code": "GRBK",
            "upcharge": 0
          }
        ]
      },
      {
        "label": "Feet",
        "point": [
          0.8,
          0.86
        ],
        "note": "Choose between glides, casters and mixed feet for different room layouts.",
        "options": [
          {
            "label": "Modern Black Glides (BKSG)",
            "image": "media/part-39b455c05b33.webp",
            "code": "BKSG",
            "upcharge": 0
          },
          {
            "label": "Palladium Grey Glides (GRSG)",
            "image": "media/part-f2a8dfad8670.webp",
            "code": "GRSG",
            "upcharge": 0
          },
          {
            "label": "Soft Caster (50S)",
            "image": "media/part-4944bf12e03e.webp",
            "code": "50S",
            "upcharge": 15
          },
          {
            "label": "50mm Safety Soft Caster (50SS)",
            "image": "media/part-dfbfd1c12cf4.webp",
            "code": "50SS",
            "upcharge": 25
          },
          {
            "label": "55mm Black Two-Tone Multi-Surface (55MSB)",
            "image": "media/part-bfa3acc1a697.webp",
            "code": "55MSB",
            "upcharge": 0
          },
          {
            "label": "55mm Grey Two-Tone Multi-Surface (55MSG)",
            "image": "media/part-134a848671fe.webp",
            "code": "55MSG",
            "upcharge": 0
          },
          {
            "label": "Modern Black Caster (front) and Glide (back) Combo (WBB)",
            "image": "media/part-4af5c91cee58.webp",
            "code": "WBB",
            "upcharge": 10
          },
          {
            "label": "Palladium Grey Caster (front) and Glide (back) Combo (WBG)",
            "image": "media/part-b1a9d404147f.webp",
            "code": "WBG",
            "upcharge": 10
          }
        ]
      }
    ],
    "source": "https://www.omseating.com/series/om5-active/#figuretool=&spread=&option=&chair=3564",
    "views": [
      "With arms",
      "Armless",
      "Grey shell",
      "Armless side"
    ],
    "basePrice": 389,
    "priceBasis": "PolyFlex seat and back. Single-carton fees may apply.",
    "defaults": [
      6,
      1,
      1,
      1
    ],
    "priceSheet": "https://www.omseating.com/wp-content/uploads/2026/07/10.2026_PRICE-LIST_OM5.Active.pdf",
    "photoSequence": [
      {
        "src": "media/om-om5active-1.jpg",
        "label": "With arms · three-quarter",
        "placement": [
          -1.653,
          -24.216,
          104.607,
          128.07
        ]
      },
      {
        "src": "media/om-om5active-2.jpg",
        "label": "Armless · three-quarter",
        "placement": [
          -2.842,
          -24.218,
          104.435,
          127.859
        ]
      },
      {
        "src": "media/om-om5active-3.jpg",
        "label": "Armless · front",
        "placement": [
          -2.45,
          -24.3,
          104.55,
          128.0
        ]
      },
      {
        "src": "media/om-om5active-4.jpg",
        "label": "Grey shell · with arms",
        "placement": [
          -1.911,
          -24.087,
          104.321,
          127.719
        ]
      }
    ]
  },
  {
    "slug": "werksy",
    "manufacturer": "OM Seating",
    "cutout": "media/runway-werksy.webp",
    "name": "Werksy",
    "model": "WY2-R",
    "tour": {
      "viewer": "tours/werksy.html",
      "model": "tours/werksy.glb"
    },
    "category": "Collaborative",
    "description": "A curved shell wraps around the sitter. Rocker runners carry the seat in a gentle arc.",
    "images": [
      "media/chair-985ad376326e.webp",
      "media/chair-66a5871d5d49.webp",
      "media/chair-5887c4e32b06.webp"
    ],
    "parts": [
      {
        "label": "Shell color",
        "point": [
          0.4,
          0.26
        ],
        "note": "Compare colors for the molded shell and its integral arm ledge.",
        "options": [
          {
            "label": "Modern Black (BK01)",
            "image": "media/part-a7ba21ad0104.webp",
            "code": "BK01",
            "upcharge": 0
          },
          {
            "label": "Noble Grey (GR08)",
            "image": "media/part-ae0af067015d.webp",
            "code": "GR08",
            "upcharge": 25
          },
          {
            "label": "Silk White (WT06)",
            "image": "media/part-9c80ba99ec4e.webp",
            "code": "WT06",
            "upcharge": 25
          }
        ]
      },
      {
        "label": "Upholstery",
        "point": [
          0.56,
          0.49
        ],
        "note": "Compare a seat pad and full upholstery.",
        "options": [
          {
            "label": "Seat Upholstery (S)",
            "image": "media/part-8591e4d3c070.webp",
            "code": "S",
            "upcharge": 0
          },
          {
            "label": "Full Upholstery (F)",
            "image": "media/part-e9931d57b758.webp",
            "code": "F",
            "upcharge": 33
          }
        ]
      },
      {
        "label": "Swivel",
        "point": [
          0.48,
          0.61
        ],
        "note": "Inspect the swivel assembly that sits above the rocker base.",
        "options": [
          {
            "label": "Guest Swivel (GSb)",
            "image": "media/part-0a8d138f2a03.webp",
            "code": "GSb",
            "upcharge": 0
          }
        ]
      },
      {
        "label": "Rocker base",
        "point": [
          0.62,
          0.88
        ],
        "note": "Compare the black and chrome rocker packages.",
        "options": [
          {
            "label": "Rocker Package - Black (RKB)",
            "image": "media/part-bd1d11e7fa05.webp",
            "code": "RKB",
            "upcharge": 0
          },
          {
            "label": "Rocker Package - Chrome (RKC)",
            "image": "media/part-fcc3e7c06997.webp",
            "code": "RKC",
            "upcharge": 45
          }
        ]
      }
    ],
    "source": "https://www.omseating.com/series/werksy-wy/#figuretool=&spread=&option=&chair=1496",
    "views": [
      "Profile",
      "Front",
      "Rear"
    ],
    "basePrice": 849,
    "priceBasis": "Grade 1 upholstery and guest swivel.",
    "defaults": [
      1,
      0,
      0,
      0
    ],
    "priceSheet": "https://www.omseating.com/wp-content/uploads/2026/07/20.2026_PRICE-LIST_Werksy.pdf",
    "photoSequence": [
      {
        "src": "media/om-werksy-1.jpg",
        "label": "Front",
        "placement": [
          -3.033,
          -30.652,
          106.065,
          129.855
        ]
      },
      {
        "src": "media/om-werksy-2.jpg",
        "label": "Profile",
        "placement": [
          -1.395,
          -31.022,
          106.72,
          130.656
        ]
      },
      {
        "src": "media/om-werksy-3.jpg",
        "label": "Rear",
        "placement": [
          -4.915,
          -33.788,
          109.672,
          134.271
        ]
      }
    ]
  },
  {
    "slug": "lorien",
    "manufacturer": "OM Seating",
    "cutout": "media/runway-lorien.webp",
    "name": "Lórien",
    "model": "LN5 (Mid-back Mesh)",
    "tour": {
      "viewer": "tours/lorien.html",
      "model": "tours/lorien.glb"
    },
    "category": "Conference",
    "description": "A slender mesh frame brings a lighter silhouette to the conference table. Compare suspension, arm forms and finishes.",
    "images": [
      "media/chair-32fffc0ef312.webp",
      "media/chair-fcc5178c1cb4.webp"
    ],
    "parts": [
      {
        "label": "Frame & mesh",
        "point": [
          0.44,
          0.26
        ],
        "note": "Compare matched frames, mesh colors and suspension fabric.",
        "options": [
          {
            "label": "Modern Black frame with black mesh (4BK01)",
            "image": "media/part-f5c587b97772.webp",
            "code": "4BK01",
            "upcharge": 0
          },
          {
            "label": "Modern Black frame with Shadow Grey Suspension Fabric (4BK01-SG)",
            "image": "media/part-af9850b3037b.webp",
            "code": "4BK01-SG",
            "upcharge": 45
          },
          {
            "label": "Cloud White frame with grey mesh (4WT04)",
            "image": "media/part-06652f5f9bcc.webp",
            "code": "4WT04",
            "upcharge": 45
          },
          {
            "label": "Cloud White frame with Shadow Grey Suspension Fabric (4WT04-SG)",
            "image": "media/part-a5d36b34b539.webp",
            "code": "4WT04-SG",
            "upcharge": 90
          }
        ]
      },
      {
        "label": "Arms",
        "point": [
          0.72,
          0.48
        ],
        "note": "See the open, cantilever and loop-arm treatments.",
        "options": [
          {
            "label": "No Arms (N)",
            "image": "media/part-9687e049acdb.webp",
            "code": "N",
            "upcharge": 0
          },
          {
            "label": "Cantilever Arm (C)",
            "image": "media/part-0db1df268870.webp",
            "code": "C",
            "upcharge": 55
          },
          {
            "label": "Loop Arm (L)",
            "image": "media/part-ce7a9daae394.webp",
            "code": "L",
            "upcharge": 55
          }
        ]
      },
      {
        "label": "Base package",
        "point": [
          0.52,
          0.73
        ],
        "note": "Compare height and finish packages for the base.",
        "options": [
          {
            "label": "Low Seat Height Package - Black (XSB)",
            "image": "media/part-b37a20f4a204.webp",
            "code": "XSB",
            "upcharge": 30
          },
          {
            "label": "Low Seat Height Package - Polished (XSP)",
            "image": "media/part-b2955361c665.webp",
            "code": "XSP",
            "upcharge": 110
          },
          {
            "label": "Standard Seat Height Package - Black (STDB)",
            "image": "media/part-b37a20f4a204.webp",
            "code": "STDB",
            "upcharge": 0
          },
          {
            "label": "Standard Seat Height Package - Polished (STDP)",
            "image": "media/part-b2955361c665.webp",
            "code": "STDP",
            "upcharge": 110
          },
          {
            "label": "High Seat Height Package - Black (HIB)",
            "image": "media/part-b37a20f4a204.webp",
            "code": "HIB",
            "upcharge": 40
          },
          {
            "label": "High Seat Height Package - Polished (HIP)",
            "image": "media/part-b2955361c665.webp",
            "code": "HIP",
            "upcharge": 130
          }
        ]
      },
      {
        "label": "Casters",
        "point": [
          0.83,
          0.86
        ],
        "note": "Inspect glides and soft or reverse-braking casters.",
        "options": [
          {
            "label": "55 mm caster included with base",
            "image": "media/ln-caster.webp",
            "code": "STD",
            "upcharge": 0
          },
          {
            "label": "Glide (GLDR)",
            "image": "media/part-f9abb9faf190.webp",
            "code": "GLDR",
            "upcharge": 0
          },
          {
            "label": "65mm Grey Two-Tone Multi-Surface Soft Caster (65MS)",
            "image": "media/part-17ad49826d7c.webp",
            "code": "65MS",
            "upcharge": 25
          },
          {
            "label": "50mm Safety Soft Caster (50SS)",
            "image": "media/part-dfbfd1c12cf4.webp",
            "code": "50SS",
            "upcharge": 25
          },
          {
            "label": "50mm Reverse Braking Caster (50R)",
            "image": "media/part-8c12999087b5.webp",
            "code": "50R",
            "upcharge": 35
          }
        ]
      }
    ],
    "source": "https://www.omseating.com/series/lorien-collection/#figuretool=&spread=&option=&chair=3472",
    "views": [
      "Three-quarter",
      "Front"
    ],
    "basePrice": 838,
    "priceBasis": "Mid-back suspension seat with the standard tilt control.",
    "defaults": [
      0,
      2,
      3,
      0
    ],
    "priceSheet": "https://www.omseating.com/wp-content/uploads/2026/07/7.2026_PRICE-LIST_Lorien.pdf",
    "photoSequence": [
      {
        "src": "media/om-lorien-1.png",
        "label": "Front",
        "placement": [
          -3.531,
          -32.133,
          107.011,
          131.028
        ]
      },
      {
        "src": "media/om-lorien-2.png",
        "label": "Three-quarter",
        "placement": [
          -2.521,
          -33.472,
          107.071,
          131.101
        ]
      },
      {
        "src": "media/om-lorien-3.png",
        "label": "Mesh finish · three-quarter",
        "placement": [
          -1.154,
          -29.421,
          104.282,
          127.686
        ]
      }
    ]
  }
];
