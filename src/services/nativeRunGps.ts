import {Capacitor,registerPlugin} from '@capacitor/core';
import type {RunPoint,GpsActivity} from '../lib/runTracking';

export type NativeRunSnapshot={exists:false}|{exists:true;runId:string;activity?:GpsActivity;state:'starting'|'recording'|'paused';reason:string;segment:number;firstAt:number;elapsedMs:number;count:number;signalWeak?:boolean;routeId?:string;courseId?:string;courseRevision?:string;points:RunPoint[]};
export type NativeRunStart={uid:string;activity?:GpsActivity;runId:string;segment:number;firstAt:number;elapsedMs:number;routeId?:string;courseId?:string;courseRevision?:string};
interface NativeRunGpsPlugin {
 capabilities():Promise<{bike:boolean}>;
 enableNotification():Promise<{granted:boolean}>;
 start(options:NativeRunStart):Promise<{accepted:boolean}>;
 snapshot(options:{uid:string;after?:number}):Promise<NativeRunSnapshot>;
 pause(options:{uid:string;runId:string;after?:number}):Promise<NativeRunSnapshot>;
 clear(options:{uid:string;runId:string}):Promise<void>;
 stopOther(options:{keepUid?:string}):Promise<void>;
}
export const nativeRunGps=registerPlugin<NativeRunGpsPlugin>('SB78RunGps');
export function androidRunGpsAvailable(){return Capacitor.getPlatform()==='android'&&Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable('SB78RunGps');}
export async function androidRunGpsSupportsBike(){if(!androidRunGpsAvailable())return false;try{return (await nativeRunGps.capabilities()).bike===true;}catch{return false;}}
export async function stopOtherNativeRuns(keepUid?:string){if(androidRunGpsAvailable())await nativeRunGps.stopOther(keepUid?{keepUid}:{});}
export function nativePauseMessage(reason:string){switch(reason){
 case 'notification_pause':return 'Запись приостановлена через уведомление Android.';
 case 'permission_or_provider':return 'GPS остановлен: проверьте точное местоположение, GPS и уведомления.';
 case 'duration_limit':return 'Достигнут предел продолжительности 24 часа. Завершите активность.';
 case 'point_limit':return 'Достигнут предел GPS-точек. Завершите и сохраните активность.';
 case 'storage_error':return 'Не удалось дописать GPS на устройство. Сохранённые точки восстановлены.';
 case 'start_failed':return 'Фоновая запись не запустилась. Можно продолжить на открытом экране.';
 case 'app_closed':case 'interrupted':case 'start_cancelled':return 'Запись была остановлена Android. Сохранённый трек можно продолжить.';
 case 'account_changed':return 'GPS остановлен при смене аккаунта.';
 default:return '';
 }}
