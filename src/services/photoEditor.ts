export const photoPresets = {
 original:{label:'Оригинал',r:1,g:1,b:1,sat:1,contrast:1,light:1,fade:0},
 warm:{label:'Тепло',r:1.10,g:1.02,b:.90,sat:1,contrast:1,light:1,fade:0},
 cool:{label:'Прохлада',r:.91,g:1.02,b:1.10,sat:1,contrast:1,light:1,fade:0},
 mono:{label:'Ч/Б',r:1,g:1,b:1,sat:0,contrast:1,light:1,fade:0},
 vivid:{label:'Энергия',r:1.03,g:1.01,b:.98,sat:1.34,contrast:1.12,light:1.04,fade:0},
 golden:{label:'Золотой час',r:1.12,g:1.04,b:.86,sat:1.13,contrast:1.04,light:1.05,fade:.025},
 cinema:{label:'Кино',r:1.02,g:1.04,b:1.08,sat:.78,contrast:1.28,light:.94,fade:.02},
 film:{label:'Плёнка',r:1.06,g:1.02,b:.94,sat:.78,contrast:.92,light:1.04,fade:.10},
 urban:{label:'Город',r:.97,g:1.02,b:1.06,sat:.68,contrast:1.22,light:1.01,fade:.02},
 frost:{label:'Мороз',r:.92,g:1.03,b:1.15,sat:.91,contrast:1.08,light:1.07,fade:.03},
 noir:{label:'Нуар',r:1,g:1,b:1,sat:0,contrast:1.38,light:.91,fade:0},
 soft:{label:'Мягкий свет',r:1.04,g:1.01,b:1.02,sat:.86,contrast:.86,light:1.09,fade:.05}
} as const;
export type PhotoFilter=keyof typeof photoPresets;
export interface PhotoEdits { aspect: 'original' | 'square' | 'portrait' | 'story' | 'landscape'; turn: number; zoom: number; x: number; y: number; brightness: number; contrast: number; filter: PhotoFilter; intensity?: number }
export const defaultEdits: PhotoEdits = { aspect: 'original', turn: 0, zoom: 1, x: 50, y: 50, brightness: 100, contrast: 100, filter: 'original', intensity: 100 };
export const filterCss = (e: PhotoEdits) => `brightness(${e.brightness}%) contrast(${e.contrast}%) ${e.filter === 'warm' ? 'sepia(25%) saturate(115%)' : e.filter === 'cool' ? 'saturate(85%) hue-rotate(12deg)' : e.filter === 'mono' ? 'grayscale(1)' : ''}`;
export function cropRect(width: number, height: number, e: PhotoEdits) {
  const ratio = e.aspect === 'square' ? 1 : e.aspect === 'portrait' ? 4/5 : e.aspect === 'story' ? 9/16 : e.aspect === 'landscape' ? 16/9 : width/height;
  let w = width, h = w/ratio;
  if (h > height) { h = height; w = h*ratio; }
  w /= e.zoom; h /= e.zoom;
  return { x: (width-w)*e.x/100, y: (height-h)*e.y/100, w, h };
}
export async function loadPhoto(file: File): Promise<HTMLImageElement> {
  if (!file.type.startsWith('image/') || file.size > 20*1024*1024) throw new Error('Выберите фото размером до 20 МБ.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 50_000_000) throw new Error('Слишком большое разрешение. Выберите фото до 50 Мп.');
    return img;
  } finally { URL.revokeObjectURL(url); }
}
export function renderPhoto(img: HTMLImageElement, e: PhotoEdits, maxSide = 1600): HTMLCanvasElement {
  const rotated = document.createElement('canvas');
  const turn = ((e.turn % 4)+4)%4;
  // Downsample before rotation to bound mobile memory usage.
  const scale = Math.min(1, 2400/Math.max(img.naturalWidth,img.naturalHeight));
  const iw = Math.round(img.naturalWidth*scale), ih = Math.round(img.naturalHeight*scale);
  rotated.width = turn%2 ? ih : iw; rotated.height = turn%2 ? iw : ih;
  const r = rotated.getContext('2d'); if (!r) throw new Error('Редактор недоступен в этом браузере');
  r.translate(rotated.width/2, rotated.height/2); r.rotate(turn*Math.PI/2); r.drawImage(img,-iw/2,-ih/2,iw,ih);
  const crop = cropRect(rotated.width, rotated.height, e);
  const out = document.createElement('canvas'), outputScale = Math.min(1,maxSide/Math.max(crop.w,crop.h));
  out.width=Math.max(1,Math.round(crop.w*outputScale)); out.height=Math.max(1,Math.round(crop.h*outputScale));
  const ctx=out.getContext('2d'); if(!ctx) throw new Error('Редактор недоступен');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);
  ctx.drawImage(rotated,crop.x,crop.y,crop.w,crop.h,0,0,out.width,out.height);
  // Pixel processing works on mobile browsers that ignore canvas.filter.
  const pixels=ctx.getImageData(0,0,out.width,out.height), d=pixels.data;
  const brightness=e.brightness/100, contrast=e.contrast/100;
  const p=photoPresets[e.filter], amount=Math.max(0,Math.min(1,(e.intensity??100)/100));
  const gain=p.light*p.contrast*(1-p.fade),offset=(128-128*p.contrast)*(1-p.fade)+255*p.fade;
  const mix=(v:number,l:number,channelGain:number)=>((v+(((l+(v-l)*p.sat)*channelGain*gain+offset)-v)*amount)*brightness-128)*contrast+128;
  for(let i=0;i<d.length;i+=4){
    const r=d[i]!,g=d[i+1]!,b=d[i+2]!,l=.299*r+.587*g+.114*b;
    d[i]=mix(r,l,p.r);d[i+1]=mix(g,l,p.g);d[i+2]=mix(b,l,p.b);
  }
  ctx.putImageData(pixels,0,0);rotated.width=rotated.height=1;
  return out;
}
/** Decode/downsample once, then render the same pixel pipeline for all small previews. */
export function createFilterPreviewSource(img:HTMLImageElement):HTMLCanvasElement{
 const c=document.createElement('canvas'),crop=cropRect(img.naturalWidth,img.naturalHeight,{...defaultEdits,aspect:'square'});
 c.width=c.height=88;const ctx=c.getContext('2d');if(!ctx)throw new Error('Редактор недоступен');
 ctx.drawImage(img,crop.x,crop.y,crop.w,crop.h,0,0,88,88);return c;
}
export async function renderFilterPreview(source:HTMLCanvasElement,filter:PhotoFilter):Promise<Blob>{
 const c=document.createElement('canvas');c.width=c.height=88;
 try{const ctx=c.getContext('2d');if(!ctx)throw new Error('Редактор недоступен');ctx.drawImage(source,0,0);
 const pixels=ctx.getImageData(0,0,88,88),d=pixels.data,p=photoPresets[filter],gain=p.light*p.contrast*(1-p.fade),offset=(128-128*p.contrast)*(1-p.fade)+255*p.fade;
 for(let i=0;i<d.length;i+=4){const r=d[i]!,g=d[i+1]!,b=d[i+2]!,l=.299*r+.587*g+.114*b;d[i]=(l+(r-l)*p.sat)*p.r*gain+offset;d[i+1]=(l+(g-l)*p.sat)*p.g*gain+offset;d[i+2]=(l+(b-l)*p.sat)*p.b*gain+offset;}
 ctx.putImageData(pixels,0,0);return await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('Предпросмотр недоступен')),'image/jpeg',.78));
 }finally{c.width=c.height=1;}
}
export async function exportPhoto(img: HTMLImageElement, edits: PhotoEdits): Promise<File> {
 const canvas=renderPhoto(img,edits,1600);
 try { const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Не удалось сохранить фото')),'image/jpeg',.82));
 return new File([blob],'sportbuddy-photo.jpg',{type:'image/jpeg'});
 } finally {canvas.width=canvas.height=1;}
}
