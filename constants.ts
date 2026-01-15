import { TreeItem } from './types';

export const APP_NAME = "Katje JSON Editor";

export const DEFAULT_SYSTEM_INSTRUCTION = `You are an AI assistant integrated into the Katje JSON Editor.
Your goal is to provide helpful, accurate, and professional assistance.
The user interface is a professional dark-themed environment.
Always prioritize clarity and correctness.
The app now supports JSON Schema validation and file analysis.
When analyzing files, determine if they are JSON Data, JSON Schemas, Markdown, Text, or Images.`;

export const TREE_DATA_MOCK: TreeItem[] = []; // Removed old mock, unused now

// Document Templates
export const DOC_SYSTEM_INSTRUCTIONS = `# System Instructions

## Overview
This document defines the operational parameters of the Katje JSON Editor. It acts as the ground truth for the AI's understanding of the application context.

## Core Rules
1. **Interface Compliance**: The AI must respect the dark-themed, professional UI.
2. **Data Integrity**: Never truncate data in log views unless base64 encoded.
3. **Safety**: Adhere to safety settings; strictly avoid prohibited content (NSFW).

## Layout Definitions
- **Header**: Fixed top, lavender-accented.
- **Left Sidebar**: File Explorer (Grouped by Schema).
- **Right Sidebar**: Schema List.
- **Main Area**: JSON Editor & Drop Zone.
- **Status Bar**: Fixed bottom, job monitoring.

## File Handling
Dropped files are analyzed by AI. 
- JSON Schemas go to the right.
- Other files go to the left.
- JSON content is validated against selected schemas.
`;

export const DOC_USER_MANUAL = `# User Manual

## Introduction
Welcome to the Katje JSON Editor. This tool allows for advanced interaction with Google's suite of AI tools and robust JSON management.

## File Management
Drag and drop files into the center area to import them. The AI will analyze the file type.
- **JSON Schemas**: Automatically detected and listed on the right.
- **Data Files**: Listed on the left.
- **Grouping**: JSON data files are grouped if they match an active schema.

## Editor
The center panel is a JSON Tree Editor. 
- **Red Text**: Indicates a node required by the linked schema is missing in the data.
- **Edit**: Click values to edit (future feature).
- **Command Center**: Use natural language to modify the file.
- **Web Search**: Toggle "Web Search / Grounding" to let the AI use Google Search to find real-world data when generating or modifying content.

## Jobs
Jobs are tracked in the status bar.
- **Pending**: Yellow
- **Running**: Blue
- **Finished**: Green
- **Failed**: Red
`;

export const DOC_CODE_OVERVIEW = `# Code Overview

## Structure
The codebase follows a strict separation of concerns:
- \`/components\`: UI elements.
- \`/services\`: Business logic and API calls.
- \`/hooks\`: State management.

## Prompts
### Default System Prompt
\`\`\`text
${DEFAULT_SYSTEM_INSTRUCTION}
\`\`\`
`;

export const DOC_CHANGES = `# Change Log

## [Current Timestamp]
**Request**: Update application title.
**Changes**:
1. Renamed application to **Katje JSON Editor** in \`index.html\` and \`constants.ts\`.
2. Updated documentation strings to reflect the new name.
`;