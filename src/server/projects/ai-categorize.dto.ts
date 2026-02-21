export interface AiCategorizeRequestDto {
  llm: string;
  sensitivity?: string;
  model?: string;
}

export interface SuggestedTask {
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "urgent";
}

export interface SuggestedEpic {
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "urgent";
  tasks: SuggestedTask[];
}

export interface AiCategorizeResponseDto {
  suggestedName: string;
  suggestedDescription: string;
  suggestedCategory: string;
  suggestedEpics: SuggestedEpic[];
  rawResponse: string;
}
