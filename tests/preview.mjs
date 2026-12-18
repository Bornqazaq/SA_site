// Isolated browser QA data. This never touches the user's main data directory.
import { createApp } from '../server.mjs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeed } from '../src/seed.mjs';
const dir=path.join(path.dirname(fileURLToPath(import.meta.url)),'.runtime-duo-browser');
await mkdir(dir,{recursive:true});
const server=await createApp({dataDir:dir});
server.listen(4318,'127.0.0.1',async()=>{
  const response=await fetch('http://127.0.0.1:4318/api/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'browser-qa-only-password'})});
  if(![201,409].includes(response.status))throw new Error('QA setup failed');
  const login=await fetch('http://127.0.0.1:4318/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'browser-qa-only-password'})});
  const cookie=login.headers.get('set-cookie')?.split(';')[0];
  if(!cookie)throw new Error('QA login failed');
  const snapshot=await (await fetch('http://127.0.0.1:4318/api/state',{headers:{Cookie:cookie}})).json();
  const reset=await fetch('http://127.0.0.1:4318/api/state',{method:'PUT',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({revision:snapshot.revision,state:createSeed()})});
  if(reset.status!==200)throw new Error('QA reset failed');
  console.log('Isolated QA: http://localhost:4318');
});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));

