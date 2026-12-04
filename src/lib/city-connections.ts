export type NetworkCity = { name: string; lat: number; lng: number; hub: number };
export type CityRoute = {
  from: string;
  to: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  intercontinental: boolean;
};

// Geographic coordinates, not projected screen positions. Hub weight affects node size only.
export const NETWORK_CITIES: Array<NetworkCity> = [
  { name: "Beijing", lat: 39.9042, lng: 116.4074, hub: 1 },
  { name: "Shanghai", lat: 31.218398, lng: 121.434559, hub: 1 },
  { name: "Shenzhen", lat: 22.5431, lng: 114.0579, hub: 0.7 },
  { name: "Guangzhou", lat: 23.1291, lng: 113.2644, hub: 0.6 },
  { name: "Chongqing", lat: 29.563, lng: 106.5516, hub: 0.6 },
  { name: "Hangzhou", lat: 30.2741, lng: 120.1551, hub: 0.5 },
  { name: "Chengdu", lat: 30.5728, lng: 104.0668, hub: 0.6 },
  { name: "Hong Kong", lat: 22.3193, lng: 114.1694, hub: 0.9 },
  { name: "Tokyo", lat: 35.6762, lng: 139.6503, hub: 1 },
  { name: "Osaka", lat: 34.6937, lng: 135.5023, hub: 0.6 },
  { name: "Seoul", lat: 37.5665, lng: 126.978, hub: 0.9 },
  { name: "Singapore", lat: 1.3521, lng: 103.8198, hub: 1 },
  { name: "Taipei", lat: 25.033, lng: 121.5654, hub: 0.6 },
  { name: "Sydney", lat: -33.8688, lng: 151.2093, hub: 0.8 },
  { name: "London", lat: 51.5074, lng: -0.1278, hub: 1 },
  { name: "Paris", lat: 48.8566, lng: 2.3522, hub: 0.9 },
  { name: "Madrid", lat: 40.401972, lng: -3.685297, hub: 0.9 },
  { name: "Barcelona", lat: 41.3874, lng: 2.1686, hub: 0.6 },
  { name: "Zaragoza", lat: 41.6488, lng: -0.8891, hub: 0.4 },
  { name: "Berlin", lat: 52.52, lng: 13.405, hub: 0.8 },
  { name: "New York", lat: 40.721562, lng: -73.995718, hub: 1 },
  { name: "Los Angeles", lat: 34.0522, lng: -118.2437, hub: 0.9 },
  { name: "San Francisco", lat: 37.7749, lng: -122.4194, hub: 0.9 },
  { name: "Toronto", lat: 43.6532, lng: -79.3832, hub: 0.7 },
  { name: "Mexico City", lat: 19.4326, lng: -99.1332, hub: 0.7 },
  { name: "Dubai", lat: 25.2048, lng: 55.2708, hub: 0.9 },
  { name: "Mumbai", lat: 19.076, lng: 72.8777, hub: 0.8 },
  { name: "São Paulo", lat: -23.5505, lng: -46.6333, hub: 0.8 },
  { name: "Buenos Aires", lat: -34.6037, lng: -58.3816, hub: 0.6 },
];

const REGIONAL_PAIRS: Array<[string, string]> = [
  ["Beijing", "Shanghai"],
  ["Beijing", "Chengdu"],
  ["Beijing", "Chongqing"],
  ["Chengdu", "Chongqing"],
  ["Chongqing", "Shanghai"],
  ["Shanghai", "Hangzhou"],
  ["Hangzhou", "Shenzhen"],
  ["Shenzhen", "Guangzhou"],
  ["Guangzhou", "Hong Kong"],
  ["Hong Kong", "Shenzhen"],
  ["Shanghai", "Tokyo"],
  ["Tokyo", "Osaka"],
  ["Osaka", "Seoul"],
  ["Seoul", "Shanghai"],
  ["Shanghai", "Taipei"],
  ["Taipei", "Hong Kong"],
  ["Hong Kong", "Singapore"],
  ["Singapore", "Sydney"],
  ["London", "Paris"],
  ["Paris", "Madrid"],
  ["Madrid", "Barcelona"],
  ["Barcelona", "Zaragoza"],
  ["Zaragoza", "Madrid"],
  ["Paris", "Berlin"],
  ["Berlin", "London"],
  ["Madrid", "London"],
  ["New York", "Toronto"],
  ["New York", "San Francisco"],
  ["San Francisco", "Los Angeles"],
  ["Los Angeles", "Mexico City"],
  ["Mexico City", "New York"],
  ["Toronto", "San Francisco"],
];
const GLOBAL_PAIRS: Array<[string, string]> = [
  ["Shanghai", "New York"],
  ["Shanghai", "Madrid"],
  ["Beijing", "Dubai"],
  ["Dubai", "Mumbai"],
  ["Mumbai", "Singapore"],
  ["Shanghai", "San Francisco"],
  ["Tokyo", "Los Angeles"],
  ["London", "New York"],
  ["Madrid", "São Paulo"],
  ["São Paulo", "Buenos Aires"],
];

function resolveRoutes(
  pairs: Array<[string, string]>,
  intercontinental: boolean,
): Array<CityRoute> {
  return pairs.map(([from, to]) => {
    const a = NETWORK_CITIES.find((city) => city.name === from);
    const b = NETWORK_CITIES.find((city) => city.name === to);
    if (a === undefined || b === undefined) {
      throw new Error(`Unknown network city: ${from} / ${to}`);
    }
    return {
      from,
      to,
      fromLat: a.lat,
      fromLng: a.lng,
      toLat: b.lat,
      toLng: b.lng,
      intercontinental,
    };
  });
}
export const CITY_ROUTES: Array<CityRoute> = [
  ...resolveRoutes(REGIONAL_PAIRS, false),
  ...resolveRoutes(GLOBAL_PAIRS, true),
];
