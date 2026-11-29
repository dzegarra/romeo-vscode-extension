export function parseList(raw: string | undefined): string[];
export function lineHasForbidden(line: string, words: string[], allow?: string[]): boolean;
export function findForbiddenLines(text: string, words: string[], allow?: string[]): number[];
export function scanRepository(words: string[], allow: string[]): string[];
