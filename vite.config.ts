import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_MP_PUBLIC_KEY': JSON.stringify('TEST-fc2382bf-30e5-40e6-b2a5-872f97cec234'),
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
