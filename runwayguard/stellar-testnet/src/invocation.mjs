// Encodes InvokeContractArgs only. No envelope, signature, fee or transaction source.
import {Buffer as B} from 'node:buffer';
const cat=(...x)=>B.concat(x),u=x=>{let b=B.alloc(4);b.writeUInt32BE(x);return b},str=s=>{const b=B.from(s);return cat(u(b.length),b,B.alloc((4-b.length%4)%4))};
function address(s){if(typeof s!=='string'||!/^[GC][A-Z2-7]{55}$/.test(s))throw Error('public G/C address only');
 let bytes=[],acc=0,bits=0;for(const c of s){acc=(acc<<5)|'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c);bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>bits)&255)}}
 let raw=B.from(bytes),crc=0;for(const c of raw.subarray(0,-2)){crc^=c<<8;for(let j=0;j<8;j++)crc=(crc&0x8000?(crc<<1)^0x1021:crc<<1)&65535}if(crc!==raw.readUInt16LE(33))throw Error('address checksum');
 if(raw[0]===16)return cat(u(1),raw.subarray(1,33));if(raw[0]===48)return cat(u(0),u(0),raw.subarray(1,33));throw Error('address kind');
}
const addr=s=>cat(u(18),address(s)),i=n=>{if(typeof n!=='bigint'||n<0n||n>=1n<<127n)throw Error('nonnegative i128');let b=B.alloc(16);b.writeBigUInt64BE(n>>64n);b.writeBigUInt64BE(n&((1n<<64n)-1n),8);return cat(u(10),b)},vec=(...x)=>cat(u(16),u(1),u(x.length),...x);
function call(c,f,args){if(!c.startsWith('C'))throw Error('contract required');return cat(address(c),str(f),u(args.length),...args).toString('base64')}
export const depositArgs=(v,from,a)=>call(v,'deposit',[vec(i(a)),vec(i(a)),addr(from),cat(u(0),u(1))]);
export const withdrawArgs=(v,from,s,m)=>call(v,'withdraw',[i(s),vec(i(m)),addr(from)]);
export const quoteArgs=(v,s)=>call(v,'get_asset_amounts_per_shares',[i(s)]);

