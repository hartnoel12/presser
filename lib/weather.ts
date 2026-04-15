export type WeatherData = {
  tempF: number;
  precipitation: number;
  windMph: number;
  conditionCode: number;
  summary: string;
};

const WMO_SUMMARY: Record<number, string> = {
  0: "clear",
  1: "mostly clear",
  2: "partly cloudy",
  3: "overcast",
  45: "fog",
  48: "rime fog",
  51: "light drizzle",
  53: "drizzle",
  55: "heavy drizzle",
  61: "light rain",
  63: "rain",
  65: "heavy rain",
  71: "light snow",
  73: "snow",
  75: "heavy snow",
  80: "rain showers",
  81: "heavy showers",
  82: "violent showers",
  95: "thunderstorm",
  96: "thunderstorm w/ hail",
  99: "severe thunderstorm",
};

export async function getGameWeather(
  lat: number,
  lon: number,
  gameDate: string,
): Promise<WeatherData | null> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set(
    "hourly",
    "temperature_2m,precipitation,wind_speed_10m,weather_code",
  );
  url.searchParams.set("temperature_unit", "fahrenheit");
  url.searchParams.set("wind_speed_unit", "mph");
  url.searchParams.set("precipitation_unit", "inch");
  url.searchParams.set("start_date", gameDate.slice(0, 10));
  url.searchParams.set("end_date", gameDate.slice(0, 10));

  const res = await fetch(url, { next: { revalidate: 60 * 60 } });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    hourly?: {
      time: string[];
      temperature_2m: number[];
      precipitation: number[];
      wind_speed_10m: number[];
      weather_code: number[];
    };
  };
  const h = data.hourly;
  if (!h?.time?.length) return null;

  const target = new Date(gameDate).getTime();
  let bestIdx = 0;
  let bestDiff = Infinity;
  h.time.forEach((t, i) => {
    const diff = Math.abs(new Date(t).getTime() - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  });
  const code = h.weather_code[bestIdx];
  return {
    tempF: h.temperature_2m[bestIdx],
    precipitation: h.precipitation[bestIdx],
    windMph: h.wind_speed_10m[bestIdx],
    conditionCode: code,
    summary: WMO_SUMMARY[code] ?? "unknown",
  };
}
