import {MassageSectionView,type MassageViewProps} from './MassageSectionView';
import {loadMassage} from '../services/massage';
import {trackBusinessEvent} from '../services/businessBilling';
import type {PlaceCatalogSource} from '../services/russianPlaces';
type Props=Omit<MassageViewProps,'catalogSource'|'authoritative'>&{catalogSource?:PlaceCatalogSource};
const legacy:PlaceCatalogSource={scopeKey:'legacy',loadVenues:async()=>[],loadMassage:(_city,signal)=>loadMassage(signal),track:async(...args)=>{await trackBusinessEvent(...args);}};
export function MassageSection({catalogSource,...props}:Props={}){
 return <MassageSectionView key={(catalogSource?.scopeKey??'legacy')+':'+(props.city??'spb')} {...props} catalogSource={catalogSource??legacy} authoritative={!!catalogSource}/>;
}
