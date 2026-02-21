import { Select, Spin } from "antd";
import { useEffect, useState } from "react";
import { fetchLMStudioModels, fetchGeminiModels } from "../services/api";

interface ModelOption {
  value: string;
  label: string;
}

interface ModelSelectorProps {
  value?: string;
  onChange: (value: string) => void;
  visible: boolean;
  llm: string;
}

async function loadOptions(llm: string): Promise<ModelOption[]> {
  if (llm === "lmstudio") {
    const models = await fetchLMStudioModels();
    return models.map((m) => ({
      value: m.modelKey,
      label: `${m.displayName} (${(m.sizeBytes / 1024 / 1024 / 1024).toFixed(1)}GB)`,
    }));
  }
  if (llm === "gemini") {
    const models = await fetchGeminiModels();
    return models.map((m) => ({
      value: m.id,
      label: m.displayName,
    }));
  }
  return [];
}

export function ModelSelector({ value, onChange, visible, llm }: ModelSelectorProps) {
  const [options, setOptions] = useState<ModelOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;

    setLoading(true);
    setOptions([]);
    loadOptions(llm)
      .then((opts) => {
        setOptions(opts);
        if (!value && opts.length > 0) {
          onChange(opts[0].value);
        }
      })
      .catch((err) => console.error("Failed to load models:", err))
      .finally(() => setLoading(false));
  }, [visible, llm]);

  if (loading) {
    return <Spin size="small" />;
  }

  return (
    <Select
      value={value}
      onChange={onChange}
      style={{ minWidth: 200 }}
      placeholder={`Elegir modelo de ${llm}...`}
      options={options}
    />
  );
}
