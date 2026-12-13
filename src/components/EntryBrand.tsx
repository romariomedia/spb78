export function EntryBrand({guest=false}:{guest?:boolean}){
 return <div className="sb-entry-brand">
  <img src="/sportbuddy78-logo.png.png" alt="" width={48} height={48} draggable={false}/>
  <div><p className="sb-elite-wordmark">SPORTBUDDY<span>78</span></p><small>{guest?'Экосистема · Гость':'Спортивная экосистема'}</small></div>
 </div>;
}
