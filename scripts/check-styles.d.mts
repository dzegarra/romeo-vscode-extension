export type Finding = { line: number; rule: string; text: string; hint: string };
export type Tokens = unknown;
export function loadTokens(root?: string): Tokens;
export function scanCss(text: string, tokens?: Tokens): { findings: Finding[]; allowed: number };
export function scanTsx(
  file: string,
  text: string,
  tokens?: Tokens,
): { findings: Finding[]; allowed: number };
export function scanRepo(
  root?: string,
  tokens?: Tokens,
): { findings: Map<string, Finding[]>; allowed: number };
export function countsOf(findings: Map<string, Finding[]>): Record<string, Record<string, number>>;
export function compareBaseline(
  findings: Map<string, Finding[]>,
  baseline: Record<string, Record<string, number>>,
): string[];
export function lowerBaseline(
  findings: Map<string, Finding[]>,
  baseline: Record<string, Record<string, number>>,
): Record<string, Record<string, number>>;
