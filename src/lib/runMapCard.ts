import {planRunMap,tileUrl,DEFAULT_RUN_TILE_URL,DEFAULT_RUN_ATTRIBUTION,type RunMapPlan} from './runMapGeometry';
import {gpsActivityOf,type PersonalRun} from './runTracking';
import {gpsBrand,gpsCardMetrics} from './gpsActivityMetrics';
import type {RunCardFormat} from './runCard';

const NEON='#c5ff38',INK='#f4f7f5',MUTED='#aebbb6',TILE=256;
type Frame={x:number;y:number;w:number;h:number};
const mapFrame=(format:RunCardFormat,w:number,h:number):Frame=>format==='landscape'?{x:Math.round(w*.40),y:Math.round(h*.075),w:Math.round(w*.55),h:Math.round(h*.85)}:format==='story'?{x:Math.round(w*.06),y:Math.round(h*.12),w:Math.round(w*.88),h:Math.round(h*.56)}:{x:Math.round(w*.06),y:Math.round(h*.15),w:Math.round(w*.88),h:Math.round(h*.49)};
function roundPath(ctx:CanvasRenderingContext2D,r:Frame,radius:number){const {x,y,w,h}=r;ctx.beginPath();ctx.moveTo(x+radius,y);ctx.lineTo(x+w-radius,y);ctx.quadraticCurveTo(x+w,y,x+w,y+radius);ctx.lineTo(x+w,y+h-radius);ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);ctx.lineTo(x+radius,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-radius);ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.closePath();}
function checkAbort(signal?:AbortSignal){if(signal?.aborted)throw new DOMException('Предпросмотр отменён','AbortError');}
function loadTile(src:string,signal?:AbortSignal):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{
 const img=new Image();img.crossOrigin='anonymous';img.referrerPolicy='strict-origin-when-cross-origin';let done=false;
 const cleanup=()=>{window.clearTimeout(timer);signal?.removeEventListener('abort',cancel);img.onload=null;img.onerror=null;};
 const fail=(error:Error)=>{if(done)return;done=true;cleanup();img.removeAttribute('src');reject(error);};
 const cancel=()=>fail(new DOMException('Предпросмотр отменён','AbortError'));
 const timer=window.setTimeout(()=>fail(new Error('Карта не загрузилась. Проверьте интернет или выберите неоновую схему.')),12000);
 img.onload=()=>{if(done)return;done=true;cleanup();resolve(img);};img.onerror=()=>fail(new Error('Карта недоступна. Проверьте интернет или выберите неоновую схему.'));
 if(signal?.aborted){cancel();return;}signal?.addEventListener('abort',cancel,{once:true});img.src=src;
 });}
async function mapTiles(plan:RunMapPlan,signal?:AbortSignal){
 const template=String(import.meta.env.VITE_RUN_MAP_TILE_URL||DEFAULT_RUN_TILE_URL).trim();
 const attribution=template===DEFAULT_RUN_TILE_URL?DEFAULT_RUN_ATTRIBUTION:String(import.meta.env.VITE_RUN_MAP_ATTRIBUTION||'').trim();
 if(!attribution)throw new Error('Для сервиса карты требуется указание источника.');
 // Each requested URL belongs to the visible card viewport. Browser/WebView HTTP cache stays enabled.
 const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)abort();signal?.addEventListener('abort',abort,{once:true});
 try{const images=new Map<string,Promise<HTMLImageElement>>();const draws=await Promise.all(plan.tiles.map(async tile=>{const url=tileUrl(template,tile);let request=images.get(url);if(!request){request=loadTile(url,controller.signal);images.set(url,request);}return {tile,image:await request};}));return {draws,attribution};}
 catch(error){controller.abort();throw error;}finally{signal?.removeEventListener('abort',abort);}
}
function font(ctx:CanvasRenderingContext2D,size:number,weight=800,family='SB Manrope'){ctx.font=`${weight} ${Math.round(size)}px "${family}",Arial`;}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,color=INK,weight=800,maxWidth?:number){font(ctx,size,weight);ctx.fillStyle=color;ctx.textAlign='left';if(maxWidth)ctx.fillText(value,x,y,maxWidth);else ctx.fillText(value,x,y);}
function brand(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,variant:string){ctx.font=`italic 900 ${size}px "SB Exo 2",Arial`;ctx.textAlign='left';ctx.fillStyle=INK;ctx.fillText('SB',x,y);const sb=ctx.measureText('SB').width;ctx.fillStyle=NEON;ctx.fillText('78',x+sb,y);ctx.fillStyle=INK;ctx.fillText(' '+variant,x+sb+ctx.measureText('78').width,y);}
function panelLine(ctx:CanvasRenderingContext2D,plan:RunMapPlan,map:Frame){
 const sx=map.w/plan.width,sy=map.h/plan.height,scale=Math.max(1,map.w/900);
 const px=(x:number)=>map.x+x*sx,py=(y:number)=>map.y+y*sy;
 const stroke=(color:string,width:number,glow=0)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowBlur=glow;ctx.shadowColor=NEON;ctx.beginPath();for(const path of plan.paths){if(path.length<2)continue;ctx.moveTo(px(path[0]!.x),py(path[0]!.y));for(const p of path.slice(1))ctx.lineTo(px(p.x),py(p.y));}ctx.stroke();ctx.shadowBlur=0;};
 stroke('#06100f',15*scale);stroke(NEON,9*scale,16*scale);stroke(NEON,7*scale);
 const startX=px(plan.start.x),startY=py(plan.start.y),finishX=px(plan.finish.x),finishY=py(plan.finish.y);
 ctx.beginPath();ctx.arc(startX,startY,11*scale,0,Math.PI*2);ctx.fillStyle='#0a1213';ctx.fill();ctx.strokeStyle=NEON;ctx.lineWidth=4*scale;ctx.stroke();
 ctx.beginPath();ctx.arc(finishX,finishY,6*scale,0,Math.PI*2);ctx.fillStyle=INK;ctx.fill();ctx.strokeStyle='#152322';ctx.lineWidth=2*scale;ctx.stroke();
}
function drawPanelLegend(ctx:CanvasRenderingContext2D,map:Frame,attribution:string,scale:number,schematic:boolean){
 const x=map.x+20*scale,y=map.y+20*scale,size=19*scale;
 ctx.fillStyle='#06100eea';const pill={x,y,w:schematic?310*scale:250*scale,h:42*scale};roundPath(ctx,pill,10*scale);ctx.fill();
 ctx.fillStyle=NEON;ctx.beginPath();ctx.arc(x+19*scale,y+21*scale,5*scale,0,Math.PI*2);ctx.fill();text(ctx,schematic?'СХЕМА GPS · НЕ КАРТА':'ФАКТИЧЕСКИЙ GPS',x+34*scale,y+27*scale,size,INK,800,pill.w-45*scale);
 const bottom=map.y+map.h-14*scale;const labelSize=19*scale;const legendWidth=205*scale;
 ctx.fillStyle='#06100eea';roundPath(ctx,{x:map.x+14*scale,y:bottom-37*scale,w:legendWidth,h:37*scale},8*scale);ctx.fill();
 ctx.beginPath();ctx.arc(map.x+30*scale,bottom-19*scale,7*scale,0,2*Math.PI);ctx.strokeStyle=NEON;ctx.lineWidth=2*scale;ctx.stroke();text(ctx,'Старт',map.x+44*scale,bottom-13*scale,labelSize,INK,700);
 ctx.beginPath();ctx.arc(map.x+115*scale,bottom-19*scale,5*scale,0,2*Math.PI);ctx.fillStyle=INK;ctx.fill();text(ctx,'Финиш',map.x+128*scale,bottom-13*scale,labelSize,INK,700);
 if(attribution){const maxWidth=map.w-legendWidth-38*scale;font(ctx,labelSize,700);const aw=Math.min(maxWidth,ctx.measureText(attribution).width+18*scale);const ax=map.x+map.w-aw-14*scale;ctx.fillStyle='#06100ef2';roundPath(ctx,{x:ax,y:bottom-37*scale,w:aw,h:37*scale},8*scale);ctx.fill();text(ctx,attribution,ax+9*scale,bottom-13*scale,labelSize,INK,700,aw-18*scale);}
}
async function paintMap(ctx:CanvasRenderingContext2D,run:PersonalRun,map:Frame,schematic:boolean,signal?:AbortSignal){
 const plan=planRunMap(run.points,map.w,map.h),scale=Math.max(1,map.w/900);checkAbort(signal);
 const loaded=schematic?null:await mapTiles(plan,signal);checkAbort(signal);
 ctx.save();roundPath(ctx,map,18*scale);ctx.clip();ctx.fillStyle='#141d20';ctx.fillRect(map.x,map.y,map.w,map.h);
 if(loaded){
  ctx.save();ctx.filter='grayscale(1) invert(1) brightness(.92) contrast(.88)';const sx=map.w/plan.width,sy=map.h/plan.height;
  for(const {tile,image} of loaded.draws)ctx.drawImage(image,map.x+tile.left*sx,map.y+tile.top*sy,TILE*sx+.5,TILE*sy+.5);ctx.restore();
  ctx.fillStyle='rgba(3,15,15,.07)';ctx.fillRect(map.x,map.y,map.w,map.h);
 }else{
  ctx.strokeStyle='#28383b';ctx.lineWidth=1.5*scale;const gap=48*scale;
  for(let x=map.x;x<map.x+map.w;x+=gap){ctx.beginPath();ctx.moveTo(x,map.y);ctx.lineTo(x,map.y+map.h);ctx.stroke();}
  for(let y=map.y;y<map.y+map.h;y+=gap){ctx.beginPath();ctx.moveTo(map.x,y);ctx.lineTo(map.x+map.w,y);ctx.stroke();}
 }
 panelLine(ctx,plan,map);drawPanelLegend(ctx,map,loaded?.attribution||'',scale,schematic);ctx.restore();roundPath(ctx,map,18*scale);ctx.strokeStyle='#3d5050';ctx.lineWidth=2*scale;ctx.stroke();
}
function metric(ctx:CanvasRenderingContext2D,label:string,value:string,x:number,y:number,width:number,scale:number){text(ctx,label,x,y,20*scale,NEON,800,width);text(ctx,value,x,y+Math.round(49*scale),41*scale,INK,900,width);}
/** Brand-first layouts with a dedicated map viewport, not a screenshot of an interactive widget. */
export async function drawRunMapCard(ctx:CanvasRenderingContext2D,run:PersonalRun,format:RunCardFormat,schematic:boolean,signal?:AbortSignal){
 const w=ctx.canvas.width,h=ctx.canvas.height,m=Math.round(w*.06),scale=w/1080,map=mapFrame(format,w,h);
 const activity=gpsActivityOf(run),variant=gpsBrand(activity),activityTitle=activity==='bike'?'ЛИЧНАЯ ВЕЛОПРОГУЛКА':'ЛИЧНАЯ ПРОБЕЖКА';
 await Promise.all([document.fonts.load('italic 900 88px "SB Exo 2"',`SB78 ${variant}`),document.fonts.load('800 36px "SB Manrope"','МАРШРУТ')]);checkAbort(signal);
 const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#14201f');bg.addColorStop(.45,'#0b1214');bg.addColorStop(1,'#080c0e');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const distance=(run.meters/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});const metrics=gpsCardMetrics(run);
 await paintMap(ctx,run,map,schematic,signal);checkAbort(signal);
 ctx.textBaseline='alphabetic';
 if(format==='landscape'){
  const left=map.x-m-35;brand(ctx,m,Math.round(h*.17),Math.round(w*.057),variant);text(ctx,activityTitle,m,Math.round(h*.235),25*scale,MUTED,800,left);
  ctx.fillStyle=NEON;ctx.fillRect(m,Math.round(h*.285),82*scale,6*scale);
  text(ctx,'ДИСТАНЦИЯ',m,Math.round(h*.365),22*scale,NEON,800,left);text(ctx,distance,m,Math.round(h*.51),96*scale,INK,900,left-65);
  const dw=Math.min(left-65,ctx.measureText(distance).width);text(ctx,'КМ',m+dw+10,Math.round(h*.51),26*scale,NEON,800,left-dw-5);
  const mw=(left-15)/2;for(let i=0;i<metrics.length;i++){const item=metrics[i]!;metric(ctx,item.label,item.value,m+(i%2)*(mw+15),Math.round(h*.615)+Math.floor(i/2)*Math.round(h*.145),mw,Math.min(scale,1.18));}
  text(ctx,new Date(run.endedAt).toLocaleDateString('ru-RU'),m,Math.round(h*.94),19*scale,MUTED,700,left);ctx.textAlign='right';font(ctx,18*scale,800);ctx.fillStyle=INK;ctx.fillText('SPORTBUDDY78',map.x+map.w,h-Math.round(h*.025));
 }else{
  const story=format==='story';brand(ctx,m,Math.round(h*(story?.073:.105)),Math.round(w*.078),variant);
  const eyebrow=activityTitle;ctx.textAlign='right';font(ctx,22*scale,800);ctx.fillStyle=MUTED;ctx.fillText(eyebrow,w-m,Math.round(h*(story?.073:.105)),w*.39);
  const statTop=map.y+map.h+(story?53:38)*scale;
  ctx.fillStyle=NEON;ctx.fillRect(m,statTop-16*scale,100*scale,6*scale);
  if(story){text(ctx,'ДИСТАНЦИЯ',m,statTop+46*scale,25*scale,NEON);text(ctx,distance,m,statTop+178*scale,139*scale,INK,900,w-m*2-90);const dw=Math.min(w-m*2-90,ctx.measureText(distance).width);text(ctx,'КМ',Math.min(w-m-48,m+dw+16),statTop+178*scale,31*scale,NEON);const y=statTop+248*scale;for(let i=0;i<metrics.length;i++){const item=metrics[i]!;metric(ctx,item.label,item.value,i%2?w*.53:m,y+Math.floor(i/2)*103*scale,w*.41,1.04*scale);}}
  else{const valueY=statTop+111*scale; text(ctx,'ДИСТАНЦИЯ',m,statTop+28*scale,21*scale,NEON);text(ctx,distance,m,valueY,85*scale,INK,900,w*.31);const dw=Math.min(w*.31,ctx.measureText(distance).width);text(ctx,'КМ',Math.min(w*.405,m+dw+10),valueY,24*scale,NEON);const startX=w*.45,col=(w-m-startX-12)/2;for(let i=0;i<metrics.length;i++){const item=metrics[i]!;metric(ctx,item.label,item.value,startX+(i%2)*(col+12),statTop+28*scale+Math.floor(i/2)*96*scale,col,.88*scale);}}
  const footer=h-Math.round(w*.039);ctx.strokeStyle='#ffffff38';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(m,footer-42*scale);ctx.lineTo(w-m,footer-42*scale);ctx.stroke();text(ctx,new Date(run.endedAt).toLocaleDateString('ru-RU'),m,footer,21*scale,MUTED,700);font(ctx,21*scale,800);ctx.fillStyle=INK;ctx.textAlign='right';ctx.fillText('SPORTBUDDY78',w-m,footer);
 }
}
