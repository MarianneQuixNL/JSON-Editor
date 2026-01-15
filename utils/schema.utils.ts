/**
 * Utility functions for JSON Schema analysis and tree generation.
 */

export interface TreeNode {
  key: string;
  value: any;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null' | 'missing';
  children?: TreeNode[];
  isMissing?: boolean;
  isRequired?: boolean; // New flag to distinguish red (required) vs blue (optional)
  isUnknown?: boolean; // New flag for properties not in schema
  schema?: any; // The schema definition for this node
  schemaDescription?: string;
}

export function getCleanKey(key: string | number): string | number {
    if (typeof key === 'string' && key.startsWith('[') && key.endsWith(']')) {
        const idx = parseInt(key.slice(1, -1), 10);
        return isNaN(idx) ? key : idx;
    }
    return key;
}

/**
 * Maps a path in the data object to the corresponding path in the JSON Schema definition.
 * e.g., data['users'][0]['name'] -> schema['properties']['users']['items']['properties']['name']
 */
export function mapDataPathToSchemaPath(dataPath: string[], schema: any): string[] {
    if (!schema || dataPath.length === 0) return [];
    
    const schemaPath: string[] = [];
    let currentSchema = schema;

    for (const part of dataPath) {
        const key = getCleanKey(part);

        if (currentSchema.properties && typeof key === 'string' && currentSchema.properties[key]) {
            schemaPath.push('properties', key);
            currentSchema = currentSchema.properties[key];
        } else if ((currentSchema.type === 'array' || currentSchema.items) && typeof key === 'number') {
            schemaPath.push('items');
            currentSchema = currentSchema.items;
        } else {
            // Path diverged from schema or unknown property
            return schemaPath;
        }
    }
    
    return schemaPath;
}

/**
 * Extracts a pruned version of the data containing only the lineage specified by the path.
 * - Ancestors: Only the specific branch leading to the target is preserved.
 * - Immediate Parent (Object): All properties (siblings) are preserved to provide context.
 * - Immediate Parent (Array): Only the specific item at the index is preserved (sparse array) to avoid bloating tokens.
 */
export function extractLineage(data: any, path: string[]): any {
    if (!data) return data;
    
    const build = (curr: any, level: number): any => {
        // If we reached the target node (level matches path length), return it fully.
        if (level === path.length) {
            return curr;
        }

        const rawKey = path[level];
        const key = getCleanKey(rawKey);

        if (Array.isArray(curr)) {
            const idx = typeof key === 'number' ? key : parseInt(String(key));
            if (isNaN(idx) || idx < 0 || idx >= curr.length) return undefined;
            
            // For arrays, we strictly prune siblings even at the parent level to prevent huge token usage.
            // We return a sparse array where only the index on the path is populated.
            const newArr = [];
            newArr[idx] = build(curr[idx], level + 1);
            return newArr;
        }

        if (typeof curr === 'object' && curr !== null) {
            // Immediate Parent Object: Return full content (shallow copy of this level)
            // We assume siblings in an object provide valuable local context (e.g., 'street' helps 'zip').
            if (level === path.length - 1) {
                return { ...curr };
            }
            
            // Ancestor Object: Prune everything except the path down
            if (key in curr) {
                return { [key]: build(curr[key], level + 1) };
            }
        }
        
        return undefined;
    }
    
    return build(data, 0);
}

/**
 * Merges a data object with a schema to produce a tree structure that highlights missing nodes.
 * @param data The actual JSON data.
 * @param schema The JSON schema object.
 * @param key The current key (for recursion).
 * @param isParentRequired explicitly pass requirement status from parent context
 */
export function buildSchemaTree(data: any, schema: any, key: string = 'root', isParentRequired: boolean = false): TreeNode {
  const isMissing = data === undefined;
  
  // Determine type based on data or schema if data is missing
  let type: TreeNode['type'] = 'null';
  if (!isMissing) {
    if (Array.isArray(data)) type = 'array';
    else if (data === null) type = 'null';
    else if (typeof data === 'object') type = 'object';
    else type = typeof data as any;
  } else if (schema) {
    type = schema.type || 'object'; // Default to object if unknown
  } else {
    type = 'missing';
  }

  const node: TreeNode = {
    key,
    value: data,
    type,
    isMissing,
    isRequired: isParentRequired, // Use the passed requirement check
    schema: schema,
    schemaDescription: schema?.description,
    children: []
  };

  // Handle Object Properties
  // We descend if schema thinks it is an object, even if data is null or missing, to reveal missing children
  if (schema?.type === 'object' || (type === 'object' && !schema)) {
    const dataKeys = !isMissing && data && typeof data === 'object' ? Object.keys(data) : [];
    const schemaProps = schema?.properties || {};
    const requiredKeys = Array.isArray(schema?.required) ? schema.required : [];
    
    // 1. Identify Schema Keys (Preserve Schema Order)
    const schemaKeyList = Object.keys(schemaProps);
    
    // 2. Identify Unknown Keys (Data keys NOT in Schema)
    const unknownKeys = dataKeys.filter(k => !schemaKeyList.includes(k));
    
    // 3. Construct Order: Unknowns first, then Schema keys
    const orderedKeys = [...unknownKeys, ...schemaKeyList];
    
    node.children = orderedKeys.map(childKey => {
      const childData = (!isMissing && data && typeof data === 'object') ? data[childKey] : undefined;
      const childSchema = schemaProps[childKey];
      const isChildRequired = requiredKeys.includes(childKey);
      
      // Determine if this property is unknown (exists in data but not in schema)
      // Only applicable if we actually have a schema for this object
      const isUnknown = (!isMissing && schema && !childSchema);

      const childNode = buildSchemaTree(childData, childSchema, childKey, isChildRequired);
      if (isUnknown) childNode.isUnknown = true;
      
      return childNode;
    });
  } 
  // Handle Arrays
  else if (schema?.type === 'array' || type === 'array') {
     if (!isMissing && Array.isArray(data)) {
         node.children = data.map((item, index) => 
            buildSchemaTree(item, schema?.items, `[${index}]`, false)
         );
     }
  }

  return node;
}

export function isValidSchema(json: any): boolean {
    if (!json || typeof json !== 'object') return false;
    const keywords = [
        '$schema', '$id', 'type', 'properties', 'items', 
        'definitions', '$defs', 'title', 'description', 
        'oneOf', 'anyOf', 'allOf', 'enum', '$ref'
    ];
    return keywords.some(k => k in json);
}

export function getDefaultValueForType(schema: any): any {
    if (!schema) return null;
    switch (schema.type) {
        case 'string': return "";
        case 'number': 
        case 'integer': return 0;
        case 'boolean': return false;
        case 'array': return [];
        case 'object': return {};
        case 'null': return null;
        default: return ""; // Fallback
    }
}