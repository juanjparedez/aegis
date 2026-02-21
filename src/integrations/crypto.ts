import { sanitize } from "../sanitizer/sanitizer.js";

// -- Public interfaces --

export interface DolarQuote {
  nombre: string;
  compra: number;
  venta: number;
  casa: string;
  fechaActualizacion: string;
}

export interface CryptoPrice {
  id: string;
  symbol: string;
  usd: number;
  ars: number;
  usd24hChange: number;
}

export interface CryptoDashboardData {
  dolares: DolarQuote[];
  cryptos: CryptoPrice[];
  fetchedAt: string;
}

// -- Constants --

const DEFAULT_CRYPTO_IDS = "bitcoin,ethereum,solana,cardano,ripple";
const MAX_STRING_LENGTH = 200;

// -- Helpers --

function sanitizeString(value: unknown): string {
  if (typeof value !== "string") return "";
  const truncated = value.length > MAX_STRING_LENGTH
    ? value.slice(0, MAX_STRING_LENGTH) + "..."
    : value;
  return sanitize(truncated).sanitized;
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// -- Fetchers --

/**
 * Fetch dólar quotes from dolarapi.com
 */
export async function fetchDolares(): Promise<DolarQuote[]> {
  const response = await fetch("https://dolarapi.com/v1/dolares");
  if (!response.ok) {
    throw new Error(`dolarapi.com error: ${response.status} ${response.statusText}`);
  }

  const data: unknown[] = await response.json();

  return data.map((item: any) => ({
    nombre: sanitizeString(item.nombre),
    compra: toNumber(item.compra),
    venta: toNumber(item.venta),
    casa: sanitizeString(item.casa),
    fechaActualizacion: sanitizeString(item.fechaActualizacion),
  }));
}

/**
 * Fetch crypto prices from CoinGecko (free, no API key)
 */
export async function fetchCryptoPrices(ids?: string): Promise<CryptoPrice[]> {
  const coinIds = ids || DEFAULT_CRYPTO_IDS;
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coinIds)}&vs_currencies=usd,ars&include_24hr_change=true`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`CoinGecko API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  return coinIds.split(",").map((id) => {
    const coin = data[id];
    if (!coin) {
      return { id, symbol: id, usd: 0, ars: 0, usd24hChange: 0 };
    }
    return {
      id,
      symbol: id,
      usd: toNumber(coin.usd),
      ars: toNumber(coin.ars),
      usd24hChange: toNumber(coin.usd_24h_change),
    };
  });
}

/**
 * Fetch combined crypto dashboard data (graceful degradation)
 */
export async function fetchCryptoDashboard(ids?: string): Promise<CryptoDashboardData> {
  const [dolarResult, cryptoResult] = await Promise.allSettled([
    fetchDolares(),
    fetchCryptoPrices(ids),
  ]);

  const dolares = dolarResult.status === "fulfilled" ? dolarResult.value : [];
  const cryptos = cryptoResult.status === "fulfilled" ? cryptoResult.value : [];

  if (dolares.length === 0 && cryptos.length === 0) {
    throw new Error("All crypto/dolar sources failed");
  }

  return {
    dolares,
    cryptos,
    fetchedAt: new Date().toISOString(),
  };
}
