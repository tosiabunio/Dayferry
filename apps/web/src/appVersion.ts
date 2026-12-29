export function appVersion(buildNumber?: string): string {
  const number = buildNumber && /^[0-9]+$/.test(buildNumber) ? buildNumber : '0';
  return `1.4.${number.padStart(3, '0')}`;
}
