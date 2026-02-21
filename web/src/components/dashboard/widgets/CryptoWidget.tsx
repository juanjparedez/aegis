import { useState } from "react";
import { Typography, Card, Row, Col, Tag, Empty, Button, Modal } from "antd";
import { ArrowUpOutlined, ArrowDownOutlined } from "@ant-design/icons";
import type { CryptoResponse } from "../../../services/api";

const { Text } = Typography;

const MAX_VISIBLE = 3;

function formatARS(value: number): string {
  return value.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
}

function formatUSD(value: number): string {
  if (value >= 1) {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  }
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
}

function CryptoCard({ c }: { c: CryptoResponse["cryptos"][number] }) {
  const isPositive = c.usd24hChange >= 0;
  return (
    <Card bordered={false} size="small" style={{ background: "#252525" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <Text strong style={{ textTransform: "capitalize", fontSize: 12 }}>
          {c.id.replace(/-/g, " ")}
        </Text>
        <Tag
          color={isPositive ? "success" : "error"}
          icon={isPositive ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
          style={{ margin: 0, fontSize: 10 }}
        >
          {isPositive ? "+" : ""}{c.usd24hChange.toFixed(2)}%
        </Tag>
      </div>
      <Row>
        <Col span={12}>
          <Text type="secondary" style={{ fontSize: 10 }}>USD</Text>
          <div><Text style={{ fontSize: 13, fontWeight: 600 }}>{formatUSD(c.usd)}</Text></div>
        </Col>
        <Col span={12}>
          <Text type="secondary" style={{ fontSize: 10 }}>ARS</Text>
          <div><Text style={{ fontSize: 13, fontWeight: 600 }}>{formatARS(c.ars)}</Text></div>
        </Col>
      </Row>
    </Card>
  );
}

interface CryptoWidgetProps {
  crypto: CryptoResponse | null;
  loading: boolean;
}

export function CryptoWidget({ crypto, loading }: CryptoWidgetProps) {
  const [modalOpen, setModalOpen] = useState(false);

  if ((!crypto || crypto.cryptos.length === 0) && !loading) {
    return <Empty description="Sin datos de cripto" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  if (!crypto) return null;

  const allCryptos = crypto.cryptos;
  const visible = allCryptos.slice(0, MAX_VISIBLE);
  const hasMore = allCryptos.length > MAX_VISIBLE;

  return (
    <>
      <Row gutter={[8, 8]}>
        {visible.map((c) => (
          <Col xs={24} sm={12} md={12} lg={8} key={c.id}>
            <CryptoCard c={c} />
          </Col>
        ))}
      </Row>
      {hasMore && (
        <Button
          type="link"
          size="small"
          onClick={() => setModalOpen(true)}
          style={{ padding: "8px 0 0", fontSize: 12 }}
        >
          Ver todas ({allCryptos.length})
        </Button>
      )}
      <Modal
        title="Criptomonedas"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={700}
      >
        <Row gutter={[8, 8]}>
          {allCryptos.map((c) => (
            <Col xs={24} sm={12} md={8} key={c.id}>
              <CryptoCard c={c} />
            </Col>
          ))}
        </Row>
      </Modal>
    </>
  );
}

export const cryptoWidgetMeta = {
  type: "crypto",
  label: "Criptomonedas",
  icon: <span style={{ fontSize: 16 }}>&#8383;</span>,
  defaultLevel: "standard" as const,
  defaultSize: { w: 7, h: 4 },
  minSize: { w: 4, h: 3 },
};
