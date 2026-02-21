# 🌦️ Cómo obtener API Keys para el Dashboard de Clima

AEGIS soporta múltiples fuentes de datos meteorológicos. Solo necesitás al menos **una** de las siguientes:

## OpenWeatherMap (Recomendado para empezar)

**Plan gratuito**: 60 requests/minuto, 1.000.000/mes

1. Registrate en: https://openweathermap.org/appid
2. Verificá tu email
3. Copiá tu API key del dashboard
4. Agregala al `.env`:
   ```bash
   OPENWEATHER_API_KEY=tu-api-key-aqui
   ```

## WeatherAPI.com (Más generoso)

**Plan gratuito**: 1.000.000 requests/mes

1. Registrate en: https://www.weatherapi.com/signup.aspx
2. Tu API key aparece inmediatamente en el dashboard
3. Agregala al `.env`:
   ```bash
   WEATHERAPI_KEY=tu-api-key-aqui
   ```

## Uso

```bash
# Con ambas configuradas → AEGIS usa las 2 y promedia resultados
export OPENWEATHER_API_KEY=xxx
export WEATHERAPI_KEY=yyy

# Con solo una → AEGIS usa esa fuente únicamente
export OPENWEATHER_API_KEY=xxx

# Levantar el proyecto
npm run server
cd web && npm run dev
```

## Seguridad

- Las API keys **nunca** llegan al frontend
- Todos los datos del clima pasan por el **Sanitizer** (detección de prompt injection)
- Clasificación: **PUBLIC** (accesible por todos los LLMs configurados)
- Amenazas detectadas se muestran en la UI con badges

## Próximos dashboards

- 📰 **Noticias** (NewsAPI + filtrado LLM para contenido sensible)
- 💰 **Cripto + Dólar Argentina** (CoinGecko + dolarapi.com, gratis sin API key)
