import { Space, Typography, Divider } from "antd";
import { LLMSelector } from "./LLMSelector";
import { SensitivityPicker } from "./SensitivityPicker";
import type { LLMInfo } from "../services/api";

const { Text } = Typography;

interface ConfigPanelProps {
  llms: LLMInfo[];
  selectedLLM: string;
  onSelectLLM: (llm: string) => void;
  sensitivity: string;
  onChangeSensitivity: (sensitivity: string) => void;
}

export function ConfigPanel({
  llms,
  selectedLLM,
  onSelectLLM,
  sensitivity,
  onChangeSensitivity,
}: ConfigPanelProps) {
  return (
    <div style={{ padding: "24px" }}>
      <Space direction="vertical" size="large" style={{ width: "100%" }}>
        <div>
          <Text strong style={{ fontSize: 16 }}>
            Configuración
          </Text>
        </div>
        <Divider style={{ margin: "12px 0", borderColor: "#303030" }} />
      </Space>
    </div>
  );
}
