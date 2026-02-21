import { Select, Tag } from "antd";

interface SensitivityPickerProps {
  value: string;
  onChange: (value: string) => void;
}

const SENSITIVITIES = [
  { value: "public", label: "Public", color: "green" },
  { value: "work", label: "Work", color: "blue" },
  { value: "personal", label: "Personal", color: "orange" },
  { value: "health", label: "Health", color: "gold" },
  { value: "financial", label: "Financial", color: "red" },
];

export function SensitivityPicker({ value, onChange }: SensitivityPickerProps) {
  return (
    <Select
      value={value}
      onChange={onChange}
      style={{ width: "100%" }}
      options={SENSITIVITIES.map((s) => ({
        value: s.value,
        label: (
          <span>
            <Tag color={s.color}>{s.label}</Tag>
          </span>
        ),
      }))}
    />
  );
}
