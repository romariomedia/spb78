import {PlacesSectionView,type PlacesSectionViewProps} from './PlacesSectionView';
import {refreshVenues,getCachedVenues} from '../services/venues';
import {trackBusinessEvent} from '../services/businessBilling';
import type {PlaceCatalogSource} from '../services/russianPlaces';
type Props=Omit<PlacesSectionViewProps,'catalogSource'|'cachedVenues'|'authoritative'>&{catalogSource?:PlaceCatalogSource};
const legacy:PlaceCatalogSource={scopeKey:'legacy',loadVenues:()=>refreshVenues(false),loadMassage:async()=>[],track:async(...args)=>{await trackBusinessEvent(...args);}};
export function PlacesSection({catalogSource,...props}:Props){
 return <PlacesSectionView key={(catalogSource?.scopeKey??'legacy')+':'+(props.city??'spb')} {...props} catalogSource={catalogSource??legacy} authoritative={!!catalogSource} cachedVenues={catalogSource?undefined:getCachedVenues}/>;
}
