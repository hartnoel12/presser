// Home-stadium coordinates per NFL team. `indoor: true` covers both fixed
// domes and retractable roofs — if the roof can be closed we don't want to
// burn a weather fetch, since it's rarely a game-flow factor.
export type Stadium = {
  lat: number;
  lon: number;
  indoor: boolean;
  city: string;
  venue: string;
};

export const NFL_STADIUMS: Record<string, Stadium> = {
  ARI: { lat: 33.5276, lon: -112.2626, indoor: true, city: "Glendale", venue: "State Farm Stadium" },
  ATL: { lat: 33.7554, lon: -84.4008, indoor: true, city: "Atlanta", venue: "Mercedes-Benz Stadium" },
  BAL: { lat: 39.2779, lon: -76.6227, indoor: false, city: "Baltimore", venue: "M&T Bank Stadium" },
  BUF: { lat: 42.7738, lon: -78.7870, indoor: false, city: "Orchard Park", venue: "Highmark Stadium" },
  CAR: { lat: 35.2258, lon: -80.8528, indoor: false, city: "Charlotte", venue: "Bank of America Stadium" },
  CHI: { lat: 41.8623, lon: -87.6167, indoor: false, city: "Chicago", venue: "Soldier Field" },
  CIN: { lat: 39.0954, lon: -84.5160, indoor: false, city: "Cincinnati", venue: "Paycor Stadium" },
  CLE: { lat: 41.5061, lon: -81.6995, indoor: false, city: "Cleveland", venue: "Cleveland Browns Stadium" },
  DAL: { lat: 32.7473, lon: -97.0945, indoor: true, city: "Arlington", venue: "AT&T Stadium" },
  DEN: { lat: 39.7439, lon: -105.0201, indoor: false, city: "Denver", venue: "Empower Field at Mile High" },
  DET: { lat: 42.3400, lon: -83.0456, indoor: true, city: "Detroit", venue: "Ford Field" },
  GB:  { lat: 44.5013, lon: -88.0622, indoor: false, city: "Green Bay", venue: "Lambeau Field" },
  HOU: { lat: 29.6847, lon: -95.4107, indoor: true, city: "Houston", venue: "NRG Stadium" },
  IND: { lat: 39.7601, lon: -86.1638, indoor: true, city: "Indianapolis", venue: "Lucas Oil Stadium" },
  JAX: { lat: 30.3239, lon: -81.6373, indoor: false, city: "Jacksonville", venue: "EverBank Stadium" },
  KC:  { lat: 39.0490, lon: -94.4839, indoor: false, city: "Kansas City", venue: "GEHA Field at Arrowhead" },
  LV:  { lat: 36.0908, lon: -115.1830, indoor: true, city: "Las Vegas", venue: "Allegiant Stadium" },
  LAC: { lat: 33.9535, lon: -118.3392, indoor: true, city: "Inglewood", venue: "SoFi Stadium" },
  LAR: { lat: 33.9535, lon: -118.3392, indoor: true, city: "Inglewood", venue: "SoFi Stadium" },
  MIA: { lat: 25.9580, lon: -80.2389, indoor: false, city: "Miami Gardens", venue: "Hard Rock Stadium" },
  MIN: { lat: 44.9736, lon: -93.2575, indoor: true, city: "Minneapolis", venue: "U.S. Bank Stadium" },
  NE:  { lat: 42.0909, lon: -71.2643, indoor: false, city: "Foxborough", venue: "Gillette Stadium" },
  NO:  { lat: 29.9509, lon: -90.0812, indoor: true, city: "New Orleans", venue: "Caesars Superdome" },
  NYG: { lat: 40.8135, lon: -74.0745, indoor: false, city: "East Rutherford", venue: "MetLife Stadium" },
  NYJ: { lat: 40.8135, lon: -74.0745, indoor: false, city: "East Rutherford", venue: "MetLife Stadium" },
  PHI: { lat: 39.9008, lon: -75.1675, indoor: false, city: "Philadelphia", venue: "Lincoln Financial Field" },
  PIT: { lat: 40.4468, lon: -80.0158, indoor: false, city: "Pittsburgh", venue: "Acrisure Stadium" },
  SEA: { lat: 47.5952, lon: -122.3316, indoor: false, city: "Seattle", venue: "Lumen Field" },
  SF:  { lat: 37.4030, lon: -121.9700, indoor: false, city: "Santa Clara", venue: "Levi's Stadium" },
  TB:  { lat: 27.9759, lon: -82.5033, indoor: false, city: "Tampa", venue: "Raymond James Stadium" },
  TEN: { lat: 36.1665, lon: -86.7713, indoor: false, city: "Nashville", venue: "Nissan Stadium" },
  WAS: { lat: 38.9077, lon: -76.8644, indoor: false, city: "Landover", venue: "Commanders Field" },
};

/** True when wind ≥ 15mph OR precipitation ≥ 0.1in — what Claude should flag. */
export function isWeatherNotable(w: {
  windMph: number;
  precipitation: number;
}): boolean {
  return w.windMph >= 15 || w.precipitation >= 0.1;
}
