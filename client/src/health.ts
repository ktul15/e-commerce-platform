export async function getHealth(): Promise<{ status: 'ok' }> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(
    /\/$/,
    '',
  );
  const response = await fetch(`${baseUrl}/health`);
  if (!response.ok) throw new Error('The store service is unavailable.');
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('status' in data) ||
    data.status !== 'ok'
  ) {
    throw new Error('The store service returned an unexpected response.');
  }
  return { status: 'ok' };
}
