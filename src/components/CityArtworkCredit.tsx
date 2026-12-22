import recoveryCredits from '../../shared/recovery-artwork-credits.json';
import credits from '../../shared/city-artwork-credits.json';
type Credit={path:string;author:string;license:string;source:string;licenseUrl:string;adaptation:string};
const byPath=new Map<string,Credit>([...Object.values(credits),...Object.values(recoveryCredits)].map(c=>[c.path,c]));
export function CityArtworkCredit({path,className=''}:{path:string;className?:string}){
 const c=byPath.get(path);if(!c)return null;
 return <small className={'sb-photo-credit '+className}>Фото: <a href={c.source} target="_blank" rel="noopener noreferrer">{c.author}</a> · <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer">{c.license}</a> · {path.includes('verified-nautilus-2013')?'архив 2013 г.':path.includes('/editorial-recovery-')?'тематический материал, не объект':'кадрирование'}</small>;
}
