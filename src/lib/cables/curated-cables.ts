import { geoJsonCableCollectionSchema } from "./types";
import type {
  CableLandingStation,
  CableWaypoint,
  SubmarineCableProvider,
  SubmarineCableRecord,
} from "./types";

type RawCableSeed = {
  id: string;
  name: string;
  corridor: string;
  operator: string;
  capacityTbps: number | null;
  rfsYear: number;
  lengthKm: number;
  landingPoints: ReadonlyArray<string>;
  segments: ReadonlyArray<ReadonlyArray<CableWaypoint>>;
};

function deriveLandingStations(
  names: ReadonlyArray<string>,
  segments: ReadonlyArray<ReadonlyArray<CableWaypoint>>,
): ReadonlyArray<CableLandingStation> {
  const candidates: Array<CableWaypoint> = [];
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg === undefined || seg.length === 0) {
      continue;
    }
    const start = seg[0];
    const end = seg.at(-1);
    if (start !== undefined) {
      candidates.push(start);
    }
    if (end !== undefined && end !== start) {
      candidates.push(end);
    }
  }
  const unique: Array<CableWaypoint> = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const pt = candidates[i];
    if (pt === undefined) {
      continue;
    }
    const exists = unique.some(
      (u) => Math.abs(u[0] - pt[0]) < 0.25 && Math.abs(u[1] - pt[1]) < 0.25,
    );
    if (!exists) {
      unique.push(pt);
    }
  }
  const stations: Array<CableLandingStation> = [];
  for (let i = 0; i < names.length; i += 1) {
    const name = names[i];
    if (name === undefined) {
      continue;
    }
    const direct = unique[i];
    if (direct !== undefined) {
      stations.push({ name, lat: direct[0], lng: direct[1] });
      continue;
    }
    const primary = segments[0];
    if (primary !== undefined && primary.length > 0 && names.length > 1) {
      const idx = Math.min(
        primary.length - 1,
        Math.round((i / (names.length - 1)) * (primary.length - 1)),
      );
      const wp = primary[idx];
      if (wp !== undefined) {
        stations.push({ name, lat: wp[0], lng: wp[1] });
      }
    }
  }
  return stations;
}

const RAW_CURATED_CABLES: ReadonlyArray<RawCableSeed> = [
  {
    id: "marea",
    name: "MAREA",
    corridor: "Trans-Atlantic",
    operator: "Microsoft / Meta / Telxius",
    capacityTbps: 200,
    rfsYear: 2018,
    lengthKm: 6605,
    landingPoints: ["Virginia Beach, US", "Sopelana (Bilbao), ES"],
    segments: [[[36.85, -75.97], [37.5, -62.0], [39.5, -44.0], [41.8, -26.0], [43.4, -10.5], [43.38, -2.99]]],
  },
  {
    id: "grace-hopper",
    name: "Grace Hopper",
    corridor: "Trans-Atlantic",
    operator: "Google",
    capacityTbps: 340,
    rfsYear: 2022,
    lengthKm: 7191,
    landingPoints: ["Bellport (New York), US", "Bude, UK", "Bilbao, ES"],
    segments: [
      [[40.75, -72.94], [42.0, -56.0], [46.5, -36.0], [49.2, -16.0], [50.83, -4.55]],
      [[49.2, -16.0], [46.0, -9.5], [43.38, -2.99]],
    ],
  },
  {
    id: "dunant",
    name: "Dunant",
    corridor: "Trans-Atlantic",
    operator: "Google",
    capacityTbps: 250,
    rfsYear: 2021,
    lengthKm: 6600,
    landingPoints: ["Virginia Beach, US", "Saint-Hilaire-de-Riez, FR"],
    segments: [[[36.85, -75.97], [39.0, -58.0], [43.2, -38.0], [45.8, -18.0], [46.72, -1.95]]],
  },
  {
    id: "amitie",
    name: "Amitié",
    corridor: "Trans-Atlantic",
    operator: "Meta / Microsoft / Amazon / Aqua Comms",
    capacityTbps: 400,
    rfsYear: 2023,
    lengthKm: 6792,
    landingPoints: ["Lynn (Boston), US", "Bude, UK", "Le Porge (Bordeaux), FR"],
    segments: [
      [[42.46, -70.95], [43.6, -52.0], [47.8, -30.0], [50.83, -4.55]],
      [[47.8, -30.0], [45.8, -12.0], [44.87, -1.21]],
    ],
  },
  {
    id: "ellalink",
    name: "EllaLink",
    corridor: "Europe – South America",
    operator: "EllaLink Ireland",
    capacityTbps: 100,
    rfsYear: 2021,
    lengthKm: 6200,
    landingPoints: ["Sines, PT", "Funchal, PT", "Praia, CV", "Fortaleza, BR"],
    segments: [[[37.95, -8.87], [32.63, -16.9], [14.91, -23.51], [4.0, -31.5], [-3.73, -38.52]]],
  },
  {
    id: "sacs",
    name: "South Atlantic Cable System (SACS)",
    corridor: "South Atlantic",
    operator: "Angola Cables",
    capacityTbps: 40,
    rfsYear: 2018,
    lengthKm: 6165,
    landingPoints: ["Fortaleza, BR", "Sangano (Luanda), AO"],
    segments: [[[-3.73, -38.52], [-6.5, -24.0], [-8.5, -8.0], [-9.55, 13.21]]],
  },
  {
    id: "equiano",
    name: "Equiano",
    corridor: "Europe – West Africa",
    operator: "Google",
    capacityTbps: 144,
    rfsYear: 2023,
    lengthKm: 15_000,
    landingPoints: ["Sesimbra, PT", "Lomé, TG", "Lagos, NG", "Swakopmund, NA", "Melkbosstrand, ZA"],
    segments: [
      [
        [38.44, -9.1], [28.0, -17.5], [15.0, -18.5], [4.5, -10.0],
        [6.12, 1.22], [6.42, 3.42], [1.0, 4.5], [-12.0, 9.5], [-22.68, 14.52], [-33.72, 18.44],
      ],
    ],
  },
  {
    id: "2africa-east",
    name: "2Africa (East & Mediterranean)",
    corridor: "Europe – East Africa – Gulf",
    operator: "2Africa Consortium (Meta / Orange / Vodafone)",
    capacityTbps: 180,
    rfsYear: 2024,
    lengthKm: 24_000,
    landingPoints: ["Marseille, FR", "Port Said, EG", "Djibouti, DJ", "Mombasa, KE", "Durban, ZA", "Cape Town, ZA"],
    segments: [
      [
        [43.29, 5.37], [37.2, 13.5], [31.26, 32.3], [27.5, 34.2], [18.0, 40.0],
        [11.58, 43.15], [11.0, 51.5], [2.0, 48.0], [-4.05, 39.67], [-15.0, 42.5],
        [-29.86, 31.02], [-35.2, 22.0], [-33.92, 18.42],
      ],
    ],
  },
  {
    id: "seamewe-5",
    name: "SEA-ME-WE 5",
    corridor: "Europe – Middle East – Asia",
    operator: "SEA-ME-WE 5 Consortium",
    capacityTbps: 24,
    rfsYear: 2016,
    lengthKm: 20_000,
    landingPoints: ["Toulon, FR", "Palermo, IT", "Abu Talat, EG", "Fujairah, AE", "Matara, LK", "Tuas, SG"],
    segments: [
      [
        [43.12, 5.93], [38.12, 13.36], [31.1, 29.7], [27.5, 34.2], [12.5, 44.0],
        [15.0, 54.0], [25.12, 56.33], [19.0, 65.0], [5.95, 80.55], [5.5, 95.5], [1.32, 103.64],
      ],
    ],
  },
  {
    id: "peace-cable",
    name: "PEACE Cable",
    corridor: "Europe – Africa – South Asia",
    operator: "PEACE Cable International",
    capacityTbps: 96,
    rfsYear: 2022,
    lengthKm: 15_000,
    landingPoints: ["Marseille, FR", "Zafarana, EG", "Mombasa, KE", "Karachi, PK", "Tuas, SG"],
    segments: [
      [[43.29, 5.37], [36.0, 18.0], [31.2, 32.3], [12.6, 44.5], [24.85, 67.0]],
      [[12.6, 44.5], [4.0, 49.0], [-4.05, 39.67]],
      [[24.85, 67.0], [8.0, 74.0], [5.0, 93.0], [1.32, 103.64]],
    ],
  },
  {
    id: "safe",
    name: "SAFE (South Africa Far East)",
    corridor: "Indian Ocean",
    operator: "SAFE Consortium (Telkom SA / Tata / Orange)",
    capacityTbps: 1.5,
    rfsYear: 2002,
    lengthKm: 13_500,
    landingPoints: ["Melkbosstrand, ZA", "Baie Jacotet, MU", "Kochi, IN", "Penang, MY"],
    segments: [
      [[-33.72, 18.44], [-35.8, 25.0], [-29.0, 42.0], [-20.5, 57.5], [-4.0, 68.0], [9.93, 76.26], [5.41, 100.33]],
    ],
  },
  {
    id: "indigo",
    name: "INDIGO-West & Central",
    corridor: "Southeast Asia – Australia",
    operator: "INDIGO Consortium (Google / Singtel / Telstra)",
    capacityTbps: 36,
    rfsYear: 2019,
    lengthKm: 9200,
    landingPoints: ["Tuas, SG", "Jakarta, ID", "Perth, AU", "Sydney, AU"],
    segments: [
      [[1.32, 103.64], [-6.12, 106.8], [-16.0, 108.0], [-31.95, 115.86], [-36.5, 122.0], [-39.5, 144.0], [-33.87, 151.21]],
    ],
  },
  {
    id: "faster",
    name: "FASTER",
    corridor: "Trans-Pacific",
    operator: "FASTER Consortium (Google / KDDI / Singtel)",
    capacityTbps: 60,
    rfsYear: 2016,
    lengthKm: 9000,
    landingPoints: ["Bandon (Oregon), US", "Chikura, JP", "Shima, JP"],
    segments: [
      [[43.12, -124.41], [46.0, -148.0], [45.0, -172.0], [42.0, 165.0], [34.97, 139.95]],
      [[34.97, 139.95], [34.33, 136.83]],
    ],
  },
  {
    id: "jupiter",
    name: "JUPITER",
    corridor: "Trans-Pacific",
    operator: "JUPITER Consortium (Meta / Amazon / NTT)",
    capacityTbps: 60,
    rfsYear: 2020,
    lengthKm: 14_557,
    landingPoints: ["Hermosa Beach (LA), US", "Maruyama, JP", "Daet, PH"],
    segments: [
      [[33.86, -118.4], [36.5, -145.0], [37.5, -175.0], [36.5, 158.0], [35.03, 139.98]],
      [[35.03, 139.98], [26.0, 132.0], [14.11, 122.95]],
    ],
  },
  {
    id: "southern-cross-next",
    name: "Southern Cross NEXT",
    corridor: "South Pacific",
    operator: "Southern Cross Cables",
    capacityTbps: 72,
    rfsYear: 2022,
    lengthKm: 15_840,
    landingPoints: ["Hermosa Beach (LA), US", "Suva, FJ", "Auckland, NZ", "Sydney, AU"],
    segments: [
      [[33.86, -118.4], [18.0, -142.0], [0.0, -162.0], [-18.14, 178.44], [-36.85, 174.76]],
      [[-18.14, 178.44], [-27.0, 165.0], [-33.87, 151.21]],
    ],
  },
  {
    id: "apricot",
    name: "APRICOT",
    corridor: "Intra-Asia Pacific",
    operator: "Google / Meta / NTT / PLDT",
    capacityTbps: 190,
    rfsYear: 2025,
    lengthKm: 12_000,
    landingPoints: ["Chiba, JP", "Piti, GU", "Batam, ID", "Tuas, SG"],
    segments: [
      [[35.0, 140.0], [24.0, 143.0], [13.46, 144.69], [5.0, 132.0], [1.13, 104.05], [1.32, 103.64]],
    ],
  },
  {
    id: "plcn",
    name: "Pacific Light Cable Network",
    corridor: "Trans-Pacific",
    operator: "Google / Meta",
    capacityTbps: 144,
    rfsYear: 2022,
    lengthKm: 12_800,
    landingPoints: ["El Segundo (LA), US", "Toucheng, TW", "Baler, PH"],
    segments: [
      [[33.92, -118.42], [29.0, -148.0], [24.0, -178.0], [23.0, 150.0], [24.85, 121.82]],
      [[23.0, 150.0], [18.0, 135.0], [15.76, 121.56]],
    ],
  },
  {
    id: "curie",
    name: "Curie",
    corridor: "East Pacific Americas",
    operator: "Google",
    capacityTbps: 72,
    rfsYear: 2020,
    lengthKm: 10_476,
    landingPoints: ["El Segundo (LA), US", "Balboa, PA", "Valparaíso, CL"],
    segments: [
      [[33.92, -118.42], [20.0, -110.0], [8.95, -79.56], [-4.0, -83.5], [-18.0, -76.5], [-33.05, -71.62]],
    ],
  },
  {
    id: "monet",
    name: "Monet",
    corridor: "North – South America",
    operator: "Google / Algar / Angola Cables / Antel",
    capacityTbps: 64,
    rfsYear: 2017,
    lengthKm: 10_556,
    landingPoints: ["Boca Raton, US", "Fortaleza, BR", "Praia Grande (Santos), BR"],
    segments: [
      [[26.36, -80.07], [21.0, -68.0], [10.0, -52.0], [-3.73, -38.52], [-14.0, -36.5], [-24.01, -46.4]],
    ],
  },
  {
    id: "sam-1",
    name: "SAm-1 (South America-1)",
    corridor: "Americas Ring",
    operator: "Telxius",
    capacityTbps: 19.2,
    rfsYear: 2001,
    lengthKm: 25_000,
    landingPoints: ["Boca Raton, US", "Fortaleza, BR", "Las Toninas, AR", "Valparaíso, CL", "Lurín, PE"],
    segments: [
      [[26.36, -80.07], [18.47, -66.1], [6.0, -50.0], [-3.73, -38.52], [-22.9, -43.2], [-36.48, -56.69]],
      [[-33.05, -71.62], [-12.27, -76.87], [2.0, -81.5], [9.4, -79.9], [26.36, -80.07]],
    ],
  },
  {
    id: "humboldt",
    name: "Humboldt (Planned Corridor)",
    corridor: "South Pacific",
    operator: "Google / Desarrollo País",
    capacityTbps: 144,
    rfsYear: 2026,
    lengthKm: 14_800,
    landingPoints: ["Valparaíso, CL", "Papeete, PF", "Sydney, AU"],
    segments: [
      [[-33.05, -71.62], [-30.0, -108.0], [-17.53, -149.57], [-28.0, -178.0], [-33.87, 151.21]],
    ],
  },
  {
    id: "havfrue",
    name: "Havfrue / AEC-2",
    corridor: "North Atlantic",
    operator: "Google / Meta / Aqua Comms / Bulk",
    capacityTbps: 108,
    rfsYear: 2020,
    lengthKm: 7200,
    landingPoints: ["Wall Township (NJ), US", "Blaabjerg, DK", "Kristiansand, NO"],
    segments: [
      [[40.15, -74.03], [44.0, -54.0], [52.0, -32.0], [58.5, -10.0], [55.77, 8.21]],
      [[58.5, -10.0], [58.15, 7.99]],
    ],
  },
];

export const CURATED_SUBMARINE_CABLES: ReadonlyArray<SubmarineCableRecord> =
  RAW_CURATED_CABLES.map((seed) => ({
    id: seed.id,
    name: seed.name,
    corridor: seed.corridor,
    operator: seed.operator,
    capacityTbps: seed.capacityTbps,
    rfsYear: seed.rfsYear,
    lengthKm: seed.lengthKm,
    landingPoints: seed.landingPoints,
    landingStations: deriveLandingStations(seed.landingPoints, seed.segments),
    segments: seed.segments,
    sourceKind: "curated",
  }));

export function parseGeoJsonCableCollection(rawJson: string): Array<SubmarineCableRecord> | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = geoJsonCableCollectionSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const out: Array<SubmarineCableRecord> = [];
  for (let i = 0; i < parsed.data.features.length; i += 1) {
    const feat = parsed.data.features[i];
    if (feat === undefined) {
      continue;
    }
    const props = feat.properties;
    const rawId = props?.id ?? (feat.id === undefined ? `cable-${String(i)}` : String(feat.id));
    const name = props?.name ?? rawId;
    const segments: Array<Array<CableWaypoint>> =
      feat.geometry.type === "LineString"
        ? [feat.geometry.coordinates.map(([lng, lat]) => [lat, lng])]
        : feat.geometry.coordinates.map((line) => line.map(([lng, lat]) => [lat, lng]));
    const landingPoints = props?.landingPoints ?? [];

    out.push({
      id: rawId,
      name,
      corridor: props?.corridor ?? "Submarine Backbone",
      operator: props?.operator ?? "External Provider",
      capacityTbps: props?.capacityTbps ?? null,
      rfsYear: props?.rfsYear ?? 2024,
      lengthKm: props?.lengthKm ?? 0,
      landingPoints,
      landingStations: deriveLandingStations(landingPoints, segments),
      segments,
      sourceKind: "geojson",
    });
  }
  return out;
}

export const curatedSubmarineCableProvider: SubmarineCableProvider = {
  id: "curated-backbone",
  label: "Curated Global Backbone",
  load: () => Promise.resolve(CURATED_SUBMARINE_CABLES),
};
