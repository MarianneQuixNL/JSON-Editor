import { LogEntry } from '../types';

// Simple in-memory log store
class LoggerService {
  private logs: LogEntry[] = [];
  private listeners: (() => void)[] = [];

  log(service: string, type: 'REQUEST' | 'RESPONSE' | 'ERROR', data: any) {
    const entry: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      service,
      type,
      data: JSON.parse(JSON.stringify(data)) // Deep copy
    };
    this.logs.unshift(entry);
    this.notify();
  }

  getLogs() {
    return this.logs;
  }

  clear() {
    this.logs = [];
    this.notify();
  }

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }

  // Helper to format data for display (truncate long strings unless requested)
  formatData(data: any): string {
    return JSON.stringify(data, (key, value) => {
        if (typeof value === 'string' && value.length > 100) {
            // Check if it looks like base64 (simplified check)
            if (/^[A-Za-z0-9+/=]+$/.test(value)) {
                return '<Encoded data>';
            }
        }
        return value;
    }, 2);
  }
}

export const logger = new LoggerService();
