export const EMAIL_DOMAIN: string;
export function buildAnonymizer(
  answers: unknown[],
  options: { salt: string; org: string; fakeOrg?: string },
): (text: string) => string;
