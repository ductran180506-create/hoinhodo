export function requireRuntimeSecret(name: 'ADMIN_SECRET_KEY' | 'ADMIN_PASSWORD'): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing required configuration: ${name}`);
  return value;
}
