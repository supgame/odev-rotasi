// Paketi tanırken de aynı ortamı kullan. Demo kopyası, canlı ödevin kimliğini taşımaz.
export const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const demoMode = !url || !key
