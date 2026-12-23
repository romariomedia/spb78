import {useMemo} from 'react';
import {MapContainer,Marker,ScaleControl,useMapEvents} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {CITIES,type CityId} from '../../shared/cities.js';
import {validPartnerCityPoint} from '../../shared/partner-city-point.js';
import {stageMapMarker} from '../stage/stageMapVisual';
import {StreetTileControls,StreetTileLayer,useStreetTiles} from '../stage/StageStreetTiles';
type Point={lat:number;lng:number};
function Pick({onPick}:{onPick:(p:Point)=>void}){
 useMapEvents({click:e=>onPick({lat:Number(e.latlng.lat.toFixed(6)),lng:Number(e.latlng.lng.toFixed(6))})});return null;
}
export default function PartnerLocationPicker({city,point,onPick}:{city:CityId;point:Point|null;onPick:(p:Point)=>void}){
 const streets=useStreetTiles(),center=point??CITIES[city].center;
 const icon=useMemo(()=>L.divIcon({className:'stage-map-pin stage-city-pin-places',html:stageMapMarker('places',1),iconSize:[44,44],iconAnchor:[22,22]}),[]);
 return <div className="sb-business-stack"><p className="sb-business-muted">Приблизьте карту и нажмите на вход или здание спортивного объекта. Не указывайте домашний адрес или местоположение человека.</p>
 <StreetTileControls streets={streets}/><div className="stage-map-canvas"><MapContainer center={[center.lat,center.lng]} zoom={point?15:11} minZoom={9} maxZoom={18} scrollWheelZoom={false} zoomAnimation={false} markerZoomAnimation={false} fadeAnimation={false} style={{width:'100%',height:'100%'}}><StreetTileLayer streets={streets}/><Pick onPick={onPick}/>{point&&validPartnerCityPoint(city,point)&&<Marker position={[point.lat,point.lng]} icon={icon}/>}<ScaleControl imperial={false}/></MapContainer></div></div>;
}
