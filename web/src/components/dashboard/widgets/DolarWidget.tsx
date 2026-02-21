import { useState } from "react";
import { Typography, Card, Row, Col, Tag, Spin, Empty, Alert, Button, Modal } from "antd";
import { DollarOutlined } from "@ant-design/icons";
import type { CryptoResponse } from "../../../services/api";

const { Text } = Typography;

const CASA_COLORS: Record<string, string> = {
  blue: "#1890ff",
  oficial: "#52c41a",
  bolsa: "#faad14",
  contadoconliqui: "#eb2f96",
  tarjeta: "#722ed1",
  cripto: "#13c2c2",
  mayorista: "#fa8c16",
};

const VISIBLE_CASAS = ["blue", "oficial", "tarjeta", "cripto"];

function formatARS(value: number): string {
  return value.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
}

function DolarCard({ d }: { d: CryptoResponse["dolares"][number] }) {
  return (
    <Card bordered={false} size="small" style={{ background: "#252525" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <Text strong style={{ fontSize: 11 }}>{d.nombre}</Text>
        <Tag color={CASA_COLORS[d.casa] || "default"} style={{ margin: 0, fontSize: 10 }}>{d.casa}</Tag>
      </div>
      <Row>
        <Col span={12}>
          <Text type="secondary" style={{ fontSize: 10 }}>Compra</Text>
          <div><Text style={{ fontSize: 13, fontWeight: 600 }}>{formatARS(d.compra)}</Text></div>
        </Col>
        <Col span={12}>
          <Text type="secondary" style={{ fontSize: 10 }}>Venta</Text>
          <div><Text style={{ fontSize: 13, fontWeight: 600 }}>{formatARS(d.venta)}</Text></div>
        </Col>
      </Row>
    </Card>
  );
}

interface DolarWidgetProps {
  crypto: CryptoResponse | null;
  loading: boolean;
  error: string | null;
  onClearError: () => void;
}

export function DolarWidget({ crypto, loading, error, onClearError }: DolarWidgetProps) {
  const [modalOpen, setModalOpen] = useState(false);

  const allDolares = crypto?.dolares ?? [];
  const visibleDolares = allDolares.filter((d) => VISIBLE_CASAS.includes(d.casa));
  const hasMore = allDolares.length > visibleDolares.length;

  return (
    <div>
      {error && (
        <Alert message={error} type="error" showIcon closable onClose={onClearError} style={{ marginBottom: 12 }} />
      )}
      {loading && !crypto && (
        <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>
      )}
      {crypto && allDolares.length > 0 && (
        <>
          <Row gutter={[8, 8]}>
            {visibleDolares.map((d) => (
              <Col xs={12} sm={12} md={8} lg={6} key={d.casa}>
                <DolarCard d={d} />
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
              Ver todas ({allDolares.length})
            </Button>
          )}
          <Modal
            title="Cotizaciones Dolar"
            open={modalOpen}
            onCancel={() => setModalOpen(false)}
            footer={null}
            width={700}
          >
            <Row gutter={[8, 8]}>
              {allDolares.map((d) => (
                <Col xs={12} sm={12} md={8} key={d.casa}>
                  <DolarCard d={d} />
                </Col>
              ))}
            </Row>
          </Modal>
        </>
      )}
      {crypto && allDolares.length === 0 && !loading && (
        <Empty description="Sin datos de dolar" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  );
}

export const dolarWidgetMeta = {
  type: "dolar",
  label: "Cotizaciones Dolar",
  icon: <DollarOutlined style={{ color: "#52c41a" }} />,
  defaultLevel: "standard" as const,
  defaultSize: { w: 9, h: 3 },
  minSize: { w: 4, h: 3 },
};
