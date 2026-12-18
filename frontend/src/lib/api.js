export async function apiFetch(path, { getToken, method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = await getToken?.()
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch((import.meta.env.VITE_API_URL || '') + path, {
    headers, method, body: JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}
