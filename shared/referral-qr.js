// Narrow QR Model 2 encoder for ASCII referral URLs; version 4, level L,
 // byte mode (80 data + 20 Reed-Solomon codewords, one block).
 // No remote image endpoint or third-party tracking. Fixed version limits input.
const SIZE=33,DATA=80,ECC=20;
const multiply=(a,b)=>{let p=0;while(b){if(b&1)p^=a;b>>>=1;a<<=1;if(a&256)a^=0x11d;}return p;};
function ecc(data){
 let generator=[1],root=1;
 for(let i=0;i<ECC;i++){const next=Array(generator.length+1).fill(0);for(let j=0;j<generator.length;j++){next[j]^=generator[j];next[j+1]^=multiply(generator[j],root);}generator=next;root=multiply(root,2);}
 const remainder=[...data,...Array(ECC).fill(0)];
 for(let i=0;i<data.length;i++){const factor=remainder[i];if(factor)for(let j=0;j<generator.length;j++)remainder[i+j]^=multiply(generator[j],factor);}
 return remainder.slice(data.length);
}
function payload(value){
 if(typeof value!=='string'||value.length===0||value.length>78||!/^[\x20-\x7e]+$/.test(value))throw Error('QR_REFERRAL_PAYLOAD_INVALID');
 const bits=[],append=(num,len)=>{for(let i=len-1;i>=0;i--)bits.push((num>>>i)&1);};
 append(4,4);append(value.length,8);for(const char of value)append(char.charCodeAt(0),8);
 append(0,Math.min(4,DATA*8-bits.length));while(bits.length%8)bits.push(0);
 const bytes=[];for(let i=0;i<bits.length;i+=8)bytes.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 for(let i=0;bytes.length<DATA;i++)bytes.push(i%2===0?0xec:0x11);
 return [...bytes,...ecc(bytes)];
}
const masks=[(x,y)=>(x+y)%2===0,(_x,y)=>y%2===0,(x,_y)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
function matrix(bytes,mask){
 const grid=Array.from({length:SIZE},()=>Array(SIZE).fill(null));
 function set(x,y,v){if(x>=0&&y>=0&&x<SIZE&&y<SIZE)grid[y][x]=Boolean(v);}
 for(const [x,y] of [[0,0],[SIZE-7,0],[0,SIZE-7]])for(let dy=-1;dy<=7;dy++)for(let dx=-1;dx<=7;dx++){
  const inSquare=dx>=0&&dx<=6&&dy>=0&&dy<=6;
  set(x+dx,y+dy,inSquare&&(dx===0||dx===6||dy===0||dy===6||dx>=2&&dx<=4&&dy>=2&&dy<=4));
 }
 for(let i=8;i<SIZE-8;i++){set(i,6,i%2===0);set(6,i,i%2===0);}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(26+dx,26+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 const formatData=(1<<3)|mask;let rem=formatData;
 for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);
 const fmt=((formatData<<10)|rem)^0x5412,bit=i=>(fmt>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,bit(i));
 set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
 for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(SIZE-1-i,8,bit(i));
 for(let i=8;i<15;i++)set(8,SIZE-15+i,bit(i));
 set(8,SIZE-8,true);
 let pos=0,up=true;
 for(let x=SIZE-1;x>=1;x-=2){if(x===6)x=5;for(let i=0;i<SIZE;i++){const y=up?SIZE-1-i:i;for(let dx=0;dx<2;dx++){
  const cx=x-dx;if(grid[y][cx]!==null)continue;const b=pos<bytes.length*8?(bytes[pos>>>3]>>>(7-(pos&7)))&1:0;set(cx,y,Boolean(b)!==masks[mask](cx,y));pos++;
 }}up=!up;}
 if(pos!==807||grid.some(row=>row.some(v=>v===null)))throw Error('QR_LAYOUT_INVALID');
 return grid;
}
function penalty(grid){
 let score=0,dark=0;
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  if(grid[y][x])dark++;if(x+1<SIZE&&y+1<SIZE&&grid[y][x]===grid[y][x+1]&&grid[y][x]===grid[y+1][x]&&grid[y][x]===grid[y+1][x+1])score+=3;
 }
 for(let a=0;a<2;a++)for(let i=0;i<SIZE;i++){
  const line=Array.from({length:SIZE},(_,j)=>a===0?grid[i][j]:grid[j][i]);let run=1;
  for(let j=1;j<=SIZE;j++){if(j<SIZE&&line[j]===line[j-1])run++;else{if(run>=5)score+=run-2;run=1;}}
  const bits=line.map(v=>v?'1':'0').join('');for(let j=0;j<=SIZE-11;j++){const pattern=bits.slice(j,j+11);if(pattern==='10111010000'||pattern==='00001011101')score+=40;}
 }
 score+=Math.floor(Math.abs(dark*100/(SIZE*SIZE)-50)/5)*10;return score;
}
/** Pass a fixed mask only for deterministic standards/reference tests. */
export function referralQrMatrix(link,mask){
 const bytes=payload(link);
 if(mask!==undefined){if(!Number.isInteger(mask)||mask<0||mask>7)throw Error('QR_MASK_INVALID');return matrix(bytes,mask);}
 let best=null,score=Infinity;for(let m=0;m<8;m++){const candidate=matrix(bytes,m),n=penalty(candidate);if(n<score){score=n;best=candidate;}}
 return best;
}
