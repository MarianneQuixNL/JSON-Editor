import React from 'react';

export enum JobStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  FINISHED = 'FINISHED',
  FAILED = 'FAILED'
}

export interface Job {
  id: string;
  name: string;
  status: JobStatus;
  timestamp: number;
  prompts: {
    system: string;
    user: string;
  };
  context?: {
    fileId?: string; // The file this job is modifying
  };
  request: any; // Raw request payload
  response: any; // Raw response payload
  result: any; // Processed result (text, image url, etc.)
  groundingMetadata?: any; // Google Search Grounding Metadata
  error?: string;
  onSuccess?: (result: string) => void;
  onFailure?: (error: string) => void;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  service: string;
  type: 'REQUEST' | 'RESPONSE' | 'ERROR';
  data: any;
}

export interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  level?: 1 | 2; // 1 = 95vw, 2 = 90vw
  onOk?: () => void;
  okText?: string;
  onClear?: () => void;
  hideOk?: boolean;
}

export type SpinnerColor = 'white' | 'black' | 'red' | 'green' | 'blue' | 'yellow' | 'violet' | 'brown' | 'orange' | 'rainbow';
export type SpinnerSize = 50 | 100 | 200 | 400;

export interface TreeItem {
  id: string;
  label: string;
  children?: TreeItem[];
}

// File System Types
export type FileType = 'JSON_DATA' | 'JSON_SCHEMA' | 'MARKDOWN' | 'TEXT' | 'IMAGE' | 'XML' | 'UNKNOWN';

export interface FileAsset {
  id: string;
  name: string;
  content: string; // Text content or Base64 for images
  type: FileType;
  schemaId?: string; // Linked schema ID
}

export interface SchemaAsset {
  id: string;
  name: string;
  content: any; // Parsed JSON schema
}

export interface TooltipData {
  title: string;
  details: string; // Can be text or a small preview string
  x: number;
  y: number;
}