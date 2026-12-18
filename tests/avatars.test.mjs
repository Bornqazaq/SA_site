process.env.AUTH_ENABLED='1';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';
import { createSeed } from '../src/seed.mjs';
import { imageType } from '../src/avatars.mjs';

const testsRoot=path.dirname(fileURLToPath(import.meta.url));
const password='local-test-password-only';
const PNG=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.alloc(64,1)]);
const JPEG=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(64,2)]);

async function fixture(){
  const dir=await mkdtemp(path.join(testsRoot,'.runtime-avatar-'));
  const server=await createApp({dataDir:dir,seed:()=>createSeed({includeTasks:true})});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const client=()=>{
    let cookie='';
    return async(route,{method='GET',data}={})=>{
      const response=await fetch(url+route,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
      const next=response.headers.get('set-cookie');if(next)cookie=next.split(';')[0];
      const buffer=Buffer.from(await response.arrayBuffer());let body;try{body=JSON.parse(buffer.toString('utf8'));}catch{body=buffer;}
      return {status:response.status,body,headers:response.headers};
    };
  };
  return {dir,client,close:async()=>{
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    const resolved=path.resolve(dir);assert.ok(resolved.startsWith(testsRoot+path.sep+'.runtime-avatar-'));
    await rm(resolved,{recursive:true,force:true});
  }};
}

test('image type comes from the file signature',()=>{
  assert.equal(imageType(PNG),'png');assert.equal(imageType(JPEG),'jpg');
  assert.equal(imageType(Buffer.from('RIFF0000WEBPVP8 ','latin1')),'webp');
  assert.equal(imageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),null);
  assert.equal(imageType(Buffer.from('GIF89a')),null);
});

test('avatar upload, type and size checks, privacy and own-only changes',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const owner=f.client(),friend=f.client(),anonymous=f.client();
  assert.equal((await owner('/api/setup',{method:'POST',data:{password}})).status,201);

  // No photo yet: the client shows the incognito default.
  let ranking=(await owner('/api/ranking')).body;
  assert.deepEqual(ranking.players.map(p=>p.avatar),[null,null]);
  assert.equal((await owner('/api/avatar/1')).status,404);

  // Only logged-in users.
  assert.equal((await anonymous('/api/avatar',{method:'PUT',data:{image:PNG.toString('base64')}})).status,401);
  assert.equal((await anonymous('/api/avatar/1')).status,401);

  // Wrong types are rejected by signature, whatever the data URL claims.
  assert.equal((await owner('/api/avatar',{method:'PUT',data:{image:'data:image/png;base64,'+Buffer.from('<svg/>').toString('base64')}})).status,415);
  assert.equal((await owner('/api/avatar',{method:'PUT',data:{image:Buffer.from('GIF89a....').toString('base64')}})).status,415);
  assert.equal((await owner('/api/avatar',{method:'PUT',data:{image:'not base64 !!'}})).status,400);
  assert.equal((await owner('/api/avatar',{method:'PUT',data:{}})).status,400);

  // Too big.
  const big=Buffer.concat([PNG,Buffer.alloc(2*1024*1024)]);
  assert.equal((await owner('/api/avatar',{method:'PUT',data:{image:big.toString('base64')}})).status,413);

  // Upload works and is served back with the detected type.
  const saved=await owner('/api/avatar',{method:'PUT',data:{image:'data:image/png;base64,'+PNG.toString('base64')}});
  assert.equal(saved.status,200);assert.equal(typeof saved.body.avatar,'number');
  let image=await owner('/api/avatar/1');
  assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');assert.ok(image.body.equals(PNG));
  // Replacing with another type keeps one file per user.
  assert.equal((await owner('/api/avatar',{method:'PUT',data:{image:JPEG.toString('base64')}})).status,200);
  assert.equal((await owner('/api/avatar/1')).headers.get('content-type'),'image/jpeg');
  assert.deepEqual(await readdir(path.join(f.dir,'avatars')),['user-1.jpg']);

  // The friend can see the owner's photo but can only change their own.
  assert.equal((await owner('/api/friend',{method:'POST',data:{username:'friend',displayName:'Друг',password}})).status,200);
  assert.equal((await friend('/api/login',{method:'POST',data:{username:'friend',password}})).status,200);
  assert.equal((await friend('/api/avatar/1')).status,200);
  assert.equal((await friend('/api/avatar/1',{method:'PUT',data:{image:PNG.toString('base64')}})).status,404);
  assert.equal((await friend('/api/avatar/1',{method:'DELETE'})).status,404);
  assert.equal((await friend('/api/avatar',{method:'PUT',data:{image:PNG.toString('base64')}})).status,200);
  assert.ok((await owner('/api/avatar/1')).body.equals(JPEG));
  assert.ok((await owner('/api/avatar/2')).body.equals(PNG));
  ranking=(await friend('/api/ranking')).body;
  assert.ok(ranking.players.every(p=>typeof p.avatar==='number'));

  // Remove deletes the owner's file only.
  assert.equal((await friend('/api/avatar',{method:'DELETE'})).status,200);
  assert.equal((await owner('/api/avatar/2')).status,404);
  assert.equal((await owner('/api/avatar/1')).status,200);
  assert.deepEqual(await readdir(path.join(f.dir,'avatars')),['user-1.jpg']);
  assert.equal((await owner('/api/avatar/3')).status,404);
});
