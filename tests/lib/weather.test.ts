import { describe, it, expect, vi, afterEach } from "vitest";
import { getGameWeather } from "@/lib/weather";

const HOURLY_FIXTURE = {
  hourly: {
    time: [
      "2025-11-02T17:00Z",
      "2025-11-02T18:00Z",
      "2025-11-02T19:00Z",
      "2025-11-02T20:00Z",
    ],
    temperature_2m: [44, 46, 48, 50],
    precipitation: [0.05, 0.0, 0.0, 0.01],
    wind_speed_10m: [18, 15, 12, 10],
    weather_code: [63, 3, 2, 1],
  },
};

describe("getGameWeather", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("picks the hour closest to the game time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(HOURLY_FIXTURE), { status: 200 }),
      ),
    );
    const w = await getGameWeather(40, -75, "2025-11-02T19:15:00Z");
    expect(w?.tempF).toBe(48);
    expect(w?.summary).toBe("partly cloudy");
  });

  it("returns null when fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    const w = await getGameWeather(40, -75, "2025-11-02T19:00:00Z");
    expect(w).toBe(null);
  });

  it("returns null when hourly payload is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ hourly: {} }), { status: 200 })),
    );
    const w = await getGameWeather(40, -75, "2025-11-02T19:00:00Z");
    expect(w).toBe(null);
  });

  it("maps WMO weather codes to readable summaries", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(HOURLY_FIXTURE), { status: 200 }),
      ),
    );
    // 17:00 UTC → code 63 = rain
    const w = await getGameWeather(40, -75, "2025-11-02T17:00:00Z");
    expect(w?.summary).toBe("rain");
  });
});
