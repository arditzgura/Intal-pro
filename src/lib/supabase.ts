import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ewbtqzdggfejpgoqbeif.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV3YnRxemRnZ2ZlanBnb3FiZWlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4NDgxMTAsImV4cCI6MjA5MzQyNDExMH0.mDN5IE_hCBuH5NElRI8-DvNwzPTx5o-vj_3dENKOyIg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
