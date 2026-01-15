import React, { useState, useEffect, useRef } from 'react';
import Logo from './components/Logo';
import Spinner from './components/Spinner';
import Dialog from './components/Dialog';
import MarkdownViewer from './components/MarkdownViewer';
import JobDialog from './components/JobDialog';
import ConsoleDialog from './components/ConsoleDialog';
import Tooltip from './components/Tooltip';
import FileSidebar from './components/FileSidebar';
import SchemaSidebar from './components/SchemaSidebar';
import JsonTree from './components/JsonTree';
import JobStatusBar from './components/JobStatusBar'; // Imported JobStatusBar
import { useJobs } from './hooks/useJobs';
import { Job, JobStatus, FileAsset, SchemaAsset, TooltipData } from './types';
import * as Constants from './constants';
import { jobManager } from './services/jobManager.service';
import { fileSystem } from './services/fileSystem.service';
import { geminiService } from './services/gemini.service';
import { buildSchemaTree, isValidSchema, getDefaultValueForType, extractLineage, getCleanKey, TreeNode, mapDataPathToSchemaPath } from './utils/schema.utils';
import { extractJsonFromText, findJsonPathOffset } from './utils/text.utils';

const App: React.FC = () => {
  const { jobs, createJob, deleteJob, cancelJob, retryJob, retryAllFailed, deleteAll } = useJobs();
  
  // State
  const [docDialog, setDocDialog] = useState<{ isOpen: boolean; title: string; content: string }>({ isOpen: false, title: '', content: '' });
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [jobDialogOpen, setJobDialogOpen] = useState<{ isOpen: boolean; job: Job | null }>({ isOpen: false, job: null });
  const [apiKeyDialogOpen, setApiKeyDialogOpen] = useState(false);
  
  // Generic Dialog States
  const [alertDialog, setAlertDialog] = useState<{ isOpen: boolean; title: string; message: string }>({ isOpen: false, title: '', message: '' });
  const [simpleConfirmDialog, setSimpleConfirmDialog] = useState<{ isOpen: boolean; title: string; message: string; onConfirm: () => void }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  // File System State
  const [files, setFiles] = useState<FileAsset[]>([]);
  const [schemas, setSchemas] = useState<SchemaAsset[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | undefined>();
  const [activeSchemaId, setActiveSchemaId] = useState<string | undefined>();
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  // Deletion Confirmation State
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean, id: string | null, type: 'FILE' | 'SCHEMA' }>({ isOpen: false, id: null, type: 'FILE' });

  // Command Center State
  const [overwriteMode, setOverwriteMode] = useState(false);
  const [promptText, setPromptText] = useState('');
  const [includeData, setIncludeData] = useState(true);
  const [includeSchema, setIncludeSchema] = useState(true);
  const [elementCount, setElementCount] = useState<number>(10);
  const [useSearch, setUseSearch] = useState(false);

  // View Mode State
  const [viewMode, setViewMode] = useState<'TREE' | 'RAW'>('TREE');
  const [rawError, setRawError] = useState<string | null>(null);

  // Highlighted Paths State (for Red Dot markers)
  const [highlightedPaths, setHighlightedPaths] = useState<Set<string>>(new Set());
  
  // Focused Path (for Navigation & Sync)
  const [focusedPath, setFocusedPath] = useState<string | null>(null);

  // Derived Schema Path for Highlight
  const [focusedSchemaPath, setFocusedSchemaPath] = useState<string[]>([]);

  // Drag State
  const [isDragging, setIsDragging] = useState(false);
  
  // Spinner
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Refs
  const rawTextareaRef = useRef<HTMLTextAreaElement>(null);

  // --- Derived State (Moved to Top) ---
  const selectedFile = files.find(f => f.id === selectedFileId);
  const linkedSchema = selectedFile?.schemaId ? schemas.find(s => s.id === selectedFile.schemaId) : undefined;
  
  let treeData: TreeNode | null = null;
  if (selectedFile && selectedFile.type === 'JSON_DATA') {
      try {
          const json = JSON.parse(selectedFile.content);
          treeData = buildSchemaTree(json, linkedSchema?.content);
      } catch (e) {
          treeData = null;
      }
  }

  useEffect(() => {
      // Subscribe to file system changes
      const unsub = fileSystem.subscribe(() => {
          setFiles(fileSystem.getFiles());
          setSchemas(fileSystem.getSchemas());
      });
      return unsub;
  }, []);

  // Update schema highlight path when data selection changes
  useEffect(() => {
      if (focusedPath && linkedSchema) {
          const pathArray = focusedPath.split('.');
          const schemaPath = mapDataPathToSchemaPath(pathArray, linkedSchema.content);
          setFocusedSchemaPath(schemaPath);
      } else {
          setFocusedSchemaPath([]);
      }
  }, [focusedPath, linkedSchema]);

  // Scroll to RAW position when switching view
  useEffect(() => {
      if (viewMode === 'RAW' && focusedPath && selectedFile && rawTextareaRef.current) {
           const offset = findJsonPathOffset(selectedFile.content, focusedPath.split('.'));
           if (offset >= 0) {
               rawTextareaRef.current.focus();
               rawTextareaRef.current.setSelectionRange(offset, offset);
               // Simple scroll attempt
               const lineHeight = 20; // Approx
               const lines = selectedFile.content.substring(0, offset).split('\n').length;
               rawTextareaRef.current.scrollTop = (lines * lineHeight) - 100; 
           }
      }
  }, [viewMode, focusedPath, selectedFile]);

  // Determine if the currently selected file is locked by a running job
  const isFileLocked = jobs.some(j => j.status === JobStatus.RUNNING && j.context?.fileId === selectedFileId);

  const openDoc = (title: string, content: string) => {
      setDocDialog({ isOpen: true, title, content });
  };

  const getJobCount = (status: JobStatus) => jobs.filter(j => j.status === status).length;

  // Drag Handlers
  const handleDragEnter = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
      setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isDragging) setIsDragging(true);
  };

  const handleMainDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleExternalFiles(e.dataTransfer.files);
    }
  };

  // Handle dropping a file onto a Schema in the right sidebar
  const handleSchemaDrop = async (schemaId: string, payload: FileList | string) => {
      const schema = schemas.find(s => s.id === schemaId);
      if (!schema) return;

      setIsProcessing(true);

      const processContent = async (content: string, mimeType: string, originalName: string) => {
          try {
              const cleanName = originalName.replace(/\.[^/.]+$/, "");
              const enrichedJsonString = await geminiService.enrichJsonData(
                  schema.content,
                  {}, // Empty current data, we are creating new
                  content,
                  mimeType,
                  true // Overwrite is true here because we are creating fresh from schema
              );
              
              const cleanJson = extractJsonFromText(enrichedJsonString);
              
              // Create new file
              fileSystem.addFile({
                  id: Math.random().toString(36).substr(2, 9),
                  name: `${cleanName}_processed.json`,
                  content: cleanJson,
                  type: 'JSON_DATA',
                  schemaId: schemaId
              });

          } catch (e) {
              console.error("Schema Drop Processing Failed", e);
          }
      };

      if (typeof payload === 'string') {
          // Internal File ID
          const internalFile = fileSystem.getFile(payload);
          if (internalFile) {
              await processContent(internalFile.content, internalFile.type === 'IMAGE' ? 'image/png' : 'text/plain', internalFile.name);
              // Delete the original file as requested ("delete the dropped file")
              fileSystem.removeFile(payload);
          }
          setIsProcessing(false);
      } else {
          // External FileList
          const files = Array.from(payload);
          for (const file of files) {
              const reader = new FileReader();
              reader.onload = async (e) => {
                  const content = e.target?.result as string;
                  await processContent(content, file.type, file.name);
                  // Since it's external, we can't delete it from OS, but we simply don't add the original to the workspace.
                  if (files.indexOf(file) === files.length - 1) setIsProcessing(false);
              };
              if (file.type.startsWith('image/')) reader.readAsDataURL(file);
              else reader.readAsText(file);
          }
      }
  };

  const handleExternalFiles = async (fileList: FileList, targetSchemaId?: string, targetFileId?: string) => {
        const droppedFiles = Array.from(fileList);
        
        for (const file of droppedFiles) {
             const reader = new FileReader();
             reader.onload = async (event) => {
                 const content = event.target?.result as string;
                 
                 // ENRICHMENT FLOW
                 // If dropped on a specific file, check if we can enrich it
                 if (targetFileId) {
                     // We create a job for this to handle context locking properly
                     createJob(
                        `Enrich: ${file.name}`,
                        Constants.DEFAULT_SYSTEM_INSTRUCTION,
                        `Enrich the file with this content: ${content}`,
                        targetFileId
                     );
                     return;
                 }

                 // STANDARD ANALYSIS FLOW
                 const prompt = `Analyze this file content. Return ONLY a JSON object: 
                 { 
                   "type": "JSON_SCHEMA" | "JSON_DATA" | "MARKDOWN" | "TEXT" | "IMAGE" | "XML", 
                   "suggestedName": "filename based on content",
                   "description": "short description"
                 }. 
                 
                 Content Preview: ${content.substring(0, 1000)}`;

                 // Analysis jobs generally don't lock a file since they are creating a new one
                 const job = createJob(`Analyze: ${file.name}`, Constants.DEFAULT_SYSTEM_INSTRUCTION, prompt);
                 
                 const interval = setInterval(() => {
                     const updatedJob = jobManager.getJobs().find(j => j.id === job.id);
                     if (updatedJob?.status === JobStatus.FINISHED) {
                         clearInterval(interval);
                         try {
                             const cleanJson = extractJsonFromText(updatedJob.result);
                             const analysis = JSON.parse(cleanJson);
                             
                             if (analysis.type === 'JSON_SCHEMA' && isValidSchema(JSON.parse(content))) {
                                 fileSystem.addSchema({
                                     id: Math.random().toString(36).substr(2, 9),
                                     name: file.name,
                                     content: JSON.parse(content)
                                 });
                             } else {
                                 fileSystem.addFile({
                                     id: Math.random().toString(36).substr(2, 9),
                                     name: analysis.suggestedName || file.name,
                                     content: content,
                                     type: analysis.type,
                                     schemaId: targetSchemaId
                                 });
                             }
                         } catch (e) {
                             console.error("Analysis Failed", e);
                             fileSystem.addFile({
                                 id: Math.random().toString(36).substr(2, 9),
                                 name: file.name,
                                 content: content,
                                 type: 'TEXT',
                                 schemaId: targetSchemaId
                             });
                         }
                     } else if (updatedJob?.status === JobStatus.FAILED) {
                         clearInterval(interval);
                     }
                 }, 1000);
             };

             if (file.type.startsWith('image/')) {
                 reader.readAsDataURL(file); 
             } else {
                 reader.readAsText(file);
             }
        }
  };

  const handleApiKeySelect = async () => {
    if ((window as any).aistudio) {
        await (window as any).aistudio.openSelectKey();
    } else {
        setAlertDialog({ isOpen: true, title: "Environment Error", message: "AI Studio environment not detected." });
    }
    setApiKeyDialogOpen(false);
  };

  const handleCreateFileFromSchema = (schemaId: string) => {
      const schema = schemas.find(s => s.id === schemaId);
      if (!schema) return;
      
      fileSystem.addFile({
          id: Math.random().toString(36).substr(2, 9),
          name: `new_${schema.name.replace('.schema', '').replace('.json', '')}.json`,
          content: '{}',
          type: 'JSON_DATA',
          schemaId: schemaId
      });
  };

  const traverseAndOperate = (
      fileId: string, 
      operation: (json: any) => void
  ) => {
      const file = fileSystem.getFile(fileId);
      if (!file || file.type !== 'JSON_DATA') return;
      try {
          const json = JSON.parse(file.content);
          operation(json);
          fileSystem.updateFileContent(fileId, JSON.stringify(json, null, 2));
      } catch (e) {
          console.error("JSON Op Failed", e);
      }
  };

  const handleJsonChange = (path: string[], value: any) => {
      if (!selectedFileId) return;
      setHighlightedPaths(new Set());
      traverseAndOperate(selectedFileId, (json) => {
          let current = json;
          for (let i = 0; i < path.length - 1; i++) {
              const key = getCleanKey(path[i]);
              if (current[key] === undefined) current[key] = {};
              current = current[key];
          }
          const lastKey = getCleanKey(path[path.length - 1]);
          current[lastKey] = value;
      });
  };

  const handleJsonAddNode = (path: string[], schema: any) => {
      if (!selectedFileId) return;
      setHighlightedPaths(new Set());
      traverseAndOperate(selectedFileId, (json) => {
          let target = json;
          for (let i = 0; i < path.length; i++) {
              const key = getCleanKey(path[i]);
              if (target[key] === undefined) {
                  if (i === path.length - 1) {
                      target[key] = getDefaultValueForType(schema);
                      return;
                  }
                  target[key] = {};
              }
              target = target[key];
          }
          
          if (Array.isArray(target)) {
              if (schema && schema.items) target.push(getDefaultValueForType(schema.items));
              else target.push("new_item");
          } else if (typeof target === 'object' && target !== null) {
              const baseKey = "new_property";
              let newKey = baseKey;
              let counter = 1;
              while (newKey in target) {
                  newKey = `${baseKey}_${counter++}`;
              }
              target[newKey] = "";
          }
      });
  };

  const handleJsonDelete = (path: string[]) => {
      if (!selectedFileId || path.length === 0) return;
      setHighlightedPaths(new Set());
      traverseAndOperate(selectedFileId, (json) => {
          let current = json;
          for (let i = 0; i < path.length - 1; i++) {
              const key = getCleanKey(path[i]);
              current = current[key];
              if (current === undefined) return;
          }
          const lastKeyRaw = path[path.length - 1];
          if (Array.isArray(current)) {
               const idx = typeof getCleanKey(lastKeyRaw) === 'number' 
                  ? getCleanKey(lastKeyRaw) as number 
                  : parseInt(lastKeyRaw.replace(/[\[\]]/g, ''));
               if (!isNaN(idx)) current.splice(idx, 1);
          } else {
              delete current[lastKeyRaw];
          }
      });
  };

  const handleJsonRenameKey = (path: string[], newKey: string) => {
      if (!selectedFileId || path.length === 0) return;
      setHighlightedPaths(new Set());
      traverseAndOperate(selectedFileId, (json) => {
          let current = json;
          for (let i = 0; i < path.length - 1; i++) {
              const key = getCleanKey(path[i]);
              current = current[key];
              if (current === undefined) return;
          }
          const oldKey = path[path.length - 1];
          if (Array.isArray(current)) return; 
          if (oldKey !== newKey) {
              const value = current[oldKey];
              delete current[oldKey];
              current[newKey] = value;
          }
      });
  };

  const handleNodeSelect = (path: string[]) => {
      const pathStr = path.join('.');
      setFocusedPath(pathStr);
  };

  const handleGenerateNode = async (path: string[]) => {
      if (!selectedFileId || !selectedFile) return;
      const targetId = selectedFileId; 

      let contextJsonStr = "{}";
      try {
          const fullJson = JSON.parse(selectedFile.content);
          const prunedContext = extractLineage(fullJson, path);
          contextJsonStr = JSON.stringify(prunedContext, null, 2);
      } catch (e) {
          console.error("Context Extraction Failed", e);
      }

      const onSuccess = (result: string) => {
          try {
              const cleanJson = extractJsonFromText(result);
              const value = JSON.parse(cleanJson);
              
              traverseAndOperate(targetId, (json) => {
                  let current = json;
                  for (let i = 0; i < path.length - 1; i++) {
                      const key = getCleanKey(path[i]);
                      if (current[key] === undefined) current[key] = {};
                      current = current[key];
                  }
                  const lastKey = getCleanKey(path[path.length - 1]);
                  current[lastKey] = value;
              });
              
              setHighlightedPaths(new Set([path.join('.')]));
          } catch (e) {
              console.error("Failed to parse generated data", e);
          }
      };

      createJob(
          `Generate: ${path.join('.')}`,
          Constants.DEFAULT_SYSTEM_INSTRUCTION,
          `Generate value for ${path.join('.')} based on schema and context.
          
          STRICT CONSTRAINTS:
          1. Value must conform strictly to the SCHEMA type and constraints.
          2. DO NOT add properties, fields, or keys not defined in the schema.
          3. Return ONLY valid JSON for this specific field.

          SCHEMA:
          ${JSON.stringify(linkedSchema?.content || {}, null, 2)}
          
          CONTEXT (Pruned to relevant lineage):
          ${contextJsonStr}
          
          ${useSearch ? "Use Google Search if needed." : ""}
          Return ONLY the JSON value for this specific field.`,
          selectedFileId,
          { enableSearch: useSearch, onSuccess }
      );
  };
  
  const handleCompleteNode = async (path: string[]) => {
      if (!selectedFileId || !selectedFile) return;
      const targetId = selectedFileId;

      let contextJsonStr = "{}";
      let similarItemsStr = "";

      try {
          const fullJson = JSON.parse(selectedFile.content);
          const prunedContext = extractLineage(fullJson, path);
          contextJsonStr = JSON.stringify(prunedContext, null, 2);

          // Attempt to find siblings
          const parentPath = path.slice(0, -1);
          if (parentPath.length > 0) {
              let current = fullJson;
              for (const p of parentPath) {
                  current = current[getCleanKey(p)];
              }
              const lastKey = getCleanKey(path[path.length - 1]);
              const parentOfTarget = Array.isArray(current) ? current : null;
              
              if (!parentOfTarget && parentPath.length > 0) {
                   let ptr = fullJson;
                   for(let i=0; i<path.length-1; i++) { ptr = ptr[getCleanKey(path[i])]; }
                   if (Array.isArray(ptr)) {
                       const targetIdx = typeof lastKey === 'number' ? lastKey : parseInt(String(lastKey));
                       const otherIdx = targetIdx === 0 ? 1 : 0;
                       if (ptr[otherIdx]) {
                           similarItemsStr = `\n\nSAMPLE SIBLING DATA (For reuse/consistency):\n${JSON.stringify(ptr[otherIdx], null, 2)}`;
                       }
                   }
              }
          }
      } catch (e) {}

      const onSuccess = (result: string) => {
          try {
              const cleanJson = extractJsonFromText(result);
              const value = JSON.parse(cleanJson);
              
              traverseAndOperate(targetId, (json) => {
                  let current = json;
                  for (let i = 0; i < path.length; i++) {
                      const key = getCleanKey(path[i]);
                      if (current[key] === undefined) current[key] = {};
                      current = current[key];
                  }
                  
                  if (typeof value === 'object' && value !== null) {
                      Object.assign(current, value);
                  }
              });
              setHighlightedPaths(new Set([path.join('.')]));
          } catch (e) {
               console.error("Failed to parse completion data", e);
          }
      };

      createJob(
          `Complete: ${path.join('.')}`,
          Constants.DEFAULT_SYSTEM_INSTRUCTION,
          `Complete the object at ${path.join('.')}, generating missing child nodes.
          
          STRICT CONSTRAINTS:
          1. You must ONLY generate properties explicitly defined in the provided SCHEMA.
          2. Do NOT add any properties, fields, or keys that are not in the schema.
          3. Return ONLY valid JSON matching the schema.

          SCHEMA:
          ${JSON.stringify(linkedSchema?.content || {}, null, 2)}
          
          INSTRUCTIONS:
          1. Analyze the Context and Schema.
          2. Generate all missing fields found in the schema.
          
          CONTEXT (Pruned):
          ${contextJsonStr}
          ${similarItemsStr}

          Return ONLY the JSON object content for this node.`,
          selectedFileId,
          { enableSearch: useSearch, onSuccess }
      );
  };

  const handleAutoMapNode = async (path: string[]) => {
      if (!selectedFileId || !selectedFile || !linkedSchema) return;
      const targetId = selectedFileId;
      const keyName = path[path.length - 1];

      let contextJsonStr = "{}";
      let unknownValueStr = "";

      try {
          const fullJson = JSON.parse(selectedFile.content);
          const prunedContext = extractLineage(fullJson, path.slice(0, -1)); // Parent context
          contextJsonStr = JSON.stringify(prunedContext, null, 2);
          
          let valPtr = fullJson;
          for(const p of path) valPtr = valPtr[getCleanKey(p)];
          unknownValueStr = JSON.stringify(valPtr);
      } catch (e) {}

      const cleanUpOldNode = () => {
        traverseAndOperate(targetId, (json) => {
             let parent = json;
             for (let i = 0; i < path.length - 1; i++) {
                 const key = getCleanKey(path[i]);
                 parent = parent[key];
             }
             const oldKey = path[path.length - 1];
             if (!Array.isArray(parent)) {
                 delete parent[oldKey];
             }
        });
      };

      const onSuccess = (result: string) => {
          try {
              const cleanJson = extractJsonFromText(result);
              const mappedData = JSON.parse(cleanJson);
              
              cleanUpOldNode(); // Remove old

              traverseAndOperate(targetId, (json) => {
                  let parent = json;
                  for (let i = 0; i < path.length - 1; i++) {
                      const key = getCleanKey(path[i]);
                      parent = parent[key];
                  }
                  if (typeof mappedData === 'object' && mappedData !== null) {
                      Object.assign(parent, mappedData);
                  }
              });
              setHighlightedPaths(new Set([path.slice(0, -1).join('.')])); // Highlight parent
          } catch (e) {
              console.error("Failed to parse automap data", e);
          }
      };

      const onFailure = (error: string) => {
          console.log("Auto-map failed, removing node anyway as requested.", error);
          cleanUpOldNode(); 
      };

      createJob(
          `Auto-Map: ${keyName}`,
          Constants.DEFAULT_SYSTEM_INSTRUCTION,
          `The field "${keyName}" with value ${unknownValueStr} is NOT in the schema.
          
          Task: Map this unknown data to the correct schema fields for the parent object.
          
          STRICT CONSTRAINTS:
          1. Use ONLY keys present in the SCHEMA.
          2. Do not invent new fields.
          
          SCHEMA for context:
          ${JSON.stringify(linkedSchema.content, null, 2)}
          
          PARENT CONTEXT:
          ${contextJsonStr}
          
          Return ONLY valid JSON to merge into the parent object.`,
          selectedFileId,
          { onSuccess, onFailure }
      );
  };

  const handleBatchAutoMap = () => {
      if (!selectedFileId) { setAlertDialog({ isOpen: true, title: "No File", message: "Please select a file first." }); return; }
      if (!treeData) { setAlertDialog({ isOpen: true, title: "Invalid Data", message: "Unable to parse JSON data." }); return; }
      if (!linkedSchema) { setAlertDialog({ isOpen: true, title: "No Schema", message: "No Schema Linked." }); return; }
      
      const unknowns: string[][] = [];
      const findUnknowns = (node: any, currentPath: string[]) => {
          if (node.isUnknown) unknowns.push(currentPath);
          if (node.children) node.children.forEach((c: any) => findUnknowns(c, [...currentPath, c.key]));
      };
      findUnknowns(treeData, []);
      
      if (unknowns.length === 0) { setAlertDialog({ isOpen: true, title: "Nothing to Map", message: "No unknown fields found." }); return; }
      
      setSimpleConfirmDialog({
          isOpen: true,
          title: "Confirm Auto-Map",
          message: `Found ${unknowns.length} unknown fields. Create jobs to map them?`,
          onConfirm: () => {
              unknowns.forEach(path => handleAutoMapNode(path));
              setSimpleConfirmDialog(prev => ({ ...prev, isOpen: false }));
          }
      });
  };

  const handleBatchCompleteMissing = () => {
      if (!selectedFileId) { setAlertDialog({ isOpen: true, title: "No File", message: "Please select a file first." }); return; }
      if (!treeData) { setAlertDialog({ isOpen: true, title: "Invalid Data", message: "Unable to parse JSON data." }); return; }
      
      const missing: string[][] = [];
      const findMissing = (node: any, currentPath: string[]) => {
          if (node.isMissing && node.isRequired) missing.push(currentPath);
          if (node.children) node.children.forEach((c: any) => findMissing(c, [...currentPath, c.key]));
      };
      findMissing(treeData, []);
      
      if (missing.length === 0) { setAlertDialog({ isOpen: true, title: "No Missing Fields", message: "No missing required fields found." }); return; }
      
      setSimpleConfirmDialog({
          isOpen: true,
          title: "Confirm Complete",
          message: `Found ${missing.length} missing required fields. Create jobs to complete them?`,
          onConfirm: () => {
              missing.forEach(path => handleGenerateNode(path));
              setSimpleConfirmDialog(prev => ({ ...prev, isOpen: false }));
          }
      });
  };

  const handleBatchCompleteOptional = () => {
      if (!selectedFileId) { setAlertDialog({ isOpen: true, title: "No File", message: "Please select a file first." }); return; }
      if (!treeData) { setAlertDialog({ isOpen: true, title: "Invalid Data", message: "Unable to parse JSON data." }); return; }
      
      const missingOptional: string[][] = [];
      const findMissingOptional = (node: any, currentPath: string[]) => {
          if (node.isMissing && !node.isRequired) missingOptional.push(currentPath);
          if (node.children) node.children.forEach((c: any) => findMissingOptional(c, [...currentPath, c.key]));
      };
      findMissingOptional(treeData, []);
      
      if (missingOptional.length === 0) { setAlertDialog({ isOpen: true, title: "No Optional Fields", message: "No missing optional fields found." }); return; }
      
      setSimpleConfirmDialog({
          isOpen: true,
          title: "Confirm Complete Optional",
          message: `Found ${missingOptional.length} missing optional fields. Create jobs to complete them?`,
          onConfirm: () => {
              missingOptional.forEach(path => handleGenerateNode(path));
              setSimpleConfirmDialog(prev => ({ ...prev, isOpen: false }));
          }
      });
  };

  const handleAddMoreElements = async (path: string[]) => {
      if (!selectedFileId || !selectedFile) return;
      const targetId = selectedFileId;

      let contextJsonStr = "{}";
      try {
          const fullJson = JSON.parse(selectedFile.content);
          const prunedContext = extractLineage(fullJson, path);
          contextJsonStr = JSON.stringify(prunedContext, null, 2);
      } catch (e) {}

      const onSuccess = (result: string) => {
          try {
              const cleanJson = extractJsonFromText(result);
              const value = JSON.parse(cleanJson);
              
              if (Array.isArray(value)) {
                  traverseAndOperate(targetId, (json) => {
                      let current = json;
                      for (let i = 0; i < path.length; i++) {
                          const key = getCleanKey(path[i]);
                          current = current[key];
                      }
                      if (Array.isArray(current)) {
                          current.push(...value);
                      }
                  });
                  setHighlightedPaths(new Set([path.join('.')]));
              }
          } catch (e) {
              console.error("Failed to parse array elements", e);
          }
      };

      createJob(
          `Add Items: ${path.join('.')}`,
          Constants.DEFAULT_SYSTEM_INSTRUCTION,
          `Generate ${elementCount} NEW items for the array at ${path.join('.')}. 
          
          STRICT CONSTRAINTS:
          1. Items must conform strictly to the SCHEMA definition for array items.
          2. Do not invent properties not in the schema items.

          SCHEMA:
          ${JSON.stringify(linkedSchema?.content || {}, null, 2)}
          
          CONTEXT (Pruned to relevant lineage):
          ${contextJsonStr}
          
          Return ONLY a JSON Array containing the new items.`,
          selectedFileId,
          { enableSearch: useSearch, onSuccess }
      );
  };

  // --- Implement missing event handlers ---
  
  const initiateFileDeletion = (id: string) => {
      setDeleteConfirm({ isOpen: true, id, type: 'FILE' });
  };

  const initiateSchemaDeletion = (id: string) => {
      setDeleteConfirm({ isOpen: true, id, type: 'SCHEMA' });
  };

  const confirmDeletion = () => {
      if (deleteConfirm.id) {
          if (deleteConfirm.type === 'FILE') {
              fileSystem.removeFile(deleteConfirm.id);
              if (selectedFileId === deleteConfirm.id) setSelectedFileId(undefined);
          } else {
              fileSystem.removeSchema(deleteConfirm.id);
              if (activeSchemaId === deleteConfirm.id) setActiveSchemaId(undefined);
          }
      }
      setDeleteConfirm({ isOpen: false, id: null, type: 'FILE' });
  };

  const toggleViewMode = () => {
      setViewMode(prev => prev === 'TREE' ? 'RAW' : 'TREE');
  };

  const handleRawChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (!selectedFileId) return;
      const newVal = e.target.value;
      fileSystem.updateFileContent(selectedFileId, newVal);
      
      try {
          JSON.parse(newVal);
          setRawError(null);
      } catch (err: any) {
          setRawError(err.message);
      }
  };

  const handleCommandExecute = async () => {
      if (!selectedFileId || !selectedFile || !promptText.trim()) return;

      const systemInstruction = Constants.DEFAULT_SYSTEM_INSTRUCTION;
      let finalUserPrompt = promptText;
      let contextData = "";

      if (includeSchema && linkedSchema) {
           contextData += `\nSCHEMA:\n${JSON.stringify(linkedSchema.content, null, 2)}\n`;
      }

      if (includeData) {
          contextData += `\nCURRENT DATA:\n${selectedFile.content}\n`;
      }

      finalUserPrompt += `\n\nCONTEXT:\n${contextData}\n\nTask: Modify the JSON data based on the command. Return ONLY the valid JSON object.`;

      const onSuccess = (result: string) => {
           const clean = extractJsonFromText(result);
           try {
               // Validate
               JSON.parse(clean);
               fileSystem.updateFileContent(selectedFileId, clean);
               setPromptText('');
           } catch (e) {
               console.error("Command execution result invalid JSON", e);
           }
      };

      createJob(
          `Command: ${selectedFile.name}`,
          systemInstruction,
          finalUserPrompt,
          selectedFileId,
          { enableSearch: useSearch, onSuccess }
      );
  };

  const handlePromptKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleCommandExecute();
      }
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-dark-bg text-gray-200">
      {/* Header */}
      <header className="h-12 bg-lavender-950 border-b border-lavender-800 flex items-center px-4 justify-between shrink-0">
        <div className="flex items-center">
            <Logo />
            <span className="font-bold text-lg tracking-tight text-lavender-100">{Constants.APP_NAME}</span>
        </div>
      </header>

      {/* Menu Bar */}
      <div className="h-8 bg-dark-surface border-b border-lavender-800/50 flex items-center px-2 gap-1 text-sm shrink-0">
         {/* ... (Menu Logic Remains Similar) ... */}
         {/* Keeping menu concise for update, assume same structure as previous but correct context */}
         <div className="group relative">
            <button className="px-3 py-1 hover:bg-lavender-800/50 rounded">File</button>
            <div className="absolute top-full left-0 hidden group-hover:block w-40 bg-dark-surface border border-lavender-700 shadow-xl z-50">
                <button onClick={() => { if(selectedFile) fileSystem.saveFile(selectedFile.id); }} className={`block w-full text-left px-4 py-2 hover:bg-lavender-700 ${!selectedFile ? 'text-gray-500' : ''}`}>Save Current</button>
                <div className="border-t border-gray-700 my-1"></div>
                <button onClick={() => { 
                    jobManager.clear(); 
                    fileSystem.clearAll();
                    setSelectedFileId(undefined);
                    setActiveSchemaId(undefined);
                    setHighlightedPaths(new Set());
                    setFocusedPath(null);
                }} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">Clear UI</button>
            </div>
        </div>
        
        <div className="group relative">
            <button className={`px-3 py-1 rounded ${selectedFile ? 'hover:bg-lavender-800/50' : 'text-gray-600'}`}>Tools</button>
             <div className="absolute top-full left-0 hidden group-hover:block w-64 bg-dark-surface border border-lavender-700 shadow-xl z-50">
                <button 
                    onClick={handleBatchAutoMap} 
                    className={`block w-full text-left px-4 py-2 hover:bg-lavender-700 ${!selectedFile ? 'text-gray-500 cursor-not-allowed' : ''}`}
                    disabled={!selectedFile}
                >
                    Auto-map Unknown Fields
                </button>
                <button 
                    onClick={handleBatchCompleteMissing} 
                    className={`block w-full text-left px-4 py-2 hover:bg-lavender-700 ${!selectedFile ? 'text-gray-500 cursor-not-allowed' : ''}`}
                    disabled={!selectedFile}
                >
                    Complete Missing (Required)
                </button>
                <button 
                    onClick={handleBatchCompleteOptional} 
                    className={`block w-full text-left px-4 py-2 hover:bg-lavender-700 ${!selectedFile ? 'text-gray-500 cursor-not-allowed' : ''}`}
                    disabled={!selectedFile}
                >
                    Complete Optional (Missing)
                </button>
            </div>
        </div>

        <div className="group relative">
            <button className="px-3 py-1 hover:bg-lavender-800/50 rounded">Settings</button>
             <div className="absolute top-full left-0 hidden group-hover:block w-48 bg-dark-surface border border-lavender-700 shadow-xl z-50">
                <button onClick={() => setApiKeyDialogOpen(true)} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">API Key...</button>
                <button onClick={() => setConsoleOpen(true)} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">Console</button>
            </div>
        </div>
        <div className="flex-1"></div>
        <div className="group relative">
             <button className="px-3 py-1 hover:bg-lavender-800/50 rounded flex items-center gap-1">Documents <span>❓</span></button>
             <div className="absolute top-full right-0 hidden group-hover:block w-56 bg-dark-surface border border-lavender-700 shadow-xl z-50">
                <button onClick={() => openDoc("System Instructions", Constants.DOC_SYSTEM_INSTRUCTIONS)} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">System Instructions</button>
                <button onClick={() => openDoc("User Manual", Constants.DOC_USER_MANUAL)} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">User Manual</button>
                <button onClick={() => openDoc("Code Overview", Constants.DOC_CODE_OVERVIEW)} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">Code Overview</button>
                <button onClick={() => openDoc("Changes", Constants.DOC_CHANGES)} className="block w-full text-left px-4 py-2 hover:bg-lavender-700">Changes</button>
            </div>
        </div>
      </div>

      {/* Main Area */}
      <main className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <FileSidebar 
            files={files} 
            schemas={schemas} 
            onSelectFile={file => { setSelectedFileId(file.id); setViewMode('TREE'); setRawError(null); setFocusedPath(null); }}
            onSaveFile={file => fileSystem.saveFile(file.id)}
            onRenameFile={(id, name) => fileSystem.renameFile(id, name)}
            onDeleteFile={initiateFileDeletion}
            onDropFileOnGroup={(fid, sid) => fileSystem.linkFileToSchema(fid, sid)}
            onDropExternalFiles={handleExternalFiles}
            setTooltip={setTooltip}
            selectedFileId={selectedFileId}
            overwriteMode={overwriteMode}
            setOverwriteMode={setOverwriteMode}
        />

        {/* Center: Drop Zone & Editor & Command Center */}
        <div className="flex-1 flex flex-col bg-gradient-to-br from-dark-bg to-lavender-950/20 relative">
             
             {/* Spinner Overlay */}
             {(isProcessing || isFileLocked) && (
                 <div className="absolute inset-0 z-50 bg-black/60 flex flex-col items-center justify-center backdrop-blur-sm">
                     <Spinner size={100} color="rainbow" />
                     <div className="mt-4 text-xl font-bold text-white animate-pulse">
                        {isFileLocked ? 'File Locked by Job...' : 'Processing...'}
                     </div>
                 </div>
             )}

             {/* Drop Zone / Editor */}
             <div 
                className="flex-1 relative flex flex-col overflow-hidden"
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDrop={handleMainDrop}
             >
                {/* Drag Overlay */}
                {isDragging && (
                    <div 
                        className="absolute inset-4 z-50 bg-lavender-950/90 border-4 border-dashed border-lavender-400 rounded-xl flex flex-col items-center justify-center backdrop-blur-sm"
                        onDragLeave={handleDragLeave}
                        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                        onDrop={handleMainDrop}
                    >
                        <div className="text-8xl mb-6 animate-pulse">📥</div>
                        <h2 className="text-4xl font-bold text-lavender-100 mb-2">Drop Files Here</h2>
                        <button onClick={(e) => { e.stopPropagation(); setIsDragging(false); }} className="px-8 py-3 bg-red-600/80 hover:bg-red-500 text-white font-bold rounded shadow-lg flex items-center gap-2 border border-red-400"><span>✕</span> Cancel Drop</button>
                    </div>
                )}

                {/* Empty State */}
                {!selectedFile && !isDragging && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="text-center opacity-20">
                            <div className="text-6xl mb-4">📥</div>
                            <h2 className="text-2xl font-bold text-lavender-200">Drop files here</h2>
                            <p>JSON, XML, Markdown, Images</p>
                        </div>
                    </div>
                )}

                {/* Editor Content */}
                {selectedFile && (
                    <div className="flex-1 flex flex-col overflow-hidden p-4">
                        <div className="flex justify-between items-center mb-4 border-b border-lavender-800 pb-2 shrink-0">
                            <h2 className="text-xl font-bold text-lavender-100">{selectedFile.name}</h2>
                            <div className="flex items-center gap-4">
                                {selectedFile.type === 'JSON_DATA' && (
                                    <div className="flex bg-black/50 rounded p-1 border border-lavender-900">
                                        <button 
                                            onClick={toggleViewMode} 
                                            className={`px-3 py-0.5 rounded text-xs font-bold ${viewMode === 'TREE' ? 'bg-lavender-600 text-white' : 'text-gray-400 hover:text-white'}`}
                                        >
                                            Tree
                                        </button>
                                        <button 
                                            onClick={toggleViewMode} 
                                            className={`px-3 py-0.5 rounded text-xs font-bold ${viewMode === 'RAW' ? 'bg-lavender-600 text-white' : 'text-gray-400 hover:text-white'}`}
                                        >
                                            Raw JSON
                                        </button>
                                    </div>
                                )}
                                <div className="text-sm text-gray-400">
                                    {linkedSchema ? `Schema: ${linkedSchema.name}` : 'No Schema Linked'}
                                </div>
                            </div>
                        </div>

                        <div className="flex-1 overflow-auto bg-dark-surface rounded shadow-inner relative">
                            {selectedFile.type === 'JSON_DATA' ? (
                                viewMode === 'TREE' ? (
                                    treeData ? (
                                        <div className="p-4">
                                            <JsonTree 
                                                node={treeData} 
                                                onUpdate={handleJsonChange}
                                                onAdd={handleJsonAddNode}
                                                onDelete={handleJsonDelete}
                                                onRenameKey={handleJsonRenameKey}
                                                onGenerate={handleGenerateNode}
                                                onComplete={handleCompleteNode}
                                                onAddMore={handleAddMoreElements}
                                                onAutoMap={handleAutoMapNode}
                                                onSelect={handleNodeSelect}
                                                isUnassigned={!linkedSchema}
                                                highlightedPaths={highlightedPaths}
                                                focusedPath={focusedPath}
                                            />
                                        </div>
                                    ) : (
                                        <div className="p-10 text-center text-red-400">Invalid JSON Data. Switch to Raw View to fix.</div>
                                    )
                                ) : (
                                    <div className="h-full flex flex-col">
                                         <textarea 
                                            ref={rawTextareaRef}
                                            className="flex-1 w-full h-full bg-black text-green-400 font-mono text-sm p-4 outline-none resize-none"
                                            value={selectedFile.content}
                                            onChange={handleRawChange}
                                         />
                                         {rawError && (
                                             <div className="bg-red-900/80 text-white px-4 py-2 text-sm font-bold border-t border-red-500">
                                                 {rawError}
                                             </div>
                                         )}
                                    </div>
                                )
                            ) : selectedFile.type === 'IMAGE' ? (
                                <div className="flex justify-center p-10">
                                    <img src={selectedFile.content} alt={selectedFile.name} className="max-w-full max-h-[70vh] rounded shadow-2xl border border-lavender-700" />
                                </div>
                            ) : (
                                <div className="h-full bg-white text-black p-4 rounded overflow-auto font-mono text-sm whitespace-pre-wrap">
                                    {selectedFile.content}
                                </div>
                            )}
                        </div>
                    </div>
                )}
             </div>

             {/* Command Center (Footer Area) */}
             {selectedFile && selectedFile.type === 'JSON_DATA' && (
                 <div className="h-44 bg-dark-surface border-t border-lavender-800 p-4 flex flex-col gap-2 shrink-0">
                     <div className="flex justify-between items-center">
                         <div className="text-xs font-bold text-lavender-300 uppercase">Command Center</div>
                         <div className="text-xs text-gray-400">Target: {selectedFile.name}</div>
                     </div>
                     <textarea
                        value={promptText}
                        onChange={(e) => setPromptText(e.target.value)}
                        onKeyDown={handlePromptKeyDown}
                        placeholder="Enter command... (e.g. 'Populate missing fields with realistic data')"
                        className="flex-1 bg-black/30 border border-lavender-700 rounded p-2 text-sm text-white resize-none focus:border-lavender-500 outline-none font-mono"
                     />
                     <div className="flex items-center justify-between">
                         <div className="flex items-center gap-4 text-xs text-gray-300">
                             <label className="flex items-center gap-1 cursor-pointer" title="Enable Google Search Grounding">
                                 <input type="checkbox" checked={useSearch} onChange={e => setUseSearch(e.target.checked)} className="rounded bg-black/50 border-gray-600" />
                                 <span className={useSearch ? "text-blue-300 font-bold" : ""}>Web Search / Grounding</span>
                             </label>

                             <div className="h-4 border-l border-gray-700 mx-2"></div>

                             <label className="flex items-center gap-1 cursor-pointer">
                                 <input type="checkbox" checked={includeData} onChange={e => setIncludeData(e.target.checked)} className="rounded bg-black/50 border-gray-600" />
                                 Include JSON
                             </label>
                             <label className="flex items-center gap-1 cursor-pointer">
                                 <input type="checkbox" checked={includeSchema} onChange={e => setIncludeSchema(e.target.checked)} className="rounded bg-black/50 border-gray-600" />
                                 Include Schema
                             </label>
                             
                             <div className="flex items-center gap-2 border-l border-gray-700 pl-4">
                                <span className="text-lavender-400">Count:</span>
                                <input 
                                    type="number" 
                                    min="1" 
                                    max="100" 
                                    value={elementCount} 
                                    onChange={(e) => setElementCount(parseInt(e.target.value) || 1)}
                                    className="w-16 bg-black/30 border border-gray-600 rounded px-2 py-0.5 text-center text-white focus:border-lavender-500 outline-none"
                                />
                             </div>
                         </div>
                         <button 
                            onClick={handleCommandExecute}
                            disabled={!promptText.trim() || isFileLocked}
                            className="bg-lavender-600 hover:bg-lavender-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-6 py-1.5 rounded font-bold text-sm transition-colors shadow-lg shadow-lavender-900/20"
                         >
                             Execute Command
                         </button>
                     </div>
                 </div>
             )}
        </div>

        {/* Right Sidebar */}
        <SchemaSidebar 
            schemas={schemas}
            activeSchemaId={activeSchemaId}
            onSelectSchema={setActiveSchemaId}
            onCreateFile={handleCreateFileFromSchema}
            onDeleteSchema={initiateSchemaDeletion}
            onDropOnSchema={handleSchemaDrop}
            focusedSchemaPath={focusedSchemaPath}
        />
      </main>

      {/* Footer */}
      <footer className="h-8 bg-dark-surface border-t border-lavender-800 flex items-center px-4 justify-between shrink-0 text-sm select-none z-10 relative">
          <div className="flex items-center gap-4">
               {/* Job Status Bar */}
               <JobStatusBar onOpenJob={(job) => setJobDialogOpen({ isOpen: true, job })} />
          </div>
          <div className="text-gray-500 text-xs">Powered by Katje AI</div>
      </footer>

      <Tooltip data={tooltip} />
      <Dialog isOpen={docDialog.isOpen} onClose={() => setDocDialog({ ...docDialog, isOpen: false })} title={docDialog.title} level={1} hideOk><div className="h-full bg-white rounded text-black p-4 overflow-y-auto"><MarkdownViewer content={docDialog.content} /></div></Dialog>
      <ConsoleDialog isOpen={consoleOpen} onClose={() => setConsoleOpen(false)} />
      <JobDialog isOpen={jobDialogOpen.isOpen} job={jobDialogOpen.job} onClose={() => setJobDialogOpen({ ...jobDialogOpen, isOpen: false })} />
      <Dialog isOpen={apiKeyDialogOpen} onClose={() => setApiKeyDialogOpen(false)} title="Select API Key" level={1} okText="Select Key" onOk={handleApiKeySelect}><div className="p-4 space-y-4"><p>Please select a Google Cloud Project with billing enabled.</p><p className="text-sm text-gray-400">See <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" className="text-lavender-400 underline">Billing Documentation</a> for details.</p></div></Dialog>
      
      {/* Alert Dialog */}
      <Dialog 
        isOpen={alertDialog.isOpen}
        onClose={() => setAlertDialog(prev => ({ ...prev, isOpen: false }))}
        title={alertDialog.title}
        level={1}
        hideOk
      >
          <div className="p-6 text-center">
              <div className="text-4xl mb-4 text-lavender-300">⚠️</div>
              <h3 className="text-xl font-bold text-white mb-2">{alertDialog.title}</h3>
              <p className="text-gray-300 whitespace-pre-wrap">{alertDialog.message}</p>
          </div>
      </Dialog>

      {/* Generic Confirmation Dialog */}
       <Dialog 
        isOpen={simpleConfirmDialog.isOpen}
        onClose={() => setSimpleConfirmDialog(prev => ({ ...prev, isOpen: false }))}
        title={simpleConfirmDialog.title}
        level={1}
        okText="Confirm"
        onOk={simpleConfirmDialog.onConfirm}
      >
          <div className="p-6 text-center">
              <div className="text-4xl mb-4 text-lavender-300">❓</div>
              <h3 className="text-xl font-bold text-white mb-2">{simpleConfirmDialog.title}</h3>
              <p className="text-gray-300 whitespace-pre-wrap">{simpleConfirmDialog.message}</p>
          </div>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog 
        isOpen={deleteConfirm.isOpen} 
        onClose={() => setDeleteConfirm({isOpen: false, id: null, type: 'FILE'})} 
        title={`Confirm ${deleteConfirm.type === 'FILE' ? 'File' : 'Schema'} Deletion`} 
        level={1}
        okText="Delete"
        onOk={confirmDeletion}
      >
          <div className="p-6 text-center">
              <div className="text-4xl mb-4">🗑️</div>
              <h3 className="text-xl font-bold text-white mb-2">Delete {deleteConfirm.type === 'FILE' ? 'File' : 'Schema'}?</h3>
              <p className="text-gray-300">Are you sure you want to delete this {deleteConfirm.type === 'FILE' ? 'file' : 'schema'}? This action cannot be undone.</p>
          </div>
      </Dialog>
    </div>
  );
};

export default App;