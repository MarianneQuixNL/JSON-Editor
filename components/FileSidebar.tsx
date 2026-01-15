import React, { useState } from 'react';
import { FileAsset, TooltipData, SchemaAsset } from '../types';

interface FileSidebarProps {
  files: FileAsset[];
  schemas: SchemaAsset[];
  onSelectFile: (file: FileAsset) => void;
  onSaveFile: (file: FileAsset) => void;
  onRenameFile: (id: string, newName: string) => void;
  onDeleteFile: (id: string) => void;
  onDropFileOnGroup: (fileId: string, schemaId: string | undefined) => void;
  onDropExternalFiles: (files: FileList, targetSchemaId?: string, targetFileId?: string) => void;
  setTooltip: (data: TooltipData | null) => void;
  selectedFileId?: string;
  overwriteMode: boolean;
  setOverwriteMode: (val: boolean) => void;
}

const FileSidebar: React.FC<FileSidebarProps> = ({ 
    files, schemas, onSelectFile, onSaveFile, onRenameFile, onDeleteFile, 
    onDropFileOnGroup, onDropExternalFiles, setTooltip, selectedFileId,
    overwriteMode, setOverwriteMode
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const toggleGroup = (id: string) => {
      const newSet = new Set(collapsedGroups);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      setCollapsedGroups(newSet);
  };

  const handleDragStart = (e: React.DragEvent, fileId: string) => {
      e.dataTransfer.setData('text/file-id', fileId);
  };

  const handleGroupDrop = (e: React.DragEvent, schemaId: string | undefined) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverId(null);
      
      const internalId = e.dataTransfer.getData('text/file-id');
      if (internalId) {
          onDropFileOnGroup(internalId, schemaId);
      } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropExternalFiles(e.dataTransfer.files, schemaId, undefined);
      }
  };

  const handleFileDrop = (e: React.DragEvent, targetFile: FileAsset) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverId(null);

      // We only support dropping external files onto a file for enrichment (not internal files yet)
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropExternalFiles(e.dataTransfer.files, undefined, targetFile.id);
      }
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
      e.preventDefault();
      e.stopPropagation();
      if (dragOverId !== id) setDragOverId(id);
  };

  const handleDragLeave = (e: React.DragEvent) => {
      e.preventDefault();
      setDragOverId(null);
  };

  const handleMouseEnter = (e: React.MouseEvent, file: FileAsset) => {
      if (editingId === file.id) return;
      let preview = '';
      if (file.type === 'IMAGE') {
          preview = '[Image Content]';
      } else {
          preview = file.content.substring(0, 200) + (file.content.length > 200 ? '...' : '');
      }
      
      setTooltip({
          title: file.name,
          details: `Type: ${file.type}\n\n${preview}`,
          x: e.clientX,
          y: e.clientY
      });
  };

  const startEditing = (e: React.MouseEvent, file: FileAsset) => {
      e.stopPropagation();
      setEditingId(file.id);
      setEditName(file.name);
  };

  const saveEditing = (id: string) => {
      if (editName.trim()) {
          onRenameFile(id, editName.trim());
      }
      setEditingId(null);
  };

  const formatFileName = (name: string) => {
      return name.replace(/\.[^/.]+$/, "");
  };

  const renderFileItem = (file: FileAsset) => (
      <div 
        key={file.id} 
        className={`flex items-center justify-between px-2 py-1 text-sm cursor-pointer rounded transition-colors
            ${selectedFileId === file.id ? 'bg-lavender-900/50 border-l-2 border-lavender-500' : ''}
            ${dragOverId === file.id ? 'bg-green-900/40 ring-1 ring-green-500' : 'hover:bg-lavender-900/30'}
        `}
        onClick={() => onSelectFile(file)}
        draggable
        onDragStart={(e) => handleDragStart(e, file.id)}
        onDrop={(e) => handleFileDrop(e, file)}
        onDragOver={(e) => handleDragOver(e, file.id)}
        onDragLeave={handleDragLeave}
        onMouseEnter={(e) => handleMouseEnter(e, file)}
        onMouseLeave={() => setTooltip(null)}
      >
          <div className="truncate flex-1 mr-2 text-gray-300 flex items-center">
              <span className="mr-2 text-xs opacity-70 w-4 inline-block text-center">
                  {file.type === 'IMAGE' ? '📷' : file.type === 'JSON_DATA' ? '{}' : file.type === 'JSON_SCHEMA' ? 'S' : '📄'}
              </span>
              {editingId === file.id ? (
                  <input 
                      type="text" 
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => saveEditing(file.id)}
                      onKeyDown={(e) => e.key === 'Enter' && saveEditing(file.id)}
                      autoFocus
                      className="bg-black/50 text-white px-1 rounded w-full border border-lavender-500 outline-none"
                      onClick={(e) => e.stopPropagation()}
                  />
              ) : (
                  <span>{formatFileName(file.name)}</span>
              )}
          </div>
          <div className="flex gap-1 items-center">
             {editingId !== file.id && (
                  <button 
                    onClick={(e) => startEditing(e, file)}
                    className="text-gray-600 hover:text-lavender-400 opacity-0 group-hover:opacity-100 hover:opacity-100 px-1"
                    title="Rename File"
                  >
                      ✎
                  </button>
             )}
              <button 
                onClick={(e) => { e.stopPropagation(); onSaveFile(file); }}
                className="text-gray-500 hover:text-lavender-400 px-1"
                title="Save/Download"
              >
                  💾
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); onDeleteFile(file.id); }}
                className="text-gray-500 hover:text-red-400 px-1 opacity-0 group-hover:opacity-100 hover:opacity-100"
                title="Delete"
              >
                  ✕
              </button>
          </div>
      </div>
  );

  // Group files by Schema
  const schemaGroups = schemas.map(schema => {
      const groupFiles = files.filter(f => f.schemaId === schema.id);
      return { schema, files: groupFiles };
  });

  const unassignedFiles = files.filter(f => !f.schemaId);

  return (
    <div className="w-[20vw] bg-dark-surface border-r border-lavender-800/30 flex flex-col h-full">
        <div className="p-3 bg-lavender-950/30 border-b border-lavender-800/50 flex flex-col gap-2">
            <div className="font-bold text-lavender-200 text-sm">EXPLORER</div>
            <label className="flex items-center gap-2 text-xs text-lavender-300 cursor-pointer select-none">
                <input 
                    type="checkbox" 
                    checked={overwriteMode} 
                    onChange={(e) => setOverwriteMode(e.target.checked)}
                    className="rounded border-lavender-500 bg-black/50 focus:ring-0 text-lavender-600 w-3 h-3" 
                />
                Overwrite Existing Data
            </label>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-4">
            {/* Schema Groups */}
            {schemaGroups.map(({ schema, files: groupFiles }) => (
                <div 
                    key={schema.id}
                    onDrop={(e) => handleGroupDrop(e, schema.id)}
                    onDragOver={(e) => handleDragOver(e, schema.id)}
                    onDragLeave={handleDragLeave}
                    className={`border rounded bg-black/10 transition-colors ${dragOverId === schema.id ? 'border-lavender-400 bg-lavender-900/20' : 'border-lavender-900/30'}`}
                >
                    <div 
                        className="p-2 flex items-center gap-2 cursor-pointer hover:bg-white/5"
                        onClick={() => toggleGroup(schema.id)}
                    >
                        <span className="text-xs text-lavender-400">{collapsedGroups.has(schema.id) ? '▶' : '▼'}</span>
                        <span className="font-semibold text-xs text-lavender-300 uppercase truncate" title={schema.name}>{formatFileName(schema.name)}</span>
                        <span className="text-xs text-gray-600 ml-auto">{groupFiles.length}</span>
                    </div>
                    {!collapsedGroups.has(schema.id) && (
                        <div className="pl-2 pb-2 space-y-1">
                            {groupFiles.map(f => (
                                <div key={f.id} className="group">
                                    {renderFileItem(f)}
                                </div>
                            ))}
                            {groupFiles.length === 0 && <div className="text-xs text-gray-600 italic px-2">Drag files here</div>}
                        </div>
                    )}
                </div>
            ))}

            {/* Unassigned */}
            <div 
                className={`mt-4 rounded p-1 transition-colors ${dragOverId === 'unassigned' ? 'bg-lavender-900/20' : ''}`}
                onDrop={(e) => handleGroupDrop(e, undefined)}
                onDragOver={(e) => handleDragOver(e, 'unassigned')}
                onDragLeave={handleDragLeave}
            >
                <div className="px-2 py-1 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Unassigned</div>
                <div className="space-y-1">
                    {unassignedFiles.map(f => (
                         <div key={f.id} className="group">
                            {renderFileItem(f)}
                        </div>
                    ))}
                    {unassignedFiles.length === 0 && <div className="text-xs text-gray-600 italic px-2">No files</div>}
                </div>
            </div>
        </div>
    </div>
  );
};

export default FileSidebar;