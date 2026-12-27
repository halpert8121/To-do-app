import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Supabase settings are missing. Copy .env.example to .env.local and fill it in.')
}

// Where links in emails should bring people back to.
export const APP_URL = window.location.origin + import.meta.env.BASE_URL

// An email link that has expired or was already used comes back with an error in the address.
export const emailLinkFailed = new URLSearchParams(window.location.hash.slice(1)).has('error_code')
if (emailLinkFailed) window.history.replaceState(null, '', window.location.pathname)

export const supabase = createClient(url, key)
