import {FeedComposerView,type FeedComposition} from './FeedComposerView';
import {uploadMediaAsset} from '../services/mediaStorage';
export type {FeedComposition} from './FeedComposerView';
export function FeedComposer(props:{name:string;avatar?:string;sports:string[];onClose:()=>void;onPublish:(post:FeedComposition)=>Promise<void>}){
 return <FeedComposerView {...props} upload={async(file,mediaType,signal,onProgress)=>(await uploadMediaAsset(file,{folder:`sportbuddy/feed/${mediaType}`,resourceType:mediaType,tags:['feed'],signal,onProgress})).secureUrl}/>;
}
