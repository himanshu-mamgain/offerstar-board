import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // A secret key bundled into a public site would expose every row.
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_secret_')) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY is a secret key. Use the publishable key.');
  }
  // Relative paths work under https://<user>.github.io/<repo>/.
  return { base: './', plugins: [react()] };
});
