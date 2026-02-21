export interface CheckoutDto {
  branch: string;
}

export interface CreateBranchDto {
  name: string;
  from?: string;
}

export interface CommitDto {
  message: string;
  files: string[];
}

export interface StageDto {
  files: string[];
}
