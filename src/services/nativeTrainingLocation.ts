import {Capacitor,registerPlugin} from '@capacitor/core';
import {parseTrainingAppAttestation,type TrainingLocationEvidence,type TrainingAppAttestation,type TrainingCheckinChallenge} from './russianTrainings';
interface NativeTrainingLocationPlugin {
 getFix(input:{requestId:string;attest?:boolean;trainingId?:string;challenge?:string}):Promise<unknown>;
 cancel(input:{requestId:string}):Promise<void>;
}
const plugin=registerPlugin<NativeTrainingLocationPlugin>('SB78TrainingLocation');
export function androidTrainingLocationAvailable(){return Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('SB78TrainingLocation');}
type Fix={lat:number;lng:number;evidence:TrainingLocationEvidence;attestation?:TrainingAppAttestation};
function parseFix(value:unknown,requestId:string,required:boolean):Fix{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Не удалось проверить ответ геолокации Android.');
 const v=value as Record<string,unknown>,{lat,lng,accuracyMeters,ageMs,mocked}=v;
 if(v.requestId!==requestId||typeof lat!=='number'||!Number.isFinite(lat)||Math.abs(lat)>90||typeof lng!=='number'||!Number.isFinite(lng)||Math.abs(lng)>180||typeof accuracyMeters!=='number'||!Number.isFinite(accuracyMeters)||accuracyMeters<0.01||accuracyMeters>100||typeof ageMs!=='number'||!Number.isSafeInteger(ageMs)||ageMs<0||ageMs>10000||typeof mocked!=='boolean')throw Error('Не удалось проверить свежую точную геолокацию Android.');
 const attestation=v.attestation===undefined?undefined:parseTrainingAppAttestation(v.attestation);
 if(required&&!attestation)throw Error('Не удалось подтвердить подлинность приложения. Обратитесь в поддержку.');
 return {lat,lng,evidence:{source:'android_native',mocked,accuracyMeters,ageMs},...(attestation?{attestation}:{})};
}
export function nativeTrainingLocation(signal:AbortSignal,trainingId?:string,proof?:TrainingCheckinChallenge):Promise<Fix>{
 if(!androidTrainingLocationAvailable())return Promise.reject(Error('Проверка геолокации Android недоступна.'));
 if(signal.aborted)return Promise.reject(new DOMException('Запрос отменён','AbortError'));
 const requestId=crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  const abort=()=>{void plugin.cancel({requestId}).catch(()=>{});reject(new DOMException('Запрос отменён','AbortError'));};
  signal.addEventListener('abort',abort,{once:true});
  plugin.getFix({requestId,...(proof?.appProofRequired?{attest:true,trainingId,challenge:proof.challenge}:{})}).then(value=>{if(!signal.aborted)resolve(parseFix(value,requestId,proof?.appProofRequired===true));}).catch(e=>{if(!signal.aborted)reject(e instanceof Error?e:Error(typeof e?.message==='string'?e.message:'Не удалось определить местоположение Android.'));}).finally(()=>signal.removeEventListener('abort',abort));
 });
}
