import {CityHubView,type CityHubViewProps} from './CityHubView';
import {loadCityIndex} from '../services/citySearch';
import {getCachedVenues,refreshVenues} from '../services/venues';
type Props=Omit<CityHubViewProps,'loadIndex'|'loadVenues'|'cachedVenues'>&Partial<Pick<CityHubViewProps,'loadIndex'|'loadVenues'|'cachedVenues'>>;
export function CityHub({loadIndex=loadCityIndex,loadVenues=refreshVenues,cachedVenues=getCachedVenues,...props}:Props){
 return <CityHubView {...props} loadIndex={loadIndex} loadVenues={loadVenues} cachedVenues={cachedVenues}/>;
}
