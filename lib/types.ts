export type UserRole = 'HEAD' | 'PCQI';

export type FileStatusFilter = 'all' | 'wait_head' | 'wait_pcqi' | 'completed' | 'rejected';

export interface PinnedItem {
  id: string;
  name: string;
  type: 'folder';
  parentId?: string;
  path?: string;
  status?: FileStatusFilter;
}

export interface SigOpts {
  autoKeywords?: string[];
  autoKeyword?: string;
  pinnedItems?: PinnedItem[];
  [key: string]: any;
}

export interface AuthUser {
  username: string;
  name: string;
  first_name: string;
  last_name: string;
  sig_opts: SigOpts;
  sig_image: string;
  role: UserRole;
  password?: string;
  session?: string;
}

export interface RejectionInfo {
  name: string;
  role: UserRole;
  reason: string;
  rejected_at: string;
}

export interface DriveFolder {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  modifiedTime?: string;
  parentId?: string;
  folderPath?: string;
  roles: UserRole[];
  rejection?: RejectionInfo | null;
  status?: 'pending' | 'completed' | 'rejected' | FileStatusFilter;
  lastAt?: string;
}

export interface DailyDateSummary {
  date: string;
  total: number;
  signedCount: number;
  rejectedCount: number;
}

export interface DailyResponse {
  dates: DailyDateSummary[];
  selectedDate: string;
  items: DriveFileItem[];
}

export interface SigPreset {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FolderRoots {
  pending: string;
  done: string;
  rejected: string;
}

export interface DriveMeta {
  id: string;
  name: string;
  parents: string[];
  exp: number;
}
