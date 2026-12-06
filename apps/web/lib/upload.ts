/** Uploads through the API so local-disk and S3 storage share one browser flow. */
export async function uploadFile(file: File) {
  const form = new FormData();
  form.append('file', file);
  const token = localStorage.getItem('token');
  const res = await fetch('/api/files', {
    method: 'POST',
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  const result = await res.json().catch(() => null);
  if (!res.ok) {
    const message = result?.message ? ([] as string[]).concat(result.message).join(', ') : `Upload failed (${res.status})`;
    throw new Error(message);
  }
  return { fileUrl: result.fileUrl as string, isImage: file.type.startsWith('image/') };
}
