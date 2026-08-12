export function logJob(
  type: string,
  meta: Record<string, string | number | boolean | null | undefined>,
  message?: string,
) {
  const payload = { ts: new Date().toISOString(), type, ...meta, message };
  console.log(JSON.stringify(payload));
}
