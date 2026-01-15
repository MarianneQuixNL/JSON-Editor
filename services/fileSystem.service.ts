import { FileAsset, SchemaAsset, FileType } from '../types';
import { logger } from './logger.service';

const STORAGE_KEYS = {
    FILES: 'katje_wb_files_v1',
    SCHEMAS: 'katje_wb_schemas_v1'
};

class FileSystemService {
  private files: FileAsset[] = [];
  private schemas: SchemaAsset[] = [];
  private listeners: (() => void)[] = [];

  constructor() {
      this.loadFromStorage();
  }

  private loadFromStorage() {
      try {
          const filesRaw = localStorage.getItem(STORAGE_KEYS.FILES);
          const schemasRaw = localStorage.getItem(STORAGE_KEYS.SCHEMAS);
          
          if (filesRaw) {
              this.files = JSON.parse(filesRaw);
          }
          if (schemasRaw) {
              this.schemas = JSON.parse(schemasRaw);
          }
      } catch (e) {
          console.error("Failed to load from local storage", e);
          logger.log('FileSystem', 'ERROR', { message: 'Failed to load persistent data', error: e });
      }
  }

  private saveToStorage() {
      try {
          localStorage.setItem(STORAGE_KEYS.FILES, JSON.stringify(this.files));
          localStorage.setItem(STORAGE_KEYS.SCHEMAS, JSON.stringify(this.schemas));
      } catch (e) {
          console.error("Failed to save to local storage", e);
          // Likely quota exceeded if many images are stored
          logger.log('FileSystem', 'ERROR', { message: 'Failed to save data (Quota Exceeded?)', error: e });
      }
  }

  addFile(file: FileAsset) {
    // If file exists, update it
    const existing = this.files.findIndex(f => f.name === file.name);
    if (existing >= 0) {
        this.files[existing] = file;
    } else {
        this.files.push(file);
    }
    this.notify();
  }

  removeFile(id: string) {
    this.files = this.files.filter(f => f.id !== id);
    this.notify();
  }

  renameFile(id: string, newName: string) {
      const f = this.files.find(f => f.id === id);
      if (f) {
          f.name = newName;
          this.notify();
      }
  }

  addSchema(schema: SchemaAsset) {
      if (!this.schemas.find(s => s.id === schema.id)) {
          this.schemas.push(schema);
          this.notify();
      }
  }

  removeSchema(id: string) {
      this.schemas = this.schemas.filter(s => s.id !== id);
      // Unlink files associated with this schema
      this.files.forEach(f => {
          if (f.schemaId === id) f.schemaId = undefined;
      });
      this.notify();
  }

  clearAll() {
      this.files = [];
      this.schemas = [];
      this.notify();
  }

  getFiles() {
    return [...this.files];
  }

  getSchemas() {
    return [...this.schemas];
  }

  getFile(id: string) {
      return this.files.find(f => f.id === id);
  }

  updateFileContent(id: string, content: string) {
      const f = this.files.find(f => f.id === id);
      if (f) {
          f.content = content;
          this.notify();
      }
  }

  linkFileToSchema(fileId: string, schemaId: string | undefined) {
      const f = this.files.find(f => f.id === fileId);
      if (f) {
          f.schemaId = schemaId;
          this.notify();
      }
  }
  
  // Save/Download file
  saveFile(id: string, newName?: string) {
      const f = this.files.find(f => f.id === id);
      if (!f) return;

      const nameToUse = newName || f.name;
      const blob = new Blob([f.content], { type: this.getMimeType(f.type) });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nameToUse;
      a.click();
      URL.revokeObjectURL(url);
  }

  private getMimeType(type: FileType): string {
      switch(type) {
          case 'JSON_DATA':
          case 'JSON_SCHEMA': return 'application/json';
          case 'MARKDOWN': return 'text/markdown';
          case 'XML': return 'application/xml';
          case 'TEXT': return 'text/plain';
          case 'IMAGE': return 'image/png'; // Generic fallack
          default: return 'text/plain';
      }
  }

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.saveToStorage();
    this.listeners.forEach(l => l());
  }
}

export const fileSystem = new FileSystemService();