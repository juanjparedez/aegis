import { Select, Tag } from "antd";
import type { LLMInfo } from "../services/api";

interface LLMSelectorProps {
  llms: LLMInfo[];
  value: string;
  onChange: (value: string) => void;
}

const TIER_COLORS: Record<string, string> = {
  HIGH: "green",
  MEDIUM: "orange",
  LOW: "red",
  LOCAL_ONLY: "purple",
};

export function LLMSelector({ llms, value, onChange }: LLMSelectorProps) {
  return (
    <Select
      value={value}
      onChange={onChange}
      style={{ width: "100%" }}
      options={llms.map((llm) => ({
        value: llm.name,
        label: (
          <span>
            {llm.name}{" "}
            <Tag color={TIER_COLORS[llm.tier] ?? "default"} style={{ marginLeft: 4 }}>
              {llm.tier}
            </Tag>
          </span>
        ),
      }))}
    />
  );
}
