export async function request(path, options = {}) {
  const { token, body, method = 'GET' } = options
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch((import.meta.env.VITE_API_URL || '') + '/api' + path, {
    method, headers, body: JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const money = cents => dollars.format(cents / 100)
