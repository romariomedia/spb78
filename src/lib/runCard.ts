import {drawRunMapCard} from './runMapCard';
import {formatRunPace,formatRunTime,type PersonalRun} from './runTracking';

export type RunCardBackground='city'|'photo'|'transparent'|'map'|'trace';
export type RunCardFormat='square'|'story'|'landscape';
export const RUN_CARD_SIZES:Record<RunCardFormat,{width:number;height:number}>={square:{width:1080,height:1080},story:{width:1080,height:1920},landscape:{width:1600,height:900}};
function loadImage(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Не удалось загрузить фотографию'));img.src=src;});}
export async function makeRunCard(run:PersonalRun,background:RunCardBackground,photo?:File,format:RunCardFormat='square',signal?:AbortSignal):Promise<Blob>{
  const canvas=document.createElement('canvas');const {width:w,height:h}=RUN_CARD_SIZES[format];canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Редактор недоступен');
  if(background==='map'||background==='trace'){
    await drawRunMapCard(ctx,run,format,background==='trace',signal);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Не удалось сформировать карточку')),'image/png'));
  }
  if(background!=='transparent'){
    let url:string|undefined;
    try{
      if(background==='photo'){
        if(!photo||!photo.type.startsWith('image/'))throw new Error('Выберите фотографию');
        if(photo.size>20*1024*1024)throw new Error('Фотография должна быть не больше 20 МБ');
        url=URL.createObjectURL(photo);
      }
      const img=await loadImage(url||'/elite/city-hero.webp');
      const scale=Math.max(w/img.width,h/img.height);
      const focusX=background==='city'?(format==='story'?.73:.60):.5;
      ctx.drawImage(img,(w-img.width*scale)*focusX,(h-img.height*scale)/2,img.width*scale,img.height*scale);
      const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'rgba(6,9,9,.48)');gradient.addColorStop(.35,'rgba(6,9,9,.04)');gradient.addColorStop(.62,'rgba(6,9,9,.48)');gradient.addColorStop(1,'#080a09');ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    }finally{if(url)URL.revokeObjectURL(url);}
  }
  await Promise.all([document.fonts.load('italic 900 88px "SB Exo 2"','SB78 RUN'),document.fonts.load('800 36px "SB Manrope"','ЛИЧНАЯ ПРОБЕЖКА')]);
  const margin=Math.round(w*.06),brandSize=Math.round(w*.075),body=Math.round(w*.024),title=Math.round(w*.032);
  const statY=format==='landscape'?Math.round(h*.43):Math.round(h*.63);
  ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.shadowColor='#000d';ctx.shadowBlur=8;
  ctx.font=`italic 900 ${brandSize}px "SB Exo 2",Arial`;ctx.fillStyle='#fff';ctx.fillText('SB',margin,margin+brandSize);const sb=ctx.measureText('SB').width;
  ctx.fillStyle='#c5ff38';ctx.fillText('78',margin+sb,margin+brandSize);const brandWidth=ctx.measureText('78').width;ctx.fillStyle='#fff';ctx.fillText(' RUN',margin+sb+brandWidth,margin+brandSize);
  ctx.fillStyle='#c5ff38';ctx.fillRect(margin,statY-Math.round(h*.072),Math.round(w*.115),8);
  ctx.font=`800 ${title}px "SB Manrope",Arial`;ctx.fillStyle='#fff';ctx.fillText('ЛИЧНАЯ ПРОБЕЖКА',margin,statY);
  const distance=(run.meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
  const distanceSize=Math.round(w*(format==='landscape'?.105:.13));const distanceY=statY+distanceSize+16;
  ctx.font=`900 ${distanceSize}px "SB Manrope",Arial`;ctx.fillText(distance,margin,distanceY,w-margin*2-100);const distanceWidth=Math.min(w-margin*2-100,ctx.measureText(distance).width);
  ctx.fillStyle='#c5ff38';ctx.font=`800 ${title}px "SB Manrope",Arial`;const textWidth=ctx.measureText('КМ').width;ctx.fillText('КМ',Math.min(w-margin-textWidth,margin+distanceWidth+18),distanceY);
  const lineY=distanceY+Math.round(h*.044);ctx.shadowBlur=0;ctx.strokeStyle='#ffffff65';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(margin,lineY);ctx.lineTo(w-margin,lineY);ctx.stroke();ctx.shadowBlur=8;
  const pace=formatRunPace(run.durationMs,run.meters);const metricY=lineY+Math.round(w*.06),metricFont=Math.round(w*.046);
  ctx.fillStyle='#fff';ctx.font=`800 ${metricFont}px "SB Manrope",Arial`;ctx.fillText(formatRunTime(run.durationMs),margin,metricY);ctx.fillText(pace||'—',Math.round(w*.53),metricY);
  ctx.fillStyle='#c5ff38';ctx.font=`700 ${body}px "SB Manrope",Arial`;ctx.fillText('ВРЕМЯ',margin,metricY+body+10);ctx.fillText('ТЕМП · МИН/КМ',Math.round(w*.53),metricY+body+10);
  const footerY=h-Math.round(w*.035);ctx.fillStyle='#f5f7f5';ctx.font=`700 ${body}px "SB Manrope",Arial`;ctx.fillText(new Date(run.endedAt).toLocaleDateString('ru-RU'),margin,footerY);
  ctx.textAlign='right';ctx.fillText('SPORTBUDDY78',w-margin,footerY);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Не удалось сформировать карточку')),'image/png'));
}
