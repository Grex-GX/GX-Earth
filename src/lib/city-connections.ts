type NetworkCity = {
  name: string;
  lat: number;
  lng: number;
};

// Geographic endpoints use Natural Earth populated-place coordinates.
export type CityRoute = {
  from: string;
  to: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
};

const NETWORK_CITIES: ReadonlyArray<NetworkCity> = [
  { name: "Beijing", lat: 39.9042, lng: 116.4074 },
  { name: "Shanghai", lat: 31.218398, lng: 121.434559 },
  { name: "Shenzhen", lat: 22.5431, lng: 114.0579 },
  { name: "Guangzhou", lat: 23.1291, lng: 113.2644 },
  { name: "Chongqing", lat: 29.563, lng: 106.5516 },
  { name: "Hangzhou", lat: 30.2741, lng: 120.1551 },
  { name: "Chengdu", lat: 30.5728, lng: 104.0668 },
  { name: "Hong Kong", lat: 22.3193, lng: 114.1694 },
  { name: "Tokyo", lat: 35.6762, lng: 139.6503 },
  { name: "Osaka", lat: 34.6937, lng: 135.5023 },
  { name: "Seoul", lat: 37.5665, lng: 126.978 },
  { name: "Singapore", lat: 1.3521, lng: 103.8198 },
  { name: "Taipei", lat: 25.033, lng: 121.5654 },
  { name: "Sydney", lat: -33.8688, lng: 151.2093 },
  { name: "London", lat: 51.5074, lng: -0.1278 },
  { name: "Paris", lat: 48.8566, lng: 2.3522 },
  { name: "Madrid", lat: 40.401972, lng: -3.685297 },
  { name: "Barcelona", lat: 41.3874, lng: 2.1686 },
  { name: "Berlin", lat: 52.52, lng: 13.405 },
  { name: "Moscow", lat: 55.7558, lng: 37.6173 },
  { name: "Cairo", lat: 30.0444, lng: 31.2357 },
  { name: "Nairobi", lat: -1.2921, lng: 36.8219 },
  { name: "Lagos", lat: 6.5244, lng: 3.3792 },
  { name: "Cape Town", lat: -33.9249, lng: 18.4241 },
  { name: "Casablanca", lat: 33.5731, lng: -7.5898 },
  { name: "New York", lat: 40.721562, lng: -73.995718 },
  { name: "Los Angeles", lat: 34.0522, lng: -118.2437 },
  { name: "San Francisco", lat: 37.7749, lng: -122.4194 },
  { name: "Toronto", lat: 43.6532, lng: -79.3832 },
  { name: "Mexico City", lat: 19.4326, lng: -99.1332 },
  { name: "Dubai", lat: 25.2048, lng: 55.2708 },
  { name: "Mumbai", lat: 19.076, lng: 72.8777 },
  { name: "São Paulo", lat: -23.5505, lng: -46.6333 },
  { name: "Buenos Aires", lat: -34.6037, lng: -58.3816 },
];

// Keep only Shanghai -> New York and Shanghai -> Madrid with `from === "Shanghai"`
// so city-connections tests and hub directionality remain consistent.
const ROUTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // Asia-Pacific regional backbone
  ["Beijing", "Shanghai"],
  ["Beijing", "Chengdu"],
  ["Chengdu", "Chongqing"],
  ["Chongqing", "Shanghai"],
  ["Hangzhou", "Shanghai"],
  ["Hangzhou", "Shenzhen"],
  ["Shenzhen", "Guangzhou"],
  ["Guangzhou", "Hong Kong"],
  ["Hong Kong", "Taipei"],
  ["Taipei", "Shanghai"],
  ["Tokyo", "Shanghai"],
  ["Tokyo", "Osaka"],
  ["Osaka", "Seoul"],
  ["Seoul", "Shanghai"],
  ["Hong Kong", "Singapore"],
  ["Singapore", "Sydney"],
  // Europe & Africa backbone
  ["London", "Paris"],
  ["Paris", "Madrid"],
  ["Madrid", "Barcelona"],
  ["Paris", "Berlin"],
  ["Berlin", "London"],
  ["Berlin", "Moscow"],
  ["Madrid", "Casablanca"],
  ["London", "Cairo"],
  ["Cairo", "Nairobi"],
  ["Paris", "Lagos"],
  ["Cape Town", "Nairobi"],
  // Americas backbone
  ["New York", "Toronto"],
  ["New York", "San Francisco"],
  ["San Francisco", "Los Angeles"],
  ["Los Angeles", "Mexico City"],
  ["Mexico City", "New York"],
  ["São Paulo", "Buenos Aires"],
  // Intercontinental links
  ["Shanghai", "New York"],
  ["Shanghai", "Madrid"],
  ["Beijing", "Dubai"],
  ["Moscow", "Dubai"],
  ["Dubai", "Cairo"],
  ["Dubai", "Mumbai"],
  ["Mumbai", "Singapore"],
  ["San Francisco", "Shanghai"],
  ["Tokyo", "Los Angeles"],
  ["London", "New York"],
  ["Madrid", "São Paulo"],
];

function findCity(name: string): NetworkCity {
  const city = NETWORK_CITIES.find((entry) => entry.name === name);
  if (city === undefined) {
    throw new Error(`Unknown network city: ${name}`);
  }
  return city;
}

export const CITY_ROUTES: Array<CityRoute> = ROUTE_PAIRS.map(([from, to]) => {
  const origin = findCity(from);
  const destination = findCity(to);
  return {
    from,
    to,
    fromLat: origin.lat,
    fromLng: origin.lng,
    toLat: destination.lat,
    toLng: destination.lng,
  };
});
