import { useState, useCallback } from 'react'

/* ============================================================
   useApi — Wraps fetch calls to the JARVIS backend REST API.
   Handles loading state, errors, and JSON parsing.
   ============================================================ */

const API_BASE = import.meta.env.VITE_API_URL 
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api` 
  : '/api'

export function useApi() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const request = useCallback(async (endpoint, options = {}) => {
    setLoading(true)
    setError(null)

    try {
      const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`
      const config = {
        headers: {},
        ...options,
      }

      // Auto-set JSON content type for non-FormData bodies
      if (config.body && !(config.body instanceof FormData)) {
        config.headers['Content-Type'] = 'application/json'
        if (typeof config.body !== 'string') {
          config.body = JSON.stringify(config.body)
        }
      }

      const response = await fetch(url, config)

      if (!response.ok) {
        const errData = await response.json().catch(() => ({ detail: response.statusText }))
        throw new Error(errData.detail || `HTTP ${response.status}`)
      }

      const data = await response.json()
      setLoading(false)
      return data
    } catch (err) {
      setError(err.message)
      setLoading(false)
      throw err
    }
  }, [])

  // Convenience methods
  const get = useCallback((endpoint) => request(endpoint), [request])

  const post = useCallback((endpoint, body) =>
    request(endpoint, { method: 'POST', body }), [request])

  const put = useCallback((endpoint, body) =>
    request(endpoint, { method: 'PUT', body }), [request])

  const patch = useCallback((endpoint, body) =>
    request(endpoint, { method: 'PATCH', body }), [request])

  const del = useCallback((endpoint) =>
    request(endpoint, { method: 'DELETE' }), [request])

  const postFormData = useCallback((endpoint, formData) =>
    request(endpoint, { method: 'POST', body: formData }), [request])

  return { get, post, put, patch, del, postFormData, loading, error, request }
}
