import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Supabase settings are missing. Copy .env.example to .env.local and fill it in.')
}

export const supabase = createClient(url, key)

// Asks Supabase for its login settings, which only works with a valid URL and key.
export async function checkConnection() {
  const response = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: key },
  })
  if (!response.ok) {
    throw new Error(`Supabase answered with error ${response.status}`)
  }
}
