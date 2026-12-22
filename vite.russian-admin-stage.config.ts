import {materializeCityArtwork,materializeRecoveryArtwork} from './ops/materialize-city-artwork.mjs';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {resolve,dirname} from 'node:path';
import {mkdir,copyFile,cp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const out=resolve(root,'dist-russian-admin-stage');
export default defineConfig({
 root:resolve(root,'admin-stage-ui'),publicDir:false,
 plugins:[react(),tailwindcss(),{name:'sb78-admin-static',async closeBundle(){
  await materializeCityArtwork(root);await materializeRecoveryArtwork(root);
  await cp(resolve(root,'public','media/massage/illustration'),resolve(out,'media/massage/illustration'),{recursive:true});
  await cp(resolve(root,'public','elite/cities'),resolve(out,'elite/cities'),{recursive:true});
  await cp(resolve(root,'public','leisure/verified'),resolve(out,'leisure/verified'),{recursive:true});
  await mkdir(resolve(out,'welcome'),{recursive:true});
  for(const name of ['run','team','bike','box'])await copyFile(resolve(root,'src/stage/welcome',name+'.webp'),resolve(out,'welcome',name+'.webp'));
  for(const name of ['elite/home-hero.webp','elite/training-card.webp','elite/entry-auth-team.webp','elite/city-places.webp','fonts/exo2-italic-cyrillic.woff2','fonts/exo2-italic-latin.woff2','fonts/manrope-cyrillic.woff2','fonts/manrope-latin.woff2','fonts/Exo2-OFL.txt','fonts/Manrope-OFL.txt','elite/s78-original.png','elite/box-reward-examples.webp','venues/editorial-energy.webp','venues/editorial-padel.webp','venues/editorial-iskra.webp','leisure/editorial-city-ice.webp','leisure/editorial-indoor-ice.webp','leisure/editorial-ski.webp']){
   const target=resolve(out,name);await mkdir(dirname(target),{recursive:true});await copyFile(resolve(root,'public',name),target);
  }
 }},{name:'sb78-admin-isolation',generateBundle(_options,bundle){
  for(const entry of Object.values(bundle))if(entry.type==='chunk')for(const id of Object.keys(entry.modules)){
   const n=id.replaceAll('\\','/');
   if(/\/node_modules\/(?:firebase|@firebase|firebase-admin|@vkid)\//.test(n)||/\/src\/(?:App\.tsx|main\.tsx|stage\/|services\/(?:nativePush|auth|firebase|russianAuth|russianModules)\.[^/]+$)/.test(n))this.error('User or legacy module in admin stage: '+n);
  }
 }}],
 build:{outDir:out,emptyOutDir:true,sourcemap:false,assetsInlineLimit:0,target:'es2020'},
 server:{host:'127.0.0.1'}
});
