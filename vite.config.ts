/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { iwsdkDev } from '@iwsdk/vite-plugin-dev';
import { defineConfig, type Plugin } from 'vite';
import {isPrivateDevRequest,PRIVATE_DEV_GLOBS} from './server/dev-file-boundary.ts';
import {devCapture} from './server/dev-capture.ts';

// The game preview remains available on LAN. Paid API access is local-only.
const localApiGuard:Plugin={name:'room-zero-local-api',configureServer(server){server.middlewares.use((req,res,next)=>{
  if(isPrivateDevRequest(req.url??'/')){res.statusCode=403;res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'Private development files are not served.'}));return;}
  if(req.url?.startsWith('/api')&&!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??'')){res.statusCode=403;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'Online guide is restricted to the local development computer.'}));return;}
  next();
});}};

export default defineConfig({
  plugins: [localApiGuard,devCapture(),iwsdkDev()],
  server: { host: '0.0.0.0', port: 8081, open: false,fs:{strict:true,deny:PRIVATE_DEV_GLOBS},proxy:{'/api':{target:'http://127.0.0.1:8787',changeOrigin:false}} },
  build: {
    outDir: 'dist',
    sourcemap: process.env.NODE_ENV !== 'production',
    target: 'esnext',
    rollupOptions: { input: './index.html' },
  },
  esbuild: { target: 'esnext' },
  // @drawcall/uikitml otherwise pulls a second three/@pmndrs/uikit graph
  // (three@0.185 vs app super-three@0.181). Duplicate Component classes break
  // instanceof checks → "Only pmndrs/uikit components can be added as children".
  resolve: {
    dedupe: [
      'three',
      '@pmndrs/uikit',
      '@pmndrs/uikit-horizon',
      '@pmndrs/uikit-lucide',
    ],
  },
  optimizeDeps: {
    exclude: ['@babylonjs/havok'],
    include: [
      'three',
      '@pmndrs/uikit',
      '@pmndrs/uikit-horizon',
      '@pmndrs/uikit-lucide',
      '@drawcall/uikitml',
    ],
    esbuildOptions: { target: 'esnext' },
  },
  publicDir: 'public',
  base: './',
});
