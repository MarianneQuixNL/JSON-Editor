import React, { useState, useMemo } from 'react';
import { SchemaAsset } from '../types';
import JsonTree from './JsonTree';
import { buildSchemaTree, TreeNode } from '../utils/schema.utils';

interface SchemaSidebarProps {
  schemas: SchemaAsset[];
  activeSchemaId?: string;
  onSelectSchema: (id: string) => void;
  onCreateFile?: (schemaId: string) => void;
  onDeleteSchema: (id: string) => void;
  onDropOnSchema: (schemaId: string, files: FileList | string) => void;
  focusedSchemaPath?: string[]; // Path to highlight in the schema tree
}

const SchemaSidebar: React.FC<SchemaSidebarProps> = ({ 
    schemas, activeSchemaId, onSelectSchema, onCreateFile, onDeleteSchema, onDropOnSchema, focusedSchemaPath 
}) => {
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const activeSchema = schemas.find(s => s.id === activeSchemaId);

  // Memoize schema tree generation
  const schemaTree = useMemo<TreeNode | null>(() => {
      if (!activeSchema) return null;
      try {
          // Schema itself is a JSON object, so we visualize it using buildSchemaTree against itself (metaschema technically, but null schema works for pure visualization)
          // We pass null as schema because we are visualizing the schema AS data.
          return buildSchemaTree(activeSchema.content, null);
      } catch (e) {
          return null;
      }
  }, [activeSchema]);

  const handleDragOver = (e: React.DragEvent, id: string) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverId(id);
  };

  const handleDragLeave = (e: React.DragEvent) => {
      e.preventDefault();
      setDragOverId(null);
  };

  const handleDrop = (e: React.DragEvent, schemaId: string) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOverId(null);

      const internalId = e.dataTransfer.getData('text/file-id');
      if (internalId) {
          onDropOnSchema(schemaId, internalId);
      } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropOnSchema(schemaId, e.dataTransfer.files);
      }
  };

  return (
    <div className="w-[20vw] bg-dark-surface border-l border-lavender-800/30 flex flex-col h-full">
        {/* Header */}
        <div className="p-3 bg-lavender-950/30 border-b border-lavender-800/50 font-bold text-lavender-200 text-sm">
            SCHEMAS
        </div>

        {/* List of Schemas (Top Half) */}
        <div className="h-1/3 overflow-y-auto p-2 border-b border-lavender-800/30">
            {schemas.map(schema => (
                <div 
                    key={schema.id}
                    onClick={() => onSelectSchema(schema.id)}
                    onDragOver={(e) => handleDragOver(e, schema.id)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, schema.id)}
                    className={`group relative p-2 mb-2 rounded cursor-pointer border transition-colors
                        ${activeSchemaId === schema.id ? 'bg-lavender-900/40 border-lavender-500' : 'bg-black/20 border-transparent hover:border-lavender-800'}
                        ${dragOverId === schema.id ? 'ring-2 ring-lavender-400 bg-lavender-800/50' : ''}
                    `}
                >
                    <div className="text-sm font-semibold text-lavender-200 pr-12 truncate" title={schema.name}>{schema.name}</div>
                    
                    <div className="absolute right-2 top-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {onCreateFile && (
                            <button
                                onClick={(e) => { e.stopPropagation(); onCreateFile(schema.id); }}
                                className="text-lavender-400 hover:text-white hover:bg-lavender-600 rounded-full w-5 h-5 flex items-center justify-center text-xs"
                                title="Create JSON file from Schema"
                            >
                                +
                            </button>
                        )}
                        <button
                            onClick={(e) => { e.stopPropagation(); onDeleteSchema(schema.id); }}
                            className="text-gray-500 hover:text-red-400 hover:bg-red-900/50 rounded-full w-5 h-5 flex items-center justify-center text-xs"
                            title="Delete Schema"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            ))}
            {schemas.length === 0 && (
                <div className="text-center text-gray-500 text-sm mt-4">
                    Drop a JSON Schema file to add.
                </div>
            )}
        </div>

        {/* Active Schema Viewer (Bottom Half) */}
        <div className="flex-1 flex flex-col overflow-hidden bg-black/10">
            <div className="p-2 bg-lavender-900/10 text-xs font-bold text-gray-400 border-b border-lavender-900/30">
                ACTIVE SCHEMA STRUCTURE
            </div>
            <div className="flex-1 overflow-auto p-2">
                {schemaTree ? (
                    <JsonTree 
                        node={schemaTree} 
                        isUnassigned={true} // Schema viewing is read-only usually, or treated as plain JSON
                        focusedPath={focusedSchemaPath ? focusedSchemaPath.join('.') : undefined}
                    />
                ) : (
                    <div className="text-center text-gray-500 text-xs mt-10">
                        {activeSchemaId ? "Select a schema to view structure." : "No schema selected."}
                    </div>
                )}
            </div>
        </div>
    </div>
  );
};

export default SchemaSidebar;