import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { logger } from './logger.service';

export interface GeminiResponse {
    text: string;
    groundingMetadata?: any;
}

export class GeminiService {
  private ai: GoogleGenAI | null = null;

  constructor() {
    // API Key is injected via environment or runtime config
    const key = process.env.API_KEY || (window as any).API_KEY; 
    if (key) {
      this.ai = new GoogleGenAI({ apiKey: key });
    }
  }

  private ensureInit() {
      if (!this.ai) {
         const key = process.env.API_KEY || (window as any).API_KEY; 
         if (key) this.ai = new GoogleGenAI({ apiKey: key });
         else throw new Error("API Key not found");
      }
  }

  private getSystemContext(): string {
      return `Current System Time: ${new Date().toLocaleString()}\n`;
  }

  async generateContent(
      prompt: string, 
      model: string = 'gemini-3-flash-preview', 
      systemInstruction?: string,
      enableSearch: boolean = false
  ): Promise<GeminiResponse> {
    this.ensureInit();

    const config: any = {};
    const timeAwareSystemInstruction = this.getSystemContext() + (systemInstruction || "");
    
    if (timeAwareSystemInstruction) {
      config.systemInstruction = timeAwareSystemInstruction;
    }

    if (enableSearch) {
        config.tools = [{ googleSearch: {} }];
    }

    logger.log('Gemini', 'REQUEST', { model, prompt, config });

    try {
      const response: GenerateContentResponse = await this.ai!.models.generateContent({
        model: model,
        contents: prompt,
        config: config
      });

      logger.log('Gemini', 'RESPONSE', response);
      
      const text = response.text || "No text returned";
      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;

      return { text, groundingMetadata };

    } catch (error: any) {
      logger.log('Gemini', 'ERROR', error);
      throw error;
    }
  }

  /**
   * Analyzes new content (text/image) against a schema and merges it into existing data.
   */
  async enrichJsonData(
      schema: any, 
      currentData: any, 
      newContent: string, 
      mimeType: string,
      overwrite: boolean = false
    ): Promise<string> {
      this.ensureInit();
      
      const isImage = mimeType.startsWith('image/');
      const model = isImage ? 'gemini-2.5-flash-image' : 'gemini-3-flash-preview';

      const systemPrompt = `${this.getSystemContext()}
      You are an expert Data Integration AI.
      Your goal is to populate a JSON object based on a specific Schema using provided source content.
      
      INPUTS:
      1. Target Schema: The structure you MUST output.
      2. Current Data: Existing data.
      3. New Content: The source (Text, JSON, Image, or Markdown) to extract data from.

      OVERWRITE MODE: ${overwrite ? "ON" : "OFF"}
      - If OFF: MERGE data. Only fill missing fields or add new items to arrays. DO NOT change existing non-empty values.
      - If ON: You may update existing fields if the New Content provides better/newer information.

      IMAGE ANALYSIS RULES (if content is image):
      - Analyze the image in extreme detail.
      - Specifically look for: Skin color, Hairstyle, Clothing (type, color, style), Accessories, and Objects.
      - Map these physical attributes to the relevant schema fields (e.g., "appearance", "traits", "items").

      GENERAL RULES:
      - Analyze the "New Content" deeply. Look for synonyms, context, and implied values.
      - If "New Content" is JSON, map fields even if keys are slightly different.
      - Return ONLY valid JSON. No markdown, no comments.
      `;

      const promptParts: any[] = [];
      
      if (schema) promptParts.push({ text: `TARGET SCHEMA:\n${JSON.stringify(schema, null, 2)}\n\n` });
      promptParts.push({ text: `CURRENT DATA:\n${JSON.stringify(currentData, null, 2)}\n\n` });

      if (isImage) {
          // Remove Data URI prefix if present for the API call part
          const base64Data = newContent.split(',')[1] || newContent;
          promptParts.push({ text: "NEW CONTENT (IMAGE Analysis required):" });
          promptParts.push({
              inlineData: {
                  mimeType: mimeType,
                  data: base64Data
              }
          });
      } else {
          promptParts.push({ text: `NEW CONTENT TO EXTRACT:\n${newContent}\n\n` });
      }

      logger.log('Gemini', 'REQUEST', { model, type: 'ENRICHMENT', systemPrompt });

      const config: any = {
          systemInstruction: systemPrompt
      };

      // Only add responseMimeType for models that support it (NOT nano banana / image models)
      if (!isImage) {
          config.responseMimeType = "application/json";
      }

      try {
          const response = await this.ai!.models.generateContent({
              model: model,
              contents: { parts: promptParts },
              config: config
          });

          logger.log('Gemini', 'RESPONSE', response);
          return response.text || "{}";
      } catch (error: any) {
          logger.log('Gemini', 'ERROR', error);
          throw error;
      }
  }

  async generateNodeData(
    schema: any,
    currentData: any,
    path: string[],
    userPrompt: string,
    useSearch: boolean = false
  ): Promise<{ text: string, groundingMetadata?: any }> {
      this.ensureInit();

      const fieldName = path[path.length - 1];
      const model = 'gemini-3-flash-preview';

      const systemPrompt = `${this.getSystemContext()}
      You are a Data Generator. 
      Your task is to generate a realistic, context-aware value for a specific field in a JSON object.
      
      Target Field: "${fieldName}" (at path: ${path.join('.')})
      
      INSTRUCTIONS:
      1. Analyze the "Current Data" to understand the context, style, and relationships.
      2. Adhere to the "Schema" constraints for this field (type, format, enum).
      3. Use the "User Prompt" (if provided) to guide the generation.
      ${useSearch ? "4. Use Google Search to find accurate, up-to-date information if required." : ""}
      5. Return ONLY the JSON value for this specific field. Do not return an object unless the field itself is an object. Do not add Markdown code blocks or explanations.
      6. Examples:
         - If string: "Value"
         - If number: 42
         - If object: {"a": 1}
      `;

      const promptParts = [
          { text: `SCHEMA:\n${JSON.stringify(schema, null, 2)}\n\n` },
          { text: `CURRENT DATA CONTEXT:\n${JSON.stringify(currentData, null, 2)}\n\n` },
          { text: `USER PROMPT:\n${userPrompt || "Generate a random, consistent value."}\n\n` }
      ];

      const config: any = {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json"
      };

      if (useSearch) {
          config.tools = [{ googleSearch: {} }];
          // Remove responseMimeType when using tools if strictly necessary, but Gemini usually handles it.
          // However, for pure JSON output + Tools, sometimes it's better to let it be text and parse manually if needed.
          // But 3-flash handles JSON + Tools well.
      }

      logger.log('Gemini', 'REQUEST', { model, type: 'NODE_GEN', systemPrompt, useSearch });

      try {
        const response = await this.ai!.models.generateContent({
            model: model,
            contents: { parts: promptParts },
            config: config
        });

        logger.log('Gemini', 'RESPONSE', response);
        return { 
            text: response.text || "null",
            groundingMetadata: response.candidates?.[0]?.groundingMetadata
        };
    } catch (error: any) {
        logger.log('Gemini', 'ERROR', error);
        throw error;
    }
  }
}

export const geminiService = new GeminiService();