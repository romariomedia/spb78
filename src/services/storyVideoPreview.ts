/** Quick local check. The server independently validates and normalizes every upload. */
export function validateStoryVideo(duration:number,width:number,height:number):string{
 if(!Number.isFinite(duration)||duration<=0)return 'Не удалось определить длительность видео.';
 if(duration>30)return 'Видеоистория должна быть не длиннее 30 секунд.';
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2)return 'Не удалось определить размер кадра.';
 if(Math.max(width,height)>1920||width*height>1920*1080)return 'Выберите видео с разрешением не выше Full HD (1920 × 1080 или 1080 × 1920).';
 return '';
}
