import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const exactUrl='https://unpkg.com/@stellar/stellar-sdk@14.3.0/dist/stellar-sdk.min.js';
const expected='Z+gi8ZTUNXhzFvx/FwJYYmCYu0ho6kl6Xi/OYqNIIuTlzl4mQkQxFoHeWBJCx7rU';
const r=await fetch(exactUrl,{redirect:'error',signal:AbortSignal.timeout(20000)});
if(!r.ok)throw new Error('Official SDK HTTP '+r.status);
const bytes=Buffer.from(await r.arrayBuffer());
if(createHash('sha384').update(bytes).digest('base64')!==expected)throw new Error('SDK integrity mismatch');
const p=await mkdtemp(join(tmpdir(),'swapproof-ci-')),f=join(p,'stellar-sdk.cjs');
try{
  await writeFile(f,bytes,{flag:'wx'});
  const child=spawnSync(process.execPath,['--test','wallet.test.js'],{cwd:dirname(fileURLToPath(import.meta.url)),env:{...process.env,SWAPPROOF_SDK_BUNDLE:f},stdio:'inherit'});
  if(child.error)throw child.error;
  if(child.status!==0)process.exitCode=child.status??1;
}finally{try{await unlink(f)}catch{};await rmdir(p)}
