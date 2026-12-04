export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
/** False until the site owner adds the two Supabase variables. The site still works without them. */
export const supabaseEnabled = Boolean(supabaseUrl && supabaseKey);
