import {materializeCityArtwork,materializeRecoveryArtwork} from './ops/materialize-city-artwork.mjs';
import {DEVICE_TEST_ORIGIN} from './shared/russian-device-test.js';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {resolve,dirname} from 'node:path';
import {copyFile,mkdir,cp,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const androidTest=process.env.SB78_MIGRATION_ANDROID_TEST==='yes';
const network=process.env.SB78_MIGRATION_ANDROID_NETWORK??'offline';
if(!['offline','vpn'].includes(network)||network==='vpn'&&!androidTest)throw Error('MIGRATION_ANDROID_NETWORK_INVALID');
export default defineConfig(({mode,command})=>{
 const production=mode==='migrated-production';
 if(production&&(command!=='build'||process.env.SB78_MIGRATION_ANDROID_TEST||process.env.SB78_MIGRATION_ANDROID_NETWORK))throw Error('PRODUCTION_BUILD_SCOPE_MISMATCH');
 const output=production?'dist-migrated-production':'dist-russian-stage';
 return {
 envDir:production?false:undefined,
 resolve:production?{alias:[{find:/^(?:\.\.\/\.\.\/shared\/|\.\/)russian-device-test\.js$/,replacement:resolve(root,'shared/russian-public-client.js')}]}:undefined,
 define:{'import.meta.env.VITE_SB78_MIGRATION_NETWORK':JSON.stringify(network),'import.meta.env.VITE_SB78_BUILD_REVISION':JSON.stringify(/^[0-9a-f]{40}$/i.test(process.env.GITHUB_SHA??'')?process.env.GITHUB_SHA!.slice(0,7):'local')},
 root:resolve(root,'stage-ui'),publicDir:false,
 plugins:[react(),tailwindcss(),{name:'sb78-offline-android-boundary',configResolved(config){if((process.env.SB78_MIGRATION_ANDROID_TEST==='yes')!==(config.mode==='migration-android-test'))throw Error('MIGRATION_ANDROID_BUILD_SCOPE_MISMATCH');},transformIndexHtml(html){
 if(production)return html.replace('<meta name="robots" content="noindex,nofollow">','<meta name="sb78-build-scope" content="migrated-production">')
 .replace('SportBuddy78 · Stage','SportBuddy78 — спорт и активный отдых')
 .replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: https://sportbuddy78.pro https://tile.openstreetmap.org; media-src blob:; connect-src 'self' https://sportbuddy78.pro; base-uri 'none'; form-action 'self'">`);
 if(process.env.SB78_MIGRATION_ANDROID_TEST!=='yes')return html;const connected=network==='vpn';return html.replace('<head>',`<head><meta name="sb78-build-scope" content="migration-android-${network}"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:${connected?' '+DEVICE_TEST_ORIGIN:''}; media-src blob:; connect-src ${connected?DEVICE_TEST_ORIGIN:"'none'"}; base-uri 'none'; form-action 'none'">`);}},{name:'sb78-city-static-assets',async closeBundle(){await materializeCityArtwork(root);await materializeRecoveryArtwork(root);for(const directory of ['venues','venue-covers','media/massage','elite/cities','leisure/verified'])await cp(resolve(root,'public',directory),resolve(root,output,directory),{recursive:true});const catalog=resolve(root,'public','catalog-photos');if(await stat(catalog).then(s=>s.isDirectory(),()=>false))await cp(catalog,resolve(root,output,'catalog-photos'),{recursive:true});await mkdir(resolve(root,output,'fonts'),{recursive:true});for(const name of ['exo2-italic-cyrillic.woff2','exo2-italic-latin.woff2','manrope-cyrillic.woff2','manrope-latin.woff2','Exo2-OFL.txt','Manrope-OFL.txt'])await copyFile(resolve(root,'public','fonts',name),resolve(root,output,'fonts',name));await mkdir(resolve(root,output,'running'),{recursive:true});for(const name of ['park300-1.webp','park300-2.webp','park300-3.webp','alexandriysky-1.webp','alexandriysky-2.webp','alexandriysky-3.webp','neva-bridges-1.webp','neva-bridges-2.webp','neva-bridges-3.webp','park300-map.webp','alexandriysky-map.webp','neva-bridges-map.webp'])await copyFile(resolve(root,'public','running',name),resolve(root,output,'running',name));for(const icon of ['favicon.ico','favicon.png'])await copyFile(resolve(root,'public',icon),resolve(root,output,icon));await mkdir(resolve(root,output,'elite'),{recursive:true});await copyFile(resolve(root,'public','elite','s78-original.png'),resolve(root,output,'elite','s78-original.png'));await copyFile(resolve(root,'public','notification-brand-v1.png'),resolve(root,output,'notification-brand-v1.png'));await copyFile(resolve(root,'public','avatar-placeholder.svg'),resolve(root,output,'avatar-placeholder.svg'));for(const name of ['home-hero','training-card','running-card','box-reward-examples','entry-auth-team','entry-guest-motion','city-hero','city-places','city-trainers','city-recovery','city-leisure','city-rink','city-events']){const file='elite/'+name+'.webp',target=resolve(root,output,file);await mkdir(dirname(target),{recursive:true});await copyFile(resolve(root,'public',file),target);}for(const name of ['elagin.webp','komarovo.webp','sestroretsk.webp','lindulovo.webp','monrepos.webp','petajarvi.webp','ruskeala.webp','kivach.webp','skerries.webp','rink-default.svg','editorial-city-ice.webp','editorial-indoor-ice.webp','editorial-ski.webp']){const file='leisure/'+name,target=resolve(root,output,file);await mkdir(dirname(target),{recursive:true});await copyFile(resolve(root,'public',file),target);}}},{name:'sb78-stage-isolation',generateBundle(_options,bundle){
  for(const entry of Object.values(bundle))if(entry.type==='chunk')for(const id of Object.keys(entry.modules)){
   const normalized=id.replaceAll('\\','/');
   if(/\/src\/(?:admin-stage\/|components\/RussianAdmin[^/]*\.tsx$|services\/russianAdmin(?:UiTransport)?\.ts$)/.test(normalized))this.error('Admin module in user stage: '+normalized);
   if(/\/node_modules\/(?:firebase|@firebase|firebase-admin)\//.test(normalized)||/\/src\/(?:App\.tsx|main\.tsx|services\/(?:nativePush|auth|firebase)\.[^/]+)$/.test(normalized))this.error('Legacy module in isolated stage: '+normalized);
  }
 }}],
 build:{outDir:resolve(root,output),emptyOutDir:true,sourcemap:false,assetsInlineLimit:0,target:'es2020'},
 server:{host:'127.0.0.1'}
 };
});
