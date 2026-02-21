import { useState } from "react";
import { List, Checkbox, Input, Progress, Typography } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import type { WorkspaceTask } from "../../types";

interface SubtaskListProps {
  subtasks: WorkspaceTask[];
  onToggle: (id: string, done: boolean) => void;
  onAdd: (title: string) => void;
}

export function SubtaskList({ subtasks, onToggle, onAdd }: SubtaskListProps) {
  const [newTitle, setNewTitle] = useState("");

  const done = subtasks.filter((s) => s.status === "done").length;
  const total = subtasks.length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const handleAdd = () => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNewTitle("");
  };

  return (
    <div>
      {total > 0 && (
        <div style={{ marginBottom: 8 }}>
          <Progress percent={percent} size="small" format={() => `${done}/${total}`} />
        </div>
      )}
      <List
        size="small"
        dataSource={subtasks}
        renderItem={(item) => (
          <List.Item style={{ padding: "4px 0", border: "none" }}>
            <Checkbox
              checked={item.status === "done"}
              onChange={(e) => onToggle(item.id, e.target.checked)}
            >
              <Typography.Text
                delete={item.status === "done"}
                type={item.status === "done" ? "secondary" : undefined}
              >
                {item.title}
              </Typography.Text>
            </Checkbox>
          </List.Item>
        )}
        locale={{ emptyText: null }}
      />
      <Input
        size="small"
        placeholder="Agregar subtarea..."
        prefix={<PlusOutlined style={{ color: "#666" }} />}
        value={newTitle}
        onChange={(e) => setNewTitle(e.target.value)}
        onPressEnter={handleAdd}
        style={{ marginTop: 4 }}
      />
    </div>
  );
}
