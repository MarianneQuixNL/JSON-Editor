/**
 * Extracts a JSON string from a text that might contain Markdown code blocks or conversational text.
 */
export function extractJsonFromText(text: string): string {
    if (!text) return "{}";

    // 1. Try to find markdown JSON block
    const markdownMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
    if (markdownMatch) return markdownMatch[1];
    
    // 2. Try generic code block
    const markdownMatchGeneric = text.match(/```\s*([\s\S]*?)\s*```/);
    if (markdownMatchGeneric) return markdownMatchGeneric[1];

    // 3. Try to find the first '{' or '[' and match to the last '}' or ']'
    const firstOpenBrace = text.indexOf('{');
    const firstOpenBracket = text.indexOf('[');
    
    let startIdx = -1;
    let endIdx = -1;

    // Determine if Object or Array starts first
    if (firstOpenBrace !== -1 && (firstOpenBracket === -1 || firstOpenBrace < firstOpenBracket)) {
        startIdx = firstOpenBrace;
        endIdx = text.lastIndexOf('}');
    } else if (firstOpenBracket !== -1) {
        startIdx = firstOpenBracket;
        endIdx = text.lastIndexOf(']');
    }

    if (startIdx !== -1 && endIdx !== -1) {
        return text.substring(startIdx, endIdx + 1);
    }

    // 4. Return original if no structure found (fallback)
    return text;
}

/**
 * Finds the approximate character offset of a key/index in a JSON string.
 * This is a basic heuristic for navigation, not a full parser.
 */
export function findJsonPathOffset(jsonString: string, path: string[]): number {
    if (!jsonString || path.length === 0) return 0;

    let currentIndex = 0;
    
    for (const part of path) {
        const remaining = jsonString.substring(currentIndex);
        
        if (typeof part === 'string' && isNaN(parseInt(part))) {
            // Find key in quotes
            const keyRegex = new RegExp(`"${part}"\\s*:`);
            const match = remaining.match(keyRegex);
            if (match && match.index !== undefined) {
                currentIndex += match.index;
            } else {
                break; // Not found
            }
        } else {
            // Arrays are hard to search by index without parsing, 
            // but we can try to find the start of the array and approximate.
            // For now, if we hit an array index, we just stop at the array start.
            // Future improvement: Count brackets/commas.
            // Just move a bit forward to avoid finding the same parent key again
            currentIndex += 1; 
        }
    }

    return currentIndex;
}