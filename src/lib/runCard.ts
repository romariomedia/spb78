import { formatRunTime, type PersonalRun } from './runTracking';

export type RunCardBackground = 'city' | 'photo' | 'transparent';
function loadImage(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Не удалось загрузить фотографию'));img.src=src;});}
export async function makeRunCard(run:PersonalRun,background:RunCardBackground,photo?:File):Promise<Blob>{
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1080;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Редактор недоступен');
  if(background!=='transparent'){
    let url:string|undefined;
    try{
      if(background==='photo'){if(!photo)throw new Error('Выберите фотографию');url=URL.createObjectURL(photo);}
      const img=await loadImage(url||'/elite/home-hero.webp');
      const scale=Math.max(canvas.width/img.width,canvas.height/img.height);
      ctx.drawImage(img,(canvas.width-img.width*scale)/2,(canvas.height-img.height*scale)/2,img.width*scale,img.height*scale);
      const gradient=ctx.createLinearGradient(0,0,0,1080);gradient.addColorStop(0,'rgba(6,9,9,.25)');gradient.addColorStop(.45,'rgba(6,9,9,.2)');gradient.addColorStop(1,'#080a09');ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,1080);
    }finally{if(url)URL.revokeObjectURL(url);}
  }
  await document.fonts.load('italic 900 88px "SB Exo 2"');
  ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.shadowColor='#000d';ctx.shadowBlur=8;
  ctx.font='italic 900 88px "SB Exo 2",Arial';ctx.fillStyle='#fff';ctx.fillText('SB',65,119);const sb=ctx.measureText('SB').width;ctx.fillStyle='#c5ff38';ctx.fillText('78',65+sb,119);const brandWidth=ctx.measureText('78').width;ctx.fillStyle='#fff';ctx.fillText(' RUN',65+sb+brandWidth,119);
  ctx.fillStyle='#c5ff38';ctx.fillRect(65,535,125,8);ctx.font='bold 38px Arial';ctx.fillStyle='#fff';ctx.fillText('ЛИЧНАЯ ПРОБЕЖКА',65,605);
  ctx.font='bold 156px Arial';ctx.fillText((run.meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}),65,770);
  ctx.font='bold 46px Arial';ctx.fillStyle='#c5ff38';ctx.fillText('КМ',65,830);ctx.fillStyle='#fff';ctx.font='bold 72px Arial';ctx.fillText(formatRunTime(run.durationMs),65,930);
  ctx.font='bold 30px Arial';ctx.fillText(new Date(run.endedAt).toLocaleDateString('ru-RU'),65,1008);ctx.textAlign='right';ctx.fillText('SPORTBUDDY78',1015,1008);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Не удалось сформировать карточку')),'image/png'));
}
