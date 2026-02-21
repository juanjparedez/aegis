export interface FolderRoot {
  label: string;
  path: string;
  type: "wsl" | "windows";
}

export interface FolderEntry {
  name: string;
  path: string;
  hasChildren: boolean;
}
