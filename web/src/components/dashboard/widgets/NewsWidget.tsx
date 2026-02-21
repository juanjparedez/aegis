import { useState, useEffect, useCallback } from "react";
import { Typography, List, Tag, Space, Alert, Spin, Empty, Segmented, Button, Modal } from "antd";
import { ReadOutlined, LinkOutlined } from "@ant-design/icons";
import { fetchNews, type NewsResponse, type NewsCategory } from "../../../services/api";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

const { Text } = Typography;

const MAX_VISIBLE = 5;
const STORAGE_KEY = "aegis.newsCategory";

const CATEGORY_OPTIONS = [
  { value: "finance", label: "Finanzas" },
  { value: "argentina", label: "Argentina" },
  { value: "tech", label: "Tech" },
];

function NewsListItem({ item }: { item: NewsResponse["items"][number] }) {
  return (
    <List.Item style={{ borderBottom: "1px solid #303030", padding: "6px 0" }}>
      <List.Item.Meta
        title={
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "#d9d9d9", fontSize: 13 }}
          >
            {item.title} <LinkOutlined style={{ fontSize: 10, opacity: 0.5 }} />
          </a>
        }
        description={
          <Space size={8}>
            <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>{item.source}</Tag>
            {item.pubDate && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                {dayjs(item.pubDate).fromNow()}
              </Text>
            )}
          </Space>
        }
      />
    </List.Item>
  );
}

export function NewsWidget() {
  const [news, setNews] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY) || "finance"
  );
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async (cat?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchNews(cat as NewsCategory);
      setNews(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error fetching news");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(category);
  }, [load, category]);

  // Expose refresh for parent
  (NewsWidget as any).refresh = () => load(category);

  const handleCategoryChange = (value: string | number) => {
    const cat = value as string;
    setCategory(cat);
    localStorage.setItem(STORAGE_KEY, cat);
  };

  const allItems = news?.items ?? [];
  const visibleItems = allItems.slice(0, MAX_VISIBLE);
  const hasMore = allItems.length > MAX_VISIBLE;

  return (
    <div>
      <Segmented
        options={CATEGORY_OPTIONS}
        value={category}
        onChange={handleCategoryChange}
        size="small"
        style={{ marginBottom: 8, width: "100%" }}
        block
      />
      {error && (
        <Alert message={error} type="error" showIcon closable onClose={() => setError(null)} style={{ marginBottom: 8 }} />
      )}
      {loading && !news && (
        <div style={{ textAlign: "center", padding: 20 }}><Spin /></div>
      )}
      {allItems.length > 0 ? (
        <>
          <List
            size="small"
            itemLayout="horizontal"
            dataSource={visibleItems}
            renderItem={(item) => <NewsListItem item={item} />}
          />
          {hasMore && (
            <Button
              type="link"
              size="small"
              onClick={() => setModalOpen(true)}
              style={{ padding: "4px 0 0", fontSize: 12 }}
            >
              Ver m\u00e1s noticias...
            </Button>
          )}
          <Modal
            title="Noticias"
            open={modalOpen}
            onCancel={() => setModalOpen(false)}
            footer={null}
            width={700}
          >
            <div style={{ maxHeight: 500, overflow: "auto" }}>
              <List
                size="small"
                itemLayout="horizontal"
                dataSource={allItems}
                renderItem={(item) => <NewsListItem item={item} />}
              />
            </div>
          </Modal>
        </>
      ) : (
        !loading && <Empty description="Sin noticias disponibles" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  );
}

export const newsWidgetMeta = {
  type: "news",
  label: "Noticias",
  icon: <ReadOutlined style={{ color: "#1890ff" }} />,
  defaultLevel: "hero" as const,
  defaultSize: { w: 8, h: 5 },
  minSize: { w: 4, h: 3 },
};
