export interface TextFinding {
  line: number;
  words: string[];
  text: string;
}
export interface Finding {
  kind: "file" | "path" | "message";
  place: string;
  line?: number;
  words: string[];
  text: string;
}
export function findForbiddenInText(text: string, words: string[], allow?: string[]): TextFinding[];
export function commitMessageText(raw: string): string;
export function formatReport(findings: Finding[]): string;
