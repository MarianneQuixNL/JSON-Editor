import React, { useState } from 'react';
import Dialog from './Dialog';
import { Job, JobStatus } from '../types';
import MarkdownViewer from './MarkdownViewer';
import { geminiService } from '../services/gemini.service';
import JsonTree from './JsonTree';
import { buildSchemaTree } from '../utils/schema.utils';

interface JobDialogProps {
  job: Job | null;
  isOpen: boolean;
  onClose: () => void;
}

const JobDialog: React.FC<JobDialogProps> = ({ job, isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'prompts' | 'result' | 'error' | 'requests' | 'responses'>('prompts');
  const [analysis, setAnalysis] = useState<string>('');

  if (!job) return null;

  const handleAnalyzeError = async () => {
    if (!job.error) return;
    try {
        const prompt = `Analyze this error:\nPrompt: ${job.prompts.user}\nError: ${job.error}`;
        const res = await geminiService.generateContent(prompt);
        setAnalysis(res.text);
    } catch (e) {
        setAnalysis("Could not analyze error.");
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const downloadReport = () => {
      let sourcesText = '';
      if (job.groundingMetadata?.groundingChunks) {
          sourcesText = '\n## Sources (Grounding)\n' + job.groundingMetadata.groundingChunks
              .map((c: any) => c.web ? `- [${c.web.title}](${c.web.uri})` : '')
              .filter((s: string) => s !== '')
              .join('\n');
      }

      const report = `# Job Report: ${job.name}
      
## System Prompt
${job.prompts.system}

## User Prompt
${job.prompts.user}

## Result
${typeof job.result === 'object' ? JSON.stringify(job.result, null, 2) : job.result || 'No result'}

${sourcesText}

## Error
${job.error || 'None'}
`;
      const blob = new Blob([report], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${job.name}-${job.timestamp}.md`;
      a.click();
  };

  const renderTabButton = (id: any, label: string) => (
      <button 
        onClick={() => setActiveTab(id)}
        className={`px-4 py-2 mr-1 rounded-t ${activeTab === id ? 'bg-lavender-700 text-white' : 'bg-dark-surface hover:bg-lavender-900/50 text-gray-400'}`}
      >
          {label}
      </button>
  );

  const renderSources = () => {
      if (!job.groundingMetadata?.groundingChunks) return null;
      
      return (
          <div className="mt-4 p-4 bg-dark-surface border border-lavender-700 rounded">
              <h3 className="text-sm font-bold text-lavender-300 mb-2 uppercase">Google Search Sources</h3>
              <ul className="space-y-1">
                  {job.groundingMetadata.groundingChunks.map((chunk: any, i: number) => {
                      if (chunk.web) {
                          return (
                              <li key={i} className="text-xs">
                                  <a 
                                      href={chunk.web.uri} 
                                      target="_blank" 
                                      rel="noreferrer" 
                                      className="text-blue-400 hover:text-blue-300 hover:underline flex items-center gap-2"
                                  >
                                      <span>🔗</span>
                                      <span>{chunk.web.title || chunk.web.uri}</span>
                                  </a>
                              </li>
                          );
                      }
                      return null;
                  })}
              </ul>
          </div>
      );
  };

  const renderResult = () => {
      let content = job.result;
      let isJson = false;
      let jsonObj = null;

      if (typeof content === 'object' && content !== null) {
          isJson = true;
          jsonObj = content;
      } else if (typeof content === 'string') {
          try {
              // Try to identify if string is JSON
              if (content.trim().startsWith('{') || content.trim().startsWith('[')) {
                  jsonObj = JSON.parse(content);
                  isJson = true;
              }
          } catch (e) {
              // Not JSON
          }
      }

      if (isJson && jsonObj) {
           const tree = buildSchemaTree(jsonObj, null);
           return (
               <div className="flex flex-col h-full overflow-hidden">
                   <div className="bg-dark-surface p-4 rounded shadow-inner flex-1 overflow-auto">
                       <JsonTree node={tree} />
                   </div>
                   {renderSources()}
               </div>
           );
      } else {
           return (
               <div className="flex flex-col h-full overflow-hidden">
                   <div className="flex-1 bg-white text-black rounded p-4 overflow-auto">
                       <MarkdownViewer content={String(content || 'No result')} />
                   </div>
                   {renderSources()}
               </div>
           );
      }
  };

  return (
    <Dialog 
        isOpen={isOpen} 
        onClose={onClose} 
        title={`Job: ${job.name} (${job.status})`} 
        level={1}
        onOk={downloadReport}
        okText="Download Report"
    >
      <div className="flex flex-col h-full">
        <div className="flex border-b border-lavender-700/50 mb-4 shrink-0">
            {renderTabButton('prompts', 'Prompts')}
            {renderTabButton('result', 'Result')}
            {job.status === JobStatus.FAILED && renderTabButton('error', 'Error')}
            {renderTabButton('requests', 'Requests')}
            {renderTabButton('responses', 'Responses')}
        </div>

        <div className="flex-1 overflow-hidden">
            {activeTab === 'prompts' && (
                <div className="space-y-4 h-full overflow-auto">
                    <div className="bg-dark-surface p-4 rounded border border-lavender-900">
                        <div className="flex justify-between mb-2">
                            <h3 className="font-bold text-lavender-300">System Instructions</h3>
                            <button onClick={() => copyToClipboard(job.prompts.system)} className="text-xs bg-lavender-800 px-2 py-1 rounded">Copy</button>
                        </div>
                        <pre className="whitespace-pre-wrap font-mono text-sm break-words">{job.prompts.system}</pre>
                    </div>
                    <div className="bg-dark-surface p-4 rounded border border-lavender-900">
                        <div className="flex justify-between mb-2">
                            <h3 className="font-bold text-lavender-300">User Prompt</h3>
                             <button onClick={() => copyToClipboard(job.prompts.user)} className="text-xs bg-lavender-800 px-2 py-1 rounded">Copy</button>
                        </div>
                        <pre className="whitespace-pre-wrap font-mono text-sm break-words">{job.prompts.user}</pre>
                    </div>
                </div>
            )}

            {activeTab === 'result' && (
                <div className="h-full overflow-auto">
                    {renderResult()}
                </div>
            )}

            {activeTab === 'error' && (
                <div className="space-y-4 h-full overflow-auto">
                    <div className="p-4 bg-red-900/20 border border-red-500 rounded">
                        <h3 className="text-red-400 font-bold">Error Message</h3>
                        <p className="font-mono text-red-200">{job.error}</p>
                    </div>
                    <button onClick={handleAnalyzeError} className="bg-lavender-600 px-4 py-2 rounded text-white">Analyze Error with AI</button>
                    {analysis && (
                        <div className="p-4 bg-dark-surface rounded border border-lavender-500">
                            <h4 className="font-bold mb-2">Analysis</h4>
                            <MarkdownViewer content={analysis} />
                        </div>
                    )}
                </div>
            )}
            
            {(activeTab === 'requests' || activeTab === 'responses') && (
                <div className="bg-dark-surface p-4 rounded font-mono text-sm overflow-auto h-full">
                     <div className="relative">
                         <button 
                            onClick={() => copyToClipboard(JSON.stringify(activeTab === 'requests' ? job.request : job.response, null, 2))} 
                            className="absolute top-0 right-0 text-xs bg-lavender-800 px-2 py-1 rounded z-10"
                         >Copy</button>
                         <pre className="whitespace-pre-wrap break-words">
                            {JSON.stringify(activeTab === 'requests' ? job.request : job.response, null, 2)}
                         </pre>
                     </div>
                </div>
            )}
        </div>
      </div>
    </Dialog>
  );
};

export default JobDialog;