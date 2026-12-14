import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig({
 root:resolve(root,'stage-ui'),publicDir:false,
 plugins:[react(),tailwindcss(),{name:'sb78-stage-isolation',generateBundle(_options,bundle){
  for(const entry of Object.values(bundle))if(entry.type==='chunk')for(const id of Object.keys(entry.modules)){
   const normalized=id.replaceAll('\\','/');
   if(/\/node_modules\/(?:firebase|@firebase|firebase-admin)\//.test(normalized)||/\/src\/(?:App\.tsx|main\.tsx|services\/(?:nativePush|auth|firebase)\.[^/]+)$/.test(normalized))this.error('Legacy module in isolated stage: '+normalized);
  }
 }}],
 build:{outDir:resolve(root,'dist-russian-stage'),emptyOutDir:true,sourcemap:false,assetsInlineLimit:0,target:'es2020'},
 server:{host:'127.0.0.1'}
});
