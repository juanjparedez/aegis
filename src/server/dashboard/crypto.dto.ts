export interface CryptoRequestDto {
  ids?: string; // Comma-separated coin IDs (e.g. "bitcoin,ethereum")
}

export interface CryptoResponseDto {
  dolares: Array<{
    nombre: string;
    compra: number;
    venta: number;
    casa: string;
    fechaActualizacion: string;
  }>;
  cryptos: Array<{
    id: string;
    symbol: string;
    usd: number;
    ars: number;
    usd24hChange: number;
  }>;
  fetchedAt: string;
}
