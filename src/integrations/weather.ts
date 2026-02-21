import { sanitize, ThreatLevel, type SanitizeResult } from "../sanitizer/sanitizer.js";

// -- Public interfaces --

export interface WeatherAPI {
  fetch(location: string): Promise<WeatherData>;
}

export interface WeatherData {
  location: string;
  temperature: number; // Celsius
  feelsLike: number; // Celsius
  description: string;
  humidity: number; // Percentage
  windSpeed: number; // km/h
  provider: string;
}

export interface SanitizedWeatherData {
  data: WeatherData;
  sanitized: string;
  threats: SanitizeResult["threats"];
  threatLevel: ThreatLevel;
}

export interface MultiSourceWeatherData {
  sources: SanitizedWeatherData[];
  average: {
    temperature: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
  };
  maxThreatLevel: ThreatLevel; // Highest threat level across all sources
}

// -- Constants --

const MAX_DESCRIPTION_LENGTH = 500;

// -- OpenWeather API adapter --

export class OpenWeatherAPI implements WeatherAPI {
  constructor(private apiKey: string) {}

  async fetch(location: string): Promise<WeatherData> {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(location)}&appid=${this.apiKey}&units=metric`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`OpenWeather API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return {
      location: data.name,
      temperature: Math.round(data.main.temp),
      feelsLike: Math.round(data.main.feels_like),
      description: data.weather[0]?.description || "Unknown",
      humidity: data.main.humidity,
      windSpeed: Math.round(data.wind.speed * 3.6), // m/s to km/h
      provider: "openweather",
    };
  }
}

// -- WeatherAPI.com adapter --

export class WeatherAPIClient implements WeatherAPI {
  constructor(private apiKey: string) {}

  async fetch(location: string): Promise<WeatherData> {
    const url = `https://api.weatherapi.com/v1/current.json?key=${this.apiKey}&q=${encodeURIComponent(location)}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`WeatherAPI error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return {
      location: data.location.name,
      temperature: Math.round(data.current.temp_c),
      feelsLike: Math.round(data.current.feelslike_c),
      description: data.current.condition.text,
      humidity: data.current.humidity,
      windSpeed: Math.round(data.current.wind_kph),
      provider: "weatherapi",
    };
  }
}

// -- Main functions --

/**
 * Fetch weather from a single source with sanitization
 */
export async function fetchWeather(
  api: WeatherAPI,
  location: string
): Promise<SanitizedWeatherData> {
  // 1. Fetch raw data
  const data = await api.fetch(location);

  // 2. Validate and truncate
  const description =
    data.description.length > MAX_DESCRIPTION_LENGTH
      ? data.description.slice(0, MAX_DESCRIPTION_LENGTH) + "..."
      : data.description;

  // 3. Sanitize all text fields (defense in depth, aunque sean PUBLIC)
  const toSanitize = `Location: ${data.location}\nDescription: ${description}`;
  const sanitized = sanitize(toSanitize);

  // 4. Return sanitized data
  return {
    data: {
      ...data,
      description,
    },
    sanitized: sanitized.sanitized,
    threats: sanitized.threats,
    threatLevel: sanitized.threatLevel,
  };
}

/**
 * Fetch weather from multiple sources and aggregate
 */
export async function fetchMultiSourceWeather(
  apis: WeatherAPI[],
  location: string
): Promise<MultiSourceWeatherData> {
  // 1. Fetch from all sources (parallel, fail independently)
  const results = await Promise.allSettled(
    apis.map((api) => fetchWeather(api, location))
  );

  // 2. Extract successful results
  const sources = results
    .filter((r) => r.status === "fulfilled")
    .map((r) => (r as PromiseFulfilledResult<SanitizedWeatherData>).value);

  if (sources.length === 0) {
    throw new Error("All weather sources failed");
  }

  // 3. Calculate averages
  const average = {
    temperature: Math.round(
      sources.reduce((sum, s) => sum + s.data.temperature, 0) / sources.length
    ),
    feelsLike: Math.round(
      sources.reduce((sum, s) => sum + s.data.feelsLike, 0) / sources.length
    ),
    humidity: Math.round(
      sources.reduce((sum, s) => sum + s.data.humidity, 0) / sources.length
    ),
    windSpeed: Math.round(
      sources.reduce((sum, s) => sum + s.data.windSpeed, 0) / sources.length
    ),
  };

  // 4. Determine max threat level across all sources
  const maxThreatLevel = sources.reduce(
    (max, s) => (s.threatLevel > max ? s.threatLevel : max),
    ThreatLevel.NONE
  );

  return {
    sources,
    average,
    maxThreatLevel,
  };
}

/**
 * Format weather data for LLM context
 */
export function formatWeatherForLLM(weather: MultiSourceWeatherData): string {
  const lines: string[] = [
    `<weather_data classification="PUBLIC">`,
    `Location: ${weather.sources[0].data.location}`,
    "",
    `Average across ${weather.sources.length} source(s):`,
    `  Temperature: ${weather.average.temperature}°C (feels like ${weather.average.feelsLike}°C)`,
    `  Humidity: ${weather.average.humidity}%`,
    `  Wind: ${weather.average.windSpeed} km/h`,
    "",
    `Sources:`,
  ];

  for (const source of weather.sources) {
    lines.push(
      `  - ${source.data.provider}: ${source.data.temperature}°C, ${source.data.description}`
    );
    if (source.threats.length > 0) {
      lines.push(
        `    ⚠️  Sanitizer detected ${source.threats.length} threat(s) in this source`
      );
    }
  }

  lines.push(`</weather_data>`);

  return lines.join("\n");
}

/**
 * Create OpenWeather API client from environment
 */
export function createOpenWeatherAPI(): OpenWeatherAPI | null {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new OpenWeatherAPI(apiKey);
}

/**
 * Create WeatherAPI.com client from environment
 */
export function createWeatherAPIClient(): WeatherAPIClient | null {
  const apiKey = process.env.WEATHERAPI_KEY;
  if (!apiKey) {
    return null;
  }
  return new WeatherAPIClient(apiKey);
}

/**
 * Fetch weather using all available configured sources
 */
export async function fetchWeatherFromEnvironment(
  location: string
): Promise<MultiSourceWeatherData | null> {
  const apis: WeatherAPI[] = [];

  const openWeather = createOpenWeatherAPI();
  if (openWeather) apis.push(openWeather);

  const weatherAPI = createWeatherAPIClient();
  if (weatherAPI) apis.push(weatherAPI);

  if (apis.length === 0) {
    return null; // No weather APIs configured
  }

  return fetchMultiSourceWeather(apis, location);
}
