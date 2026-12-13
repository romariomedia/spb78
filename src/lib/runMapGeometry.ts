import type {RunPoint} from './runTracking';
import {MAX_RUN_GAP_MS} from '../../shared/run-limits.js';

const TILE=256,MAX_VIEW=640,MAX_ZOOM=19,MAX_LAT=85.05112878;
export type MapXY={x:number;y:number};
export type RunMapTile={z:number;x:number;y:number;left:number;top:number};
export type RunMapPlan={width:number;height:number;zoom:number;tiles:RunMapTile[];paths:MapXY[][];start:MapXY;finish:MapXY};
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const wrap=(v:number,mod:number)=>((v%mod)+mod)%mod;
function valid(p:RunPoint){return p&&[p.lat,p.lng,p.at,p.accuracy].every(Number.isFinite)&&p.at>0&&p.accuracy>=0&&p.accuracy<=35&&Math.abs(p.lat)<=MAX_LAT&&Math.abs(p.lng)<=180&&(p.segment===undefined||(Number.isInteger(p.segment)&&p.segment>=0));}
/** Web Mercator in world units. Longitude is unwrapped along the recorded sequence. */
function mercator(lat:number,lng:number):MapXY{const sin=Math.sin(lat*Math.PI/180);return {x:(lng+180)/360,y:clamp(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI),0,1)};}
function routePaths(points:readonly RunPoint[]):MapXY[][]{
 const paths:MapXY[][]=[];let path:MapXY[]|undefined,previous:RunPoint|undefined,lastUnwrapped:number|undefined,lastAt=0;
 for(const point of points){
  if(!valid(point)||point.at<=lastAt){previous=undefined;path=undefined;continue;}
  lastAt=point.at;
  let lng=point.lng;if(lastUnwrapped!==undefined)lng=lastUnwrapped+wrap(lng-lastUnwrapped+180,360)-180;
  const xy=mercator(point.lat,lng);
  if(!previous||!path||(point.segment??0)!==(previous.segment??0)||point.at-previous.at>MAX_RUN_GAP_MS){path=[];paths.push(path);}
  path.push(xy);previous=point;lastUnwrapped=lng;
 }
 return paths;
}
export function hasDrawableRunTrack(points:readonly RunPoint[]):boolean{
 return routePaths(points).some(line=>line.length>1&&line.some((p,i)=>i>0&&(p.x!==line[i-1]!.x||p.y!==line[i-1]!.y)));
}
/** Fit one viewport, with a strict maximum of sixteen 256px tiles; no adjacent zoom prefetch. */
export function planRunMap(points:readonly RunPoint[],width:number,height:number):RunMapPlan{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<100||height<100)throw new Error('Недопустимый размер карты');
 const paths=routePaths(points);if(!paths.some(line=>line.length>1&&line.some((p,i)=>i>0&&(p.x!==line[i-1]!.x||p.y!==line[i-1]!.y))))throw new Error('Недостаточно GPS-точек для изображения маршрута.');
 const all=paths.flat();let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const p of all){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
 const logicalScale=Math.min(1,MAX_VIEW/Math.max(width,height)),w=Math.round(width*logicalScale),h=Math.round(height*logicalScale);
 const pad=Math.min(w,h)*.13,spanX=Math.max(maxX-minX,1e-10),spanY=Math.max(maxY-minY,1e-10);
 const target=Math.min((w-2*pad)/(TILE*spanX),(h-2*pad)/(TILE*spanY));
 if(target<1)throw new Error('Точки маршрута охватывают слишком большую область для одной карты.');
 const zoom=clamp(Math.floor(Math.log2(target)),0,MAX_ZOOM),count=2**zoom,world=TILE*count;
 const left=(minX+maxX)/2*world-w/2;
 const top=world<h?(world-h)/2:clamp((minY+maxY)/2*world-h/2,0,world-h);
 const project=(p:MapXY)=>({x:p.x*world-left,y:p.y*world-top});
 const tiles:RunMapTile[]=[];
 for(let y=Math.max(0,Math.floor(top/TILE));y<=Math.min(count-1,Math.ceil((top+h)/TILE)-1);y++){
  for(let x=Math.floor(left/TILE);x<=Math.ceil((left+w)/TILE)-1;x++)tiles.push({z:zoom,x:wrap(x,count),y,left:x*TILE-left,top:y*TILE-top});
 }
 if(tiles.length>16)throw new Error('Слишком большая область карты. Выберите схему GPS.');
 const first=all[0]!,last=all.at(-1)!;
 return {width:w,height:h,zoom,tiles,paths:paths.map(line=>line.map(project)),start:project(first),finish:project(last)};
}
export const DEFAULT_RUN_TILE_URL='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const DEFAULT_RUN_ATTRIBUTION='© OpenStreetMap contributors · openstreetmap.org/copyright';
export function tileUrl(template:string,tile:Pick<RunMapTile,'z'|'x'|'y'>):string{
 if(!template.startsWith('https://')||!['{z}','{x}','{y}'].every(p=>template.includes(p)))throw new Error('Сервис карты не настроен.');
 return template.replace(/\{z\}/g,String(tile.z)).replace(/\{x\}/g,String(tile.x)).replace(/\{y\}/g,String(tile.y));
}
