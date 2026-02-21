import { Alert } from "antd";

interface SecurityBadgeProps {
  warnings: string[];
}

export function SecurityBadge({ warnings }: SecurityBadgeProps) {
  if (warnings.length === 0) return null;

  return (
    <Alert
      type="warning"
      message="Security Warning"
      description={
        <ul style={{ margin: 0, paddingLeft: 16 }}>
          {warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      }
      showIcon
      style={{ marginBottom: 12 }}
    />
  );
}
