import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://xbbnklaxewmvxcefvmat.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_1lMh9qv7PiJKPpMhLuCS_w_NmmBjXQB'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)