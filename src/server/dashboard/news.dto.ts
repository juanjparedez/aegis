export interface NewsRequestDto {
  category?: string;
}

export interface NewsResponseDto {
  items: Array<{
    title: string;
    link: string;
    pubDate: string;
    source: string;
    category: string;
  }>;
  fetchedAt: string;
}
