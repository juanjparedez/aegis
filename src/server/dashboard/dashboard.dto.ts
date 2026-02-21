export interface WeatherRequestDto {
  location: string;
  // Opcional: permitir especificar fuentes específicas
  sources?: string[]; // "openweather", "weatherapi"
}

export interface WeatherResponseDto {
  location: string;
  sources: Array<{
    provider: string;
    temperature: number;
    feelsLike: number;
    description: string;
    humidity: number;
    windSpeed: number;
    threatLevel: string; // "NONE", "LOW", "MEDIUM", "HIGH"
  }>;
  average: {
    temperature: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
  };
  maxThreatLevel: string;
  formattedForLLM?: string; // Para mostrar al LLM si es necesario
}
