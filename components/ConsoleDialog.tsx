import React, { useState, useEffect } from 'react';
import Dialog from './Dialog';
import { logger } from '../services/logger.service';
import { LogEntry } from '../types';

interface ConsoleDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const ConsoleDialog: React.FC<ConsoleDialogProps> = ({ isOpen, onClose }) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeService, setActiveService] = useState<string>('All');
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set());

  useEffect(() => {
    setLogs(logger.getLogs());
    return logger.subscribe(() => setLogs(logger.getLogs()));
  }, [isOpen]);

  const toggleExpand = (id: string) => {
    const newSet = new Set(expandedLogs);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setExpandedLogs(newSet);
  };

  const services = ['All', ...Array.from(new Set(logs.map(l => l.service)))];
  const filteredLogs = activeService === 'All' ? logs : logs.filter(l => l.service === activeService);

  const downloadLogs = () => {
      const content = filteredLogs.map(l => `[${l.timestamp}] [${l.service}] ${l.type}\n${logger.formatData(l.data)}`).join('\n\n----------------\n\n');
      const blob = new Blob([content], {type: 'text/markdown'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `console-logs-${Date.now()}.md`;
      a.click();
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Console" level={1} onOk={downloadLogs} okText="Download">
        <div className="flex flex-col h-full">
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2 border-b border-lavender-800">
                {services.map(s => (
                    <button
                        key={s}
                        onClick={() => setActiveService(s)}
                        className={`px-3 py-1 rounded text-sm whitespace-nowrap ${activeService === s ? 'bg-lavender-600 text-white' : 'bg-dark-surface text-gray-400'}`}
                    >
                        {s}
                    </button>
                ))}
            </div>
            <div className="flex-1 overflow-auto space-y-2">
                {filteredLogs.map(log => (
                    <div key={log.id} className="bg-dark-surface border border-lavender-900/50 rounded overflow-hidden">
                        <div 
                            className="flex items-center justify-between p-2 bg-lavender-900/20 cursor-pointer hover:bg-lavender-900/40"
                            onClick={() => toggleExpand(log.id)}
                        >
                            <div className="flex gap-4 font-mono text-xs">
                                <span className="text-gray-400">{log.timestamp}</span>
                                <span className={`font-bold ${log.type === 'ERROR' ? 'text-red-400' : 'text-lavender-400'}`}>
                                    [{log.service}] {log.type}
                                </span>
                                {log.type === 'ERROR' && <span className="text-red-300 truncate max-w-md">{log.data.message || 'Error'}</span>}
                            </div>
                            <button 
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(JSON.stringify(log.data, null, 2)); }}
                                className="text-xs text-lavender-500 hover:text-white px-2"
                            >
                                📋
                            </button>
                        </div>
                        {expandedLogs.has(log.id) && (
                            <div className="p-2 bg-black/30 overflow-x-auto">
                                <pre className="font-mono text-xs text-gray-300">
                                    {logger.formatData(log.data)}
                                </pre>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    </Dialog>
  );
};

export default ConsoleDialog;
