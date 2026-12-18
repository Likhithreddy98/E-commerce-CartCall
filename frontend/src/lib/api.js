export async function apiFetch(path) {
  const response = await fetch((import.meta.env.VITE_API_URL || '') + path)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}
