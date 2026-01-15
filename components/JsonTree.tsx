import React, { useState, useEffect, useRef } from 'react';
import { TreeNode } from '../utils/schema.utils';

interface JsonTreeProps {
  node: TreeNode;
  onUpdate?: (path: string[], value: any) => void;
  onAdd?: (path: string[], schema: any) => void; // Used for "missing" nodes or "Insert" key
  onDelete?: (path: string[]) => void;
  onRenameKey?: (path: string[], newKey: string) => void;
  onGenerate?: (path: string[]) => void; // For specific missing nodes
  onComplete?: (path: string[]) => void; // For completing existing nodes or filling missing children
  onAddMore?: (path: string[]) => void; // For adding more items to arrays
  onAutoMap?: (path: string[]) => void; // For auto-mapping unknown properties
  onSelect?: (path: string[]) => void; // Notification when a node is selected/clicked
  path?: string[];
  isRoot?: boolean;
  isUnassigned?: boolean; // True if file is NOT linked to a schema
  highlightedPaths?: Set<string>; // Paths that should be marked with a red dot or expanded
  focusedPath?: string | null; // Exact path string to scroll to and focus
}

const JsonTree: React.FC<JsonTreeProps> = ({ 
    node, onUpdate, onAdd, onDelete, onRenameKey, onGenerate, onComplete, onAddMore, onAutoMap, onSelect,
    path = [], isRoot = true, isUnassigned = false, highlightedPaths, focusedPath
}) => {
  // Only expand the root node by default (level 0).
  const [expanded, setExpanded] = useState(path.length < 1);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  
  // Key Renaming State
  const [isRenaming, setIsRenaming] = useState(false);
  const [editKey, setEditKey] = useState('');
  
  const cancelSaveRef = useRef(false);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  
  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);

  const isObject = node.type === 'object';
  const isArray = node.type === 'array';
  const hasChildren = node.children && node.children.length > 0;
  const isRootNode = path.length === 0;
  
  const currentPathString = path.join('.');
  const isHighlighted = highlightedPaths?.has(currentPathString);
  const isFocused = focusedPath === currentPathString;

  // Scroll into view if focused
  useEffect(() => {
      if (isFocused && rowRef.current) {
          rowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
  }, [isFocused]);

  // Effect to handle auto-expansion if this node or its children are highlighted/focused
  useEffect(() => {
      if (!highlightedPaths && !focusedPath) return;
      
      let shouldExpand = false;
      
      // Check highlightedPaths
      if (highlightedPaths) {
          if (isHighlighted && hasChildren) {
              shouldExpand = true;
          } else {
              for (const hp of highlightedPaths) {
                  if (hp.startsWith(currentPathString + '.') || hp === currentPathString) {
                      shouldExpand = true;
                      break;
                  }
              }
          }
      }

      // Check focusedPath (expand parents)
      if (focusedPath) {
          if (focusedPath.startsWith(currentPathString + '.')) {
              shouldExpand = true;
          }
      }

      if (shouldExpand) {
          setExpanded(true);
      }
  }, [highlightedPaths, currentPathString, hasChildren, isHighlighted, focusedPath]);

  // Focus input/select when editing starts
  useEffect(() => {
      if (isEditing) {
          if (inputRef.current) inputRef.current.focus();
          if (selectRef.current) selectRef.current.focus();
      }
  }, [isEditing]);

  // Focus key input when renaming starts
  useEffect(() => {
      if (isRenaming) {
          if (keyInputRef.current) keyInputRef.current.focus();
      }
  }, [isRenaming]);

  const handleToggle = (e?: React.MouseEvent) => {
      e?.stopPropagation();
      setExpanded(!expanded);
  };

  const handleRowClick = (e: React.MouseEvent) => {
      // Prevent editing triggering if we just want to select
      if (!isEditing && !isRenaming) {
          // Notify parent about selection
          if (onSelect) onSelect(path);
          (e.currentTarget as HTMLElement).focus();
      }
  };

  const startEdit = () => {
      if (node.isMissing || isObject || isArray) return;
      if (onUpdate) {
        cancelSaveRef.current = false;
        setIsEditing(true);
        setEditValue(String(node.value));
      }
  };

  const saveEdit = (valOverride?: any) => {
      if (!onUpdate || cancelSaveRef.current) return;
      
      const valToSave = valOverride !== undefined ? valOverride : editValue;
      const trimmed = String(valToSave).trim();
      
      // If enum, we probably allow empty string if it's in the enum, otherwise basic validation
      if (trimmed === '' && !node.schema?.enum) {
          if (onDelete) onDelete(path);
      } else {
          let finalVal: any = valToSave;
          // Attempt to cast based on schema type or node type
          const type = node.schema?.type || node.type;
          
          if (type === 'number' || type === 'integer') {
             const num = Number(valToSave);
             if (!isNaN(num)) finalVal = num;
          }
          else if (type === 'boolean') {
             finalVal = (String(valToSave).toLowerCase() === 'true');
          }
          
          onUpdate(path, finalVal);
      }
      setIsEditing(false);
  };

  const startRename = () => {
      setIsRenaming(true);
      setEditKey(node.key);
  };

  const saveRename = () => {
      if (editKey && editKey !== node.key && onRenameKey) {
          onRenameKey(path, editKey);
      }
      setIsRenaming(false);
  };

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
      setEditValue(e.target.value);
      saveEdit(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
      if (isEditing) {
          if (e.key === 'Enter') {
              e.stopPropagation();
              saveEdit();
          }
          if (e.key === 'Escape') {
              e.stopPropagation();
              cancelSaveRef.current = true;
              setIsEditing(false);
          }
          return;
      }

      if (isRenaming) {
          if (e.key === 'Enter') {
              e.stopPropagation();
              saveRename();
          }
          if (e.key === 'Escape') {
              e.stopPropagation();
              setIsRenaming(false);
          }
          return;
      }

      const row = e.currentTarget as HTMLElement;

      switch(e.key) {
          case 'Enter': 
          case ' ':
              e.preventDefault();
              e.stopPropagation();
              if (onSelect) onSelect(path);
              if (hasChildren) handleToggle();
              else startEdit();
              break;
          case 'ArrowDown': {
              e.preventDefault();
              const allRows = Array.from(document.querySelectorAll('.json-tree-row'));
              const idx = allRows.indexOf(row);
              if (idx !== -1 && idx < allRows.length - 1) {
                  const next = allRows[idx + 1] as HTMLElement;
                  next.focus();
                  next.click(); // Trigger select
              }
              break;
          }
          case 'ArrowUp': {
              e.preventDefault();
              const allRows = Array.from(document.querySelectorAll('.json-tree-row'));
              const idx = allRows.indexOf(row);
              if (idx > 0) {
                  const prev = allRows[idx - 1] as HTMLElement;
                  prev.focus();
                  prev.click(); // Trigger select
              }
              break;
          }
          case 'ArrowRight':
              if (hasChildren && !expanded) {
                  e.preventDefault();
                  setExpanded(true);
              }
              break;
          case 'ArrowLeft':
              if (hasChildren && expanded) {
                  e.preventDefault();
                  setExpanded(false);
              }
              break;
          case 'Insert':
              e.preventDefault();
              e.stopPropagation();
              if ((isArray || isObject) && isUnassigned && onAdd) {
                 onAdd(path, null);
              }
              break;
          case 'Delete':
              e.preventDefault();
              e.stopPropagation();
              if (!isRootNode && onDelete) {
                  onDelete(path);
              }
              break;
          default:
              if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
                  startEdit();
              }
              break;
      }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({ x: e.clientX, y: e.clientY });
  };

  const closeMenu = () => setContextMenu(null);

  const displayValue = () => {
    if (node.isMissing) {
        // Red if required, Blue if optional
        const colorClass = node.isRequired ? 'text-red-500' : 'text-blue-400';
        return (
            <span 
                className={`${colorClass} italic cursor-pointer hover:underline`}
                onClick={(e) => { e.stopPropagation(); if (onAdd) onAdd(path, node.schema); }}
                onContextMenu={handleContextMenu}
            >
                &lt;Missing{node.isRequired ? '*' : ''}&gt;
            </span>
        );
    }

    if (isEditing) {
        // Render dropdown if enum is present
        if (node.schema?.enum) {
            return (
                 <select
                    ref={selectRef}
                    value={editValue}
                    onChange={handleSelectChange}
                    onBlur={() => { if (!cancelSaveRef.current) setIsEditing(false); }}
                    onKeyDown={handleKeyDown}
                    className="bg-dark-surface text-white border border-lavender-500 rounded px-1 py-0 text-sm h-6 outline-none min-w-[50px] cursor-pointer"
                    onClick={e => e.stopPropagation()}
                 >
                    {node.schema.enum.map((opt: any) => (
                        <option key={opt} value={opt}>{opt}</option>
                    ))}
                 </select>
            );
        }

        return (
            <input 
                ref={inputRef}
                value={editValue} 
                onChange={e => setEditValue(e.target.value)}
                onBlur={() => saveEdit()}
                onKeyDown={handleKeyDown}
                className="bg-black text-white border border-lavender-500 rounded px-1 py-0 text-sm h-6 outline-none min-w-[50px]"
                onClick={e => e.stopPropagation()}
            />
        );
    }

    if (isObject) return <span className="text-gray-500">{'{...}'}</span>;
    if (isArray) return <span className="text-gray-500">{'[...]'}</span>;
    
    let valDisplay;
    let colorClass = "text-gray-400";
    if (node.type === 'string') { valDisplay = `"${node.value}"`; colorClass = "text-green-300"; }
    else if (node.type === 'number') { valDisplay = node.value; colorClass = "text-orange-300"; }
    else if (node.type === 'boolean') { valDisplay = node.value ? 'true' : 'false'; colorClass = "text-blue-300"; }
    else { valDisplay = "null"; }

    return (
        <span 
            className={`${colorClass} cursor-text hover:bg-lavender-900/50 px-1 rounded border border-transparent hover:border-lavender-700/50 transition-colors`}
            onClick={(e) => { e.stopPropagation(); startEdit(); }}
            title="Click to edit"
        >
            {valDisplay}
        </span>
    );
  };

  // Determine key color
  let keyColorClass = "text-lavender-300";
  if (node.isMissing) {
      keyColorClass = node.isRequired ? 'text-red-500' : 'text-blue-400';
  } else if (node.isUnknown) {
      keyColorClass = 'text-amber-400'; // Special color for unknown properties
  }

  return (
    <>
        <div 
            ref={rowRef}
            className={`
                json-tree-row outline-none
                pl-4 ${!isRoot ? 'border-l border-lavender-900/30' : ''} 
                text-sm font-mono my-0.5 rounded
                focus:bg-lavender-900/50 focus:ring-1 focus:ring-lavender-500/50
                hover:bg-white/5 relative cursor-pointer
                ${isFocused ? 'bg-lavender-800/40 ring-1 ring-lavender-400' : ''}
            `}
            tabIndex={0}
            onClick={handleRowClick}
            onKeyDown={handleKeyDown}
            onContextMenu={handleContextMenu}
        >
          <div className="flex items-center">
            
            {/* Expander */}
            {hasChildren && (
              <button 
                onClick={handleToggle}
                tabIndex={-1}
                className="w-4 h-4 mr-1 flex items-center justify-center text-lavender-400 hover:text-white"
              >
                {expanded ? '▼' : '▶'}
              </button>
            )}
            {!hasChildren && <span className="w-4 h-4 mr-1"></span>}
            
            {/* Key */}
            {path.length > 0 && (
                <span className={`mr-2 font-semibold ${keyColorClass}`}>
                    {isRenaming ? (
                         <input 
                            ref={keyInputRef}
                            value={editKey} 
                            onChange={e => setEditKey(e.target.value)}
                            onBlur={() => saveRename()}
                            onKeyDown={handleKeyDown}
                            className="bg-black text-lavender-300 border border-lavender-500 rounded px-1 py-0 text-sm h-6 outline-none min-w-[50px] mr-1"
                            onClick={e => e.stopPropagation()}
                        />
                    ) : (
                        <span>{node.key}:</span>
                    )}
                </span>
            )}
            
            {/* Red Dot for New Elements */}
            {isHighlighted && (
                <span className="w-2 h-2 bg-red-500 rounded-full inline-block mr-2 animate-pulse" title="New Element"></span>
            )}

            {/* Value */}
            <div className="flex-1 text-ellipsis overflow-hidden flex items-center gap-4">
                {displayValue()}
                {node.schemaDescription && (
                    <span className="text-gray-500 text-xs italic select-none">
                        // {node.schemaDescription}
                    </span>
                )}
                {node.isUnknown && (
                    <span className="text-amber-600 text-xs italic select-none font-bold">
                        (Unknown Property)
                    </span>
                )}
            </div>
          </div>
        </div>
      
      {/* Recursion */}
      {expanded && hasChildren && (
        <div className="ml-2">
          {node.children!.map((child) => (
            <JsonTree 
                key={child.key} 
                node={child} 
                path={[...path, child.key]}
                onUpdate={onUpdate}
                onAdd={onAdd}
                onDelete={onDelete}
                onRenameKey={onRenameKey}
                onGenerate={onGenerate}
                onComplete={onComplete}
                onAddMore={onAddMore}
                onAutoMap={onAutoMap}
                onSelect={onSelect}
                isRoot={false}
                isUnassigned={isUnassigned}
                highlightedPaths={highlightedPaths}
                focusedPath={focusedPath}
            />
          ))}
        </div>
      )}

      {/* Custom Context Menu */}
      {contextMenu && (
          <>
            <div className="fixed inset-0 z-50" onClick={closeMenu} onContextMenu={(e) => { e.preventDefault(); closeMenu(); }}></div>
            <div 
                className="fixed z-50 bg-dark-surface border border-lavender-500 rounded shadow-xl py-1 w-64 text-sm max-h-[80vh] overflow-y-auto"
                style={{ top: contextMenu.y, left: contextMenu.x }}
            >
                {node.isMissing && (
                    <>
                    <button
                        onClick={() => {
                            if (onGenerate) onGenerate(path);
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-lavender-700 text-white font-bold"
                    >
                        Generate Node Value (AI)
                    </button>
                    {onComplete && (
                        <button
                            onClick={() => {
                                if (onComplete) onComplete(path);
                                closeMenu();
                            }}
                            className="block w-full text-left px-4 py-2 hover:bg-lavender-700 text-white font-bold"
                        >
                            Complete Full Node (AI)
                        </button>
                    )}
                    </>
                )}
                
                {node.isUnknown && onAutoMap && (
                    <button
                        onClick={() => {
                            onAutoMap(path);
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-amber-900/50 text-amber-300 font-bold"
                    >
                        Auto-map & Merge (AI)
                    </button>
                )}
                
                {!node.isMissing && !node.isUnknown && onComplete && (
                    <button
                        onClick={() => {
                            if (onComplete) onComplete(path);
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-lavender-700 text-white font-bold"
                    >
                        Complete / Update Node (AI)
                    </button>
                )}

                 {isArray && !node.isMissing && onAddMore && (
                    <button
                        onClick={() => {
                            if (onAddMore) onAddMore(path);
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-lavender-700 text-white font-bold"
                    >
                        Add more elements (AI)
                    </button>
                )}

                <div className="border-t border-gray-600 my-1"></div>
                
                {!isRootNode && isUnassigned && (
                     <button 
                        onClick={() => { 
                            startRename();
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-lavender-700 text-white"
                     >
                         Rename Key
                     </button>
                )}
                {(isObject || isArray) && isUnassigned && (
                     <button 
                        onClick={() => { 
                            if (onAdd) onAdd(path, null);
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-lavender-700 text-white"
                     >
                         Add Child
                     </button>
                )}
                
                {!isRootNode && !node.isMissing && onDelete && (
                    <button 
                        onClick={() => { 
                            if (onDelete) onDelete(path);
                            closeMenu();
                        }}
                        className="block w-full text-left px-4 py-2 hover:bg-red-900/50 text-red-300"
                    >
                        Delete
                    </button>
                )}
            </div>
          </>
      )}
    </>
  );
};

export default JsonTree;