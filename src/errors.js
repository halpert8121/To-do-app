// Browsers word a lost connection differently: Chrome and Edge, Firefox, Safari.
const OFFLINE = /failed to fetch|networkerror|load failed/i

const MESSAGES = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'Please confirm your email first. Check your inbox for the link.',
  email_address_not_authorized:
    'Supabase can only send test emails to the address on your Supabase account.',
  over_email_send_rate_limit: 'Too many emails sent. Please wait an hour and try again.',
  same_password: 'That is already your password. Please choose a different one.',
}

// Turns a Supabase error into something a person can act on.
export function describeError(error) {
  if (OFFLINE.test(error.message)) return 'No connection. Check your internet and try again.'
  return MESSAGES[error.code] ?? error.message
}
