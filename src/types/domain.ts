export type WorkspaceStatus = 'new' | 'working' | 'queued' | 'review' | 'published';
export type MessageRole = 'assistant' | 'user' | 'operator' | 'system';
export type OperatorMode = 'queue' | 'stream' | 'merge' | 'publish';

export type GuestSession = {
  guestId: string;
  username: string;
  workspaceId: string;
  messageCount: number;
  requiresLogin: boolean;
};

export type ChatMessage = {
  id: string;
  workspaceId: string;
  role: MessageRole;
  text: string;
  createdAt: string;
  status?: 'working' | 'queued' | 'streaming' | 'merged' | 'published';
  attachments?: UploadedFile[];
};

export type Workspace = {
  id: string;
  guestId: string;
  username: string;
  title: string;
  status: WorkspaceStatus;
  messageCount: number;
  requiresLogin: boolean;
  createdAt: string;
  updatedAt: string;
};

export type UploadedFile = {
  id: string;
  workspaceId: string;
  filename: string;
  mimetype: string;
  size: number;
  path: string;
  kind: 'image' | 'pdf' | 'code' | 'doc' | 'file';
  createdAt: string;
};

export type AdminThread = {
  workspaceId: string;
  username: string;
  title: string;
  status: WorkspaceStatus;
  lastMessage: string;
  updatedAt: string;
};
