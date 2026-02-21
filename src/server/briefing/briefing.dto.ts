import { DataSensitivity } from "../../router/router.js";

export interface BriefingDto {
  llm: string;
  message: string;
  sensitivity: DataSensitivity;
  sessionId?: string;
  projectId?: string; // @deprecated use projectIds
  projectIds?: string[];
  model?: string; // Optional model parameter for LMStudio
  images?: { mediaType: string; data: string }[];
}
