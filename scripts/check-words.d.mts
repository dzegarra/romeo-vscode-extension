export function parseList(raw: string | undefined): string[];
export function forbiddenWordsIn(line: string, words: string[], allow?: string[]): string[];
export function lineHasForbidden(line: string, words: string[], allow?: string[]): boolean;
export function findForbiddenLines(text: string, words: string[], allow?: string[]): number[];
export function blankSignatures(text: string): string;
export function scanRepository(words: string[], allow: string[]): string[];
export function readObjects(shas: string[]): { sha: string; type: string; body: Buffer }[];
export function isBinary(buf: Buffer): boolean;
