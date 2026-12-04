// Geographic endpoints use the same Natural Earth populated-place coordinates as the city lights.
export type CityRoute = {
  from: string;
  to: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
};

export const CITY_ROUTES: Array<CityRoute> = [
  { from: "London", to: "Cairo", fromLat: 51.5, fromLng: -0.1, toLat: 30.0, toLng: 31.2 },
  { from: "Cairo", to: "Nairobi", fromLat: 30.0, fromLng: 31.2, toLat: -1.3, toLng: 36.8 },
  { from: "Paris", to: "Lagos", fromLat: 48.9, fromLng: 2.4, toLat: 6.5, toLng: 3.4 },
  { from: "Cape Town", to: "Nairobi", fromLat: -33.9, fromLng: 18.4, toLat: -1.3, toLng: 36.8 },
  {
    from: "Madrid",
    to: "Casablanca",
    fromLat: 40.401972,
    fromLng: -3.685297,
    toLat: 33.6,
    toLng: -7.6,
  },
  { from: "Moscow", to: "Dubai", fromLat: 55.8, fromLng: 37.6, toLat: 25.2, toLng: 55.3 },
  { from: "Dubai", to: "Mumbai", fromLat: 25.2, fromLng: 55.3, toLat: 19.1, toLng: 72.9 },
  { from: "Lagos", to: "Kinshasa", fromLat: 6.5, fromLng: 3.4, toLat: -4.3, toLng: 15.3 },
  {
    from: "Shanghai",
    to: "New York",
    fromLat: 31.218398,
    fromLng: 121.434559,
    toLat: 40.721562,
    toLng: -73.995718,
  },
  {
    from: "Shanghai",
    to: "Madrid",
    fromLat: 31.218398,
    fromLng: 121.434559,
    toLat: 40.401972,
    toLng: -3.685297,
  },
];
