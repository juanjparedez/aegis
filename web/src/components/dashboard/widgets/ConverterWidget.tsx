import { useState, useMemo } from "react";
import { InputNumber, Select, Space, Typography, Divider } from "antd";
import { SwapOutlined, DollarOutlined } from "@ant-design/icons";
import type { CryptoResponse } from "../../../services/api";

const { Text, Title } = Typography;

interface ConverterWidgetProps {
  crypto: CryptoResponse | null;
  loading: boolean;
}

type Currency = "ARS" | "USD" | "BTC" | "ETH";

const CURRENCY_OPTIONS: { value: Currency; label: string }[] = [
  { value: "ARS", label: "ARS (Peso)" },
  { value: "USD", label: "USD (Dolar)" },
  { value: "BTC", label: "BTC (Bitcoin)" },
  { value: "ETH", label: "ETH (Ethereum)" },
];

export function ConverterWidget({ crypto }: ConverterWidgetProps) {
  const [amount, setAmount] = useState<number>(1);
  const [from, setFrom] = useState<Currency>("USD");
  const [to, setTo] = useState<Currency>("ARS");

  const rates = useMemo(() => {
    if (!crypto) return null;

    // Get blue dollar rate (or fallback to oficial)
    const blue = crypto.dolares.find((d) => d.casa === "blue");
    const oficial = crypto.dolares.find((d) => d.casa === "oficial");
    const usdArs = blue?.venta || oficial?.venta || 0;

    // Get crypto USD prices
    const btc = crypto.cryptos.find((c) => c.id === "bitcoin");
    const eth = crypto.cryptos.find((c) => c.id === "ethereum");

    // All rates relative to USD
    return {
      ARS: usdArs > 0 ? 1 / usdArs : 0,  // 1 ARS = X USD
      USD: 1,
      BTC: btc ? 1 / btc.usd : 0,          // 1 BTC price in USD -> 1/price = BTC per USD
      ETH: eth ? 1 / eth.usd : 0,
      // Direct USD values
      usdArs,
      btcUsd: btc?.usd || 0,
      ethUsd: eth?.usd || 0,
    };
  }, [crypto]);

  const result = useMemo(() => {
    if (!rates || amount <= 0) return null;

    // Convert from -> USD -> to
    let usdAmount: number;
    switch (from) {
      case "ARS": usdAmount = amount * rates.ARS; break;
      case "USD": usdAmount = amount; break;
      case "BTC": usdAmount = amount * rates.btcUsd; break;
      case "ETH": usdAmount = amount * rates.ethUsd; break;
    }

    let converted: number;
    switch (to) {
      case "ARS": converted = usdAmount * rates.usdArs; break;
      case "USD": converted = usdAmount; break;
      case "BTC": converted = usdAmount * rates.BTC; break;
      case "ETH": converted = usdAmount * rates.ETH; break;
    }

    return converted;
  }, [amount, from, to, rates]);

  const formatResult = (value: number, currency: Currency) => {
    if (currency === "BTC" || currency === "ETH") {
      return value < 0.0001 ? value.toExponential(4) : value.toFixed(8);
    }
    return value.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  if (!crypto) {
    return <Text type="secondary">Cargando datos...</Text>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Space.Compact style={{ width: "100%" }}>
        <InputNumber
          value={amount}
          onChange={(v) => setAmount(v || 0)}
          min={0}
          style={{ flex: 1 }}
          controls={false}
        />
        <Select
          value={from}
          onChange={setFrom}
          options={CURRENCY_OPTIONS}
          style={{ width: 140 }}
        />
      </Space.Compact>

      <div style={{ textAlign: "center" }}>
        <SwapOutlined style={{ fontSize: 18, color: "#1890ff", transform: "rotate(90deg)" }} />
      </div>

      <Space.Compact style={{ width: "100%" }}>
        <div style={{
          flex: 1,
          background: "#1a1a1a",
          border: "1px solid #303030",
          borderRadius: "6px 0 0 6px",
          padding: "4px 11px",
          display: "flex",
          alignItems: "center",
          minHeight: 32,
        }}>
          <Title level={5} style={{ margin: 0, color: "#52c41a", fontSize: 16 }}>
            {result !== null ? formatResult(result, to) : "—"}
          </Title>
        </div>
        <Select
          value={to}
          onChange={setTo}
          options={CURRENCY_OPTIONS}
          style={{ width: 140 }}
        />
      </Space.Compact>

      {rates && (
        <>
          <Divider style={{ margin: "4px 0", borderColor: "#303030" }} />
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Text type="secondary" style={{ fontSize: 10 }}>
              USD/ARS: {rates.usdArs.toLocaleString("es-AR")}
            </Text>
            {rates.btcUsd > 0 && (
              <Text type="secondary" style={{ fontSize: 10 }}>
                BTC: ${rates.btcUsd.toLocaleString("en-US")}
              </Text>
            )}
            {rates.ethUsd > 0 && (
              <Text type="secondary" style={{ fontSize: 10 }}>
                ETH: ${rates.ethUsd.toLocaleString("en-US")}
              </Text>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export const converterWidgetMeta = {
  type: "converter",
  label: "Conversor",
  icon: <DollarOutlined style={{ color: "#52c41a" }} />,
  defaultLevel: "standard" as const,
  defaultSize: { w: 4, h: 4 },
  minSize: { w: 3, h: 3 },
};
