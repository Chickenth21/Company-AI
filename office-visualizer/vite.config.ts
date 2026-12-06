import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { createTasksVitePlugin } from './server/tasksVitePlugin';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const envTasksDir = process.env.TASKS_DIR?.trim();
const defaultTasksRoot = envTasksDir
  ? path.resolve(envTasksDir)
  : path.resolve(currentDir, '..', '.agents', 'tasks');
const registryPath = path.resolve(currentDir, '.projects-registry.json');

export default defineConfig({
  plugins: [
    react(),
    createTasksVitePlugin(defaultTasksRoot, {
      registryPath,
      forceDefaultActive: Boolean(envTasksDir),
    }),
  ],
  server: {
    port: 5173,
    strictPort: false,
  },
});
