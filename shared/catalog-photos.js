export const MAX_CATALOG_PHOTOS=8;
// Public reviewed catalogue resources, never private user storage.
const local=/^\/(?:venues|venue-covers|media\/massage|leisure|catalog-photos|event-posters|event-covers)\/[a-zA-Z0-9_/-]+\.(?:webp|jpe?g|png|svg)$/i;
export function catalogPhoto(value){
 if(typeof value!=='string'||!value.trim()||value.length>1800)throw Error('CATALOG_PHOTO_INVALID');
 const s=value.trim();if(local.test(s)&&!s.includes('//'))return s;
 const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw Error('CATALOG_PHOTO_INVALID');
 if(u.origin==='https://sportbuddy78.pro'&&local.test(u.pathname)&&!u.pathname.includes('//')&&!u.search&&!u.hash)return u.pathname;
 return u.href;
}
export function catalogPhotos(values,cover=''){
 if(values===undefined)values=[];
 if(!Array.isArray(values)||values.length>MAX_CATALOG_PHOTOS)throw Error('CATALOG_PHOTO_INVALID');
 return [...new Set([...(cover?[catalogPhoto(cover)]:[]),...values.map(catalogPhoto)])].slice(0,MAX_CATALOG_PHOTOS);
}
