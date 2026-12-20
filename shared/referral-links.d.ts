import type {AppPlugin} from '@capacitor/app';
export const PUBLIC_REFERRAL_ORIGIN:'https://sportbuddy78.pro';
export const REFERRAL_PATH:'/invite';
export type ReferralLinkScope='public'|'private-web'|'private-native';
export type ReferralShareScope='public-web'|'public-native'|'private-web'|'private-native';
export type ReferralLinkMode='none'|'private'|'public';
export interface ReferralLinkOptions{scope:ReferralLinkScope;legacyRoot?:boolean}
export function referralLink(code:string,origin:string):string|null;
export function parseReferralLink(value:unknown,options?:ReferralLinkOptions):string|null;
export function shareReferralLink(code:string,linkMode:ReferralLinkMode,options:{scope:ReferralShareScope;origin:string}):string|null;
export interface ReferralInbox{
 getSnapshot():string|null;
 subscribe(listener:()=>void):()=>void;
 offer(url:unknown,options:ReferralLinkOptions):boolean;
 offerLaunch(url:unknown,options:ReferralLinkOptions):boolean;
 onSignedIn():void;
}
export function createReferralInbox(options?:{isSignedIn?:()=>boolean}):ReferralInbox;
export function bindReferralNativeLinks(options:{bridge:Pick<AppPlugin,'addListener'|'getLaunchUrl'>;inbox:ReferralInbox;scope:ReferralLinkScope}):Promise<{remove():Promise<void>}>;
