import { useState, useEffect, useCallback } from "react";
import { Typography, List, Button, Spin, Empty } from "antd";
import { FolderOpenOutlined, ProjectOutlined } from "@ant-design/icons";
import { fetchProjects, type Project } from "../../../services/api";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

const { Text } = Typography;

interface ProjectsWidgetProps {
  onOpenProject: (project: Project) => void;
}

export function ProjectsWidget({ onOpenProject }: ProjectsWidgetProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchProjects();
      data.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      setProjects(data.slice(0, 5));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>;
  }

  if (projects.length === 0) {
    return <Empty description="No hay proyectos recientes" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  return (
    <List
      size="small"
      itemLayout="horizontal"
      dataSource={projects}
      renderItem={(item) => (
        <List.Item
          actions={[<Button type="link" size="small" onClick={() => onOpenProject(item)}>Abrir</Button>]}
          style={{ borderBottom: "1px solid #303030", padding: "6px 0" }}
        >
          <List.Item.Meta
            avatar={<FolderOpenOutlined style={{ fontSize: 18, color: "#1890ff" }} />}
            title={<Text style={{ color: "#fff", fontSize: 13 }}>{item.name}</Text>}
            description={<Text type="secondary" style={{ fontSize: 11 }}>{dayjs(item.updatedAt).fromNow()}</Text>}
          />
        </List.Item>
      )}
    />
  );
}

export const projectsWidgetMeta = {
  type: "projects",
  label: "Proyectos Recientes",
  icon: <ProjectOutlined style={{ color: "#1890ff" }} />,
  defaultLevel: "standard" as const,
  defaultSize: { w: 5, h: 4 },
  minSize: { w: 3, h: 3 },
};
