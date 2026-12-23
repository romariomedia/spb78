import {Capacitor} from '@capacitor/core';
import {CloudDownload,ChevronRight,Smartphone} from 'lucide-react';

// The VPS owns this stable public path. Deploy a verified, signed APK before
// installing a new web build; no version number is baked into the client.
const apkPath='/downloads/sportbuddy78.apk';
export function WebAndroidDownload({variant='entry'}:{variant?:'entry'|'profile'}){
 if(import.meta.env.MODE!=='migrated-production'||Capacitor.isNativePlatform())return null;
 if(variant==='profile')return <a className="stage-profile-feature sb-web-app-link" href={apkPath} download="sportbuddy78.apk">
  <span className="stage-profile-feature-icon"><Smartphone size={25} aria-hidden="true"/></span>
  <span><strong>Скачать приложение</strong><small>Android · официальная версия SportBuddy78</small></span><ChevronRight size={20} aria-hidden="true"/>
 </a>;
 return <a className="sb-web-app-download" href={apkPath} download="sportbuddy78.apk">
  <span className="sb-web-app-icon"><Smartphone size={24} aria-hidden="true"/></span>
  <span className="sb-web-app-text"><strong>Скачать приложение</strong><small>SportBuddy78 для Android · APK</small></span>
  <CloudDownload size={22} aria-hidden="true"/>
 </a>;
}
