# Open-Meteo Integration Guide

**Estado:** 📋 Pendiente de implementación  
**Prioridad:** Media  
**Esfuerzo estimado:** 2-3 horas  
**Autor:** Documentación generada el 2026-02-09

---

## 🎯 Objetivo

Agregar **Open-Meteo** como tercera fuente meteorológica en el sistema de dashboards de AEGIS.

### ¿Por qué Open-Meteo?

| Característica | OpenWeather | WeatherAPI.com | **Open-Meteo** |
|----------------|-------------|----------------|----------------|
| **API Key requerida** | ✅ Sí | ✅ Sí | ❌ **NO** |
| **Límite free tier** | 60 req/min | 1M req/mes | ∞ (uso no comercial) |
| **Modelos meteorológicos** | 1 (propietario) | 1 (propietario) | **15 modelos globales** |
| **Frecuencia actualización** | 10 min | 15 min | **1-6 horas** (según modelo) |
| **Datos disponibles** | Básicos | Básicos | **Muy completos** |
| **Cobertura global** | ✅ | ✅ | ✅ |

**Ventajas clave:**
- ✅ Sin API key → onboarding más rápido
- ✅ 15 modelos de institutos meteorológicos nacionales (NOAA, DWD, ECMWF, etc.)
- ✅ Datos hourly/daily/current muy detallados
- ✅ Open source y gratuito (no comercial)
- ✅ Excelente para verificación cruzada (consensus meteorológico)

---

## 📡 Especificación de la API

### Endpoint principal
```
GET https://api.open-meteo.com/v1/forecast
```

### Parámetros requeridos
```typescript
interface OpenMeteoRequestParams {
  latitude: number;      // WGS84 coordinate
  longitude: number;     // WGS84 coordinate
  current: string[];     // Variables actuales: ["temperature_2m", "relative_humidity_2m", ...]
  temperature_unit?: "celsius" | "fahrenheit";  // Default: celsius
  wind_speed_unit?: "kmh" | "ms" | "mph" | "kn";  // Default: kmh
  timezone?: string;     // Default: GMT (e.g., "America/Argentina/Buenos_Aires")
}
```

### Variables disponibles (current weather)
```typescript
const OPEN_METEO_CURRENT_VARS = [
  "temperature_2m",           // Temperatura a 2m altura (°C)
  "relative_humidity_2m",     // Humedad relativa (%)
  "apparent_temperature",     // Sensación térmica (°C)
  "precipitation",            // Precipitación actual (mm)
  "weather_code",             // Código WMO (0-99)
  "cloud_cover",              // Cobertura de nubes (%)
  "wind_speed_10m",           // Velocidad viento a 10m (km/h)
  "wind_direction_10m",       // Dirección viento (°)
  "is_day",                   // 1=día, 0=noche
];
```

### Estructura de respuesta
```json
{
  "latitude": -34.6,
  "longitude": -58.38,
  "elevation": 31.0,
  "generationtime_ms": 0.234,
  "utc_offset_seconds": -10800,
  "timezone": "America/Argentina/Buenos_Aires",
  "timezone_abbreviation": "ART",
  "current": {
    "time": "2026-02-09T15:00",
    "interval": 900,
    "temperature_2m": 28.5,
    "relative_humidity_2m": 65,
    "apparent_temperature": 31.2,
    "precipitation": 0.0,
    "weather_code": 3,
    "cloud_cover": 75,
    "wind_speed_10m": 15.3,
    "wind_direction_10m": 120,
    "is_day": 1
  },
  "current_units": {
    "time": "iso8601",
    "temperature_2m": "°C",
    "relative_humidity_2m": "%",
    ...
  }
}
```

### WMO Weather Codes (interpretación)
```typescript
const WMO_WEATHER_CODES: Record<number, string> = {
  0: "Cielo despejado",
  1: "Mayormente despejado",
  2: "Parcialmente nublado",
  3: "Nublado",
  45: "Neblina",
  48: "Neblina con escarcha",
  51: "Llovizna ligera",
  53: "Llovizna moderada",
  55: "Llovizna intensa",
  61: "Lluvia ligera",
  63: "Lluvia moderada",
  65: "Lluvia intensa",
  71: "Nevada ligera",
  73: "Nevada moderada",
  75: "Nevada intensa",
  80: "Chubascos ligeros",
  81: "Chubascos moderados",
  82: "Chubascos violentos",
  95: "Tormenta eléctrica",
  96: "Tormenta con granizo ligero",
  99: "Tormenta con granizo intenso"
};
```

---

## 🛠️ Implementación

### Paso 1: Geocoding (convertir ciudad → coordenadas)

Open-Meteo requiere lat/lon. Usá su API de geocoding:

```typescript
interface GeocodingResult {
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  timezone: string;
}

async function geocodeLocation(location: string): Promise<GeocodingResult | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=es&format=json`;
  
  const response = await fetch(url);
  if (!response.ok) return null;
  
  const data = await response.json();
  if (!data.results || data.results.length === 0) return null;
  
  const result = data.results[0];
  return {
    name: result.name,
    latitude: result.latitude,
    longitude: result.longitude,
    country: result.country,
    timezone: result.timezone || "GMT"
  };
}
```

### Paso 2: Clase OpenMeteoAPI

Agregá esto en `src/integrations/weather.ts`, después de `WeatherAPIClient`:

```typescript
// -- Open-Meteo adapter --

export class OpenMeteoAPI implements WeatherAPI {
  private readonly baseUrl = "https://api.open-meteo.com/v1/forecast";
  private readonly geocodingUrl = "https://geocoding-api.open-meteo.com/v1/search";

  async fetch(location: string): Promise<WeatherData> {
    // Step 1: Geocode location to get lat/lon
    const geoResult = await this.geocode(location);
    if (!geoResult) {
      throw new Error(`OpenMeteo: Could not geocode location "${location}"`);
    }

    // Step 2: Fetch weather data
    const weatherUrl = new URL(this.baseUrl);
    weatherUrl.searchParams.set("latitude", geoResult.latitude.toString());
    weatherUrl.searchParams.set("longitude", geoResult.longitude.toString());
    weatherUrl.searchParams.set("current", [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "weather_code",
      "wind_speed_10m",
    ].join(","));
    weatherUrl.searchParams.set("temperature_unit", "celsius");
    weatherUrl.searchParams.set("wind_speed_unit", "kmh");
    weatherUrl.searchParams.set("timezone", geoResult.timezone);

    const response = await fetch(weatherUrl.toString());
    if (!response.ok) {
      throw new Error(`OpenMeteo API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const current = data.current;

    // Convert WMO weather code to description
    const description = this.wmoCodeToDescription(current.weather_code);

    return {
      location: geoResult.name,
      temperature: Math.round(current.temperature_2m),
      feelsLike: Math.round(current.apparent_temperature),
      description,
      humidity: current.relative_humidity_2m,
      windSpeed: Math.round(current.wind_speed_10m),
      provider: "open-meteo",
    };
  }

  private async geocode(location: string): Promise<{
    name: string;
    latitude: number;
    longitude: number;
    timezone: string;
  } | null> {
    const url = `${this.geocodingUrl}?name=${encodeURIComponent(location)}&count=1&language=es&format=json`;

    try {
      const response = await fetch(url);
      if (!response.ok) return null;

      const data = await response.json();
      if (!data.results || data.results.length === 0) return null;

      const result = data.results[0];
      return {
        name: result.name,
        latitude: result.latitude,
        longitude: result.longitude,
        timezone: result.timezone || "GMT",
      };
    } catch (error) {
      console.error("OpenMeteo geocoding error:", error);
      return null;
    }
  }

  private wmoCodeToDescription(code: number): string {
    const descriptions: Record<number, string> = {
      0: "Cielo despejado",
      1: "Mayormente despejado",
      2: "Parcialmente nublado",
      3: "Nublado",
      45: "Neblina",
      48: "Neblina con escarcha",
      51: "Llovizna ligera",
      53: "Llovizna moderada",
      55: "Llovizna intensa",
      61: "Lluvia ligera",
      63: "Lluvia moderada",
      65: "Lluvia intensa",
      71: "Nevada ligera",
      73: "Nevada moderada",
      75: "Nevada intensa",
      80: "Chubascos ligeros",
      81: "Chubascos moderados",
      82: "Chubascos violentos",
      85: "Chubascos de nieve ligeros",
      86: "Chubascos de nieve intensos",
      95: "Tormenta eléctrica",
      96: "Tormenta con granizo ligero",
      99: "Tormenta con granizo intenso",
    };
    return descriptions[code] || `Código WMO ${code}`;
  }
}
```

### Paso 3: Integrar en fetchMultiSourceWeather

Modificá la función `fetchMultiSourceWeather` en `src/integrations/weather.ts`:

```typescript
export async function fetchMultiSourceWeather(
  location: string,
): Promise<MultiSourceWeatherData | null> {
  const providers: Array<{ name: string; api: WeatherAPI }> = [];

  // OpenWeather (con API key)
  if (process.env.OPENWEATHER_API_KEY) {
    providers.push({
      name: "openweather",
      api: new OpenWeatherAPI(process.env.OPENWEATHER_API_KEY),
    });
  }

  // WeatherAPI.com (con API key)
  if (process.env.WEATHERAPI_KEY) {
    providers.push({
      name: "weatherapi",
      api: new WeatherAPIClient(process.env.WEATHERAPI_KEY),
    });
  }

  // 🆕 Open-Meteo (sin API key)
  providers.push({
    name: "open-meteo",
    api: new OpenMeteoAPI(),
  });

  if (providers.length === 0) {
    return null;
  }

  // ... (resto del código igual)
}
```

**Nota:** Open-Meteo siempre estará disponible como fallback, incluso si no hay API keys configuradas.

### Paso 4: Actualizar fetchWeatherFromEnvironment

La función `fetchWeatherFromEnvironment` ya no necesita validar API keys obligatorias, porque Open-Meteo siempre funciona:

```typescript
export async function fetchWeatherFromEnvironment(
  location: string,
): Promise<MultiSourceWeatherData | null> {
  return fetchMultiSourceWeather(location);
  // Ya no devuelve null si no hay keys, porque Open-Meteo siempre está disponible
}
```

---

## 🧪 Tests

### Tests de integración (weather.test.ts)

Agregá estos tests después de los existentes:

```typescript
describe("OpenMeteoAPI", () => {
  it("should fetch weather data without API key", async () => {
    const api = new OpenMeteoAPI();
    const weather = await api.fetch("Buenos Aires");

    expect(weather.location).toContain("Buenos Aires");
    expect(weather.temperature).toBeTypeOf("number");
    expect(weather.feelsLike).toBeTypeOf("number");
    expect(weather.humidity).toBeGreaterThan(0);
    expect(weather.humidity).toBeLessThanOrEqual(100);
    expect(weather.windSpeed).toBeGreaterThanOrEqual(0);
    expect(weather.provider).toBe("open-meteo");
    expect(weather.description).toBeTypeOf("string");
  });

  it("should sanitize weather descriptions from Open-Meteo", async () => {
    const api = new OpenMeteoAPI();
    const weather = await api.fetch("Paris");

    const result = sanitize(weather.description);
    expect(result.sanitized).toBeTypeOf("string");
    expect(result.threatLevel).toBeLessThanOrEqual(ThreatLevel.LOW);
  });

  it("should handle invalid locations gracefully", async () => {
    const api = new OpenMeteoAPI();
    
    await expect(api.fetch("XXXINVALIDCITYXXX")).rejects.toThrow(
      /Could not geocode location/
    );
  });

  it("should convert WMO codes to Spanish descriptions", async () => {
    const api = new OpenMeteoAPI();
    const weather = await api.fetch("London");

    // WMO codes produce readable descriptions
    expect(weather.description).not.toMatch(/^\d+$/); // Not just a number
    expect(weather.description.length).toBeGreaterThan(5);
  });
});

describe("Multi-source with Open-Meteo", () => {
  it("should include Open-Meteo even without API keys", async () => {
    // Temporarily remove API keys
    const original = {
      openweather: process.env.OPENWEATHER_API_KEY,
      weatherapi: process.env.WEATHERAPI_KEY,
    };
    delete process.env.OPENWEATHER_API_KEY;
    delete process.env.WEATHERAPI_KEY;

    const result = await fetchMultiSourceWeather("Tokyo");

    expect(result).not.toBeNull();
    expect(result!.sources.length).toBe(1);
    expect(result!.sources[0].data.provider).toBe("open-meteo");

    // Restore
    process.env.OPENWEATHER_API_KEY = original.openweather;
    process.env.WEATHERAPI_KEY = original.weatherapi;
  });

  it("should combine Open-Meteo with other sources", async () => {
    const result = await fetchMultiSourceWeather("Berlin");

    expect(result).not.toBeNull();
    expect(result!.sources.length).toBeGreaterThanOrEqual(1);

    const hasOpenMeteo = result!.sources.some(
      (s) => s.data.provider === "open-meteo"
    );
    expect(hasOpenMeteo).toBe(true);
  });
});
```

---

## 🎨 Actualización de UI

### 1. Agregar badge para Open-Meteo

En `web/src/components/WeatherPanel.tsx`, asegurate de que el nuevo provider se muestre:

```tsx
const providerLabels: Record<string, { label: string; color: string }> = {
  openweather: { label: "OpenWeather", color: "#FF6B35" },
  weatherapi: { label: "WeatherAPI.com", color: "#4ECDC4" },
  "open-meteo": { label: "Open-Meteo", color: "#95E1D3" }, // 🆕
};
```

### 2. Destacar que no requiere API key

En la Card de Open-Meteo, agregá un badge especial:

```tsx
<Card
  title={
    <Space>
      <CloudOutlined />
      {providerLabels[source.data.provider]?.label || source.data.provider}
      {source.data.provider === "open-meteo" && (
        <Tag color="green" icon={<CheckCircleOutlined />}>
          Sin API key
        </Tag>
      )}
    </Space>
  }
  // ...resto del código
/>
```

---

## ✅ Checklist de implementación

### Backend
- [ ] Agregar clase `OpenMeteoAPI` con método `geocode()` y `wmoCodeToDescription()`
- [ ] Modificar `fetchMultiSourceWeather()` para incluir Open-Meteo
- [ ] Simplificar `fetchWeatherFromEnvironment()` (ya no devuelve null sin keys)
- [ ] Actualizar tipos TypeScript si es necesario

### Tests
- [ ] Test: `OpenMeteoAPI.fetch()` sin API key
- [ ] Test: Sanitización de descripciones Open-Meteo
- [ ] Test: Manejo de ciudades inválidas
- [ ] Test: Conversión WMO codes → español
- [ ] Test: Multi-source funciona solo con Open-Meteo
- [ ] Test: Promedio incluye Open-Meteo correctamente
- [ ] Ejecutar `npm test` → 241 + 6 = **247 tests pasando**

### Frontend
- [ ] Agregar `"open-meteo"` al objeto `providerLabels`
- [ ] Agregar badge "Sin API key" en Card de Open-Meteo
- [ ] Verificar que se muestra correctamente en WeatherPanel
- [ ] Test manual: buscar ciudad sin API keys (solo Open-Meteo debe funcionar)

### Documentación
- [ ] Actualizar `README.md` → agregar Open-Meteo a la lista de fuentes
- [ ] Actualizar `ESTADO.md` → mencionar 3 fuentes meteorológicas
- [ ] ~~Actualizar `WEATHER-API-KEYS.md`~~ (no aplica, no requiere key)

### Regresión
- [ ] Verificar que OpenWeather y WeatherAPI.com siguen funcionando
- [ ] Verificar que el promedio incluye las 3 fuentes
- [ ] Verificar que la sanitización funciona en las 3 fuentes
- [ ] Verificar que los badges de threat level aparecen correctamente

---

## 📊 Resultado esperado

### Antes (2 fuentes)
```
┌─────────────────────────────┐
│ OpenWeather: 28°C           │  (si hay OPENWEATHER_API_KEY)
│ WeatherAPI.com: 29°C        │  (si hay WEATHERAPI_KEY)
│ Promedio: 28.5°C            │
└─────────────────────────────┘
```

### Después (3 fuentes)
```
┌─────────────────────────────┐
│ OpenWeather: 28°C           │  (si hay OPENWEATHER_API_KEY)
│ WeatherAPI.com: 29°C        │  (si hay WEATHERAPI_KEY)
│ Open-Meteo: 27°C  [✓ Gratis]
│ Promedio: 28°C              │
└─────────────────────────────┘
```

**Ventaja clave:** Ahora el dashboard funciona **incluso sin API keys**, porque Open-Meteo siempre está disponible.

---

## 🚀 Orden sugerido de implementación

1. **Commit 1:** Agregar clase `OpenMeteoAPI` (backend)
2. **Commit 2:** Agregar tests de Open-Meteo
3. **Commit 3:** Integrar en `fetchMultiSourceWeather`
4. **Commit 4:** Actualizar UI con badge "Sin API key"
5. **Commit 5:** Actualizar documentación (README, ESTADO)

---

## 📚 Referencias

- **API Docs:** https://open-meteo.com/en/docs
- **Geocoding API:** https://open-meteo.com/en/docs/geocoding-api
- **WMO Weather Codes:** https://open-meteo.com/en/docs#weathervariables
- **Modelos disponibles:** https://open-meteo.com/en/docs#model-updates
- **Licencia:** Non-commercial use (ver términos en el sitio)

---

## 🔒 Consideraciones de seguridad

✅ **Sin API keys** → menos superficie de ataque  
✅ **Sanitización:** Todas las descripciones pasan por `sanitize()` igual que las otras fuentes  
✅ **Geocoding:** Validar que la respuesta de geocoding tenga `results` antes de acceder  
✅ **Error handling:** Capturar errores de red y devolver mensajes claros  
✅ **Rate limiting:** Open-Meteo no tiene límites explícitos, pero respetar uso razonable

---

**Documentación completa y lista para implementar.** 🎯
