process.env.AUTH_ENABLED='1';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';
import { createSeed } from '../src/seed.mjs';

const testsRoot=path.dirname(fileURLToPath(import.meta.url));
const password='local-test-password-only';
async function fixture(){
  const dir=await mkdtemp(path.join(testsRoot,'.runtime-api-'));
  let server,url,cookie='';
  const start=async()=>{
    server=await createApp({dataDir:dir,seed:()=>createSeed({includeTasks:true})});server.listen(0,'127.0.0.1');await once(server,'listening');
    url='http://127.0.0.1:'+server.address().port;
  };
  const stop=()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  await start();
  return {
    request:async(route,{method='GET',data,authenticated=true,headers={}}={})=>{
      if(headers.Host||headers['Sec-Fetch-Mode'])return new Promise((resolve,reject)=>{
        const req=http.request(url+route,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(authenticated&&cookie?{Cookie:cookie}:{}),...headers}},res=>{
          const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>{
            const text=Buffer.concat(chunks).toString('utf8');let body;try{body=JSON.parse(text);}catch{body=text;}
            resolve({status:res.statusCode,body});
          });
        });req.on('error',reject);req.end(data?JSON.stringify(data):undefined);
      });
      const response=await fetch(url+route,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(authenticated&&cookie?{Cookie:cookie}:{}),...headers},body:data?JSON.stringify(data):undefined});
      const next=response.headers.get('set-cookie');if(next)cookie=next.split(';')[0];
      const text=await response.text();let body;try{body=JSON.parse(text);}catch{body=text;}
      return {status:response.status,body,headers:response.headers};
    },
    restart:async()=>{await stop();await start();},
    close:async()=>{
      await stop();
      const resolved=path.resolve(dir);
      assert.ok(resolved.startsWith(testsRoot+path.sep+'.runtime-api-'));
      await rm(resolved,{recursive:true,force:true});
    }
  };
}
test('password access, persistent CRUD, conflict checks, backup roundtrip and server restart',async t=>{
  const f=await fixture();t.after(()=>f.close());
  assert.equal((await f.request('/api/state')).status,401);
  assert.equal((await f.request('/api/export')).status,401);
  assert.deepEqual((await f.request('/api/auth')).body,{configured:false,authenticated:false,user:null,authEnabled:true});
  assert.equal((await f.request('/api/setup',{method:'POST',data:{password:'short'}})).status,400);
  const setup=await f.request('/api/setup',{method:'POST',data:{password}});
  assert.equal(setup.status,201);assert.match(setup.headers.get('set-cookie'),/HttpOnly/);assert.match(setup.headers.get('set-cookie'),/SameSite=Strict/);
  assert.equal((await f.request('/api/setup',{method:'POST',data:{password}})).status,409);
  assert.equal((await f.request('/api/login',{method:'POST',data:{password:'wrong'},authenticated:false})).status,401);
  assert.equal((await f.request('/api/login',{method:'POST',data:{password},authenticated:false})).status,200);
  let snapshot=(await f.request('/api/state')).body;
  snapshot.state.tasks[0].status='Completed';snapshot.state.tasks[0].completedAt=new Date().toISOString();
  snapshot.state.courses[0].progress=100;
  snapshot.state.topics[0].notes='Настоящая заметка · Қазақша · Türkçe';
  const saved=await f.request('/api/state',{method:'PUT',data:snapshot});assert.equal(saved.status,200);
  assert.equal(saved.body.revision,snapshot.revision+1);
  assert.equal((await f.request('/api/state',{method:'PUT',data:snapshot})).status,409);
  assert.deepEqual((await f.request('/api/state')).body,saved.body);
  snapshot=saved.body;
  const invalid=structuredClone(snapshot);invalid.state.dependencies.push({from:'react',to:'html'});
  assert.equal((await f.request('/api/state',{method:'PUT',data:invalid})).status,400);
  assert.equal((await f.request('/api/state')).body.revision,snapshot.revision);
  const backup=(await f.request('/api/export')).body;
  assert.equal(backup.format,'master-roadmap');assert.equal(backup.state.tasks[0].status,'Completed');
  assert.equal(backup.state.courses[0].progress,100);
  assert.equal('credentials' in backup,false);assert.equal('sessions' in backup,false);
  snapshot.state.topics[0].notes='Changed after export';
  snapshot=(await f.request('/api/state',{method:'PUT',data:snapshot})).body;
  assert.equal((await f.request('/api/import',{method:'POST',data:{revision:snapshot.revision,backup:{format:'bad'}}})).status,400);
  const restored=await f.request('/api/import',{method:'POST',data:{revision:snapshot.revision,backup}});
  assert.equal(restored.status,200);assert.deepEqual(restored.body.state,backup.state);
  await f.restart();
  assert.equal((await f.request('/api/auth')).body.authenticated,true);
  assert.deepEqual((await f.request('/api/state')).body.state,backup.state);
  assert.equal((await f.request('/api/state',{method:'PUT',data:restored.body,headers:{Origin:'https://other.example'}})).status,403);
  assert.equal((await f.request('/api/state',{headers:{Host:'hostile.example'}})).status,403);
  assert.equal((await f.request('/data/roadmap.sqlite')).status,404);
  assert.equal((await f.request('/api/logout',{method:'POST',data:{}})).status,200);
  assert.equal((await f.request('/api/state')).status,401);
});
test('a password change revokes older sessions and requires the current password',async t=>{
  const f=await fixture();t.after(()=>f.close());
  await f.request('/api/setup',{method:'POST',data:{password}});
  const login=await f.request('/api/login',{method:'POST',data:{password}});
  const previous=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await f.request('/api/password',{method:'POST',data:{currentPassword:'wrong',password:'new-test-password'}})).status,401);
  assert.equal((await f.request('/api/password',{method:'POST',data:{currentPassword:password,password:'new-test-password'}})).status,200);
  assert.equal((await f.request('/api/state',{headers:{Cookie:previous}})).status,401);
  assert.equal((await f.request('/api/login',{method:'POST',data:{password},authenticated:false})).status,401);
  assert.equal((await f.request('/api/login',{method:'POST',data:{password:'new-test-password'},authenticated:false})).status,200);
});
test('topic/task/link/practice CRUD preserves planning fields and rejects orphaned deletion',async t=>{
  const f=await fixture();t.after(()=>f.close());
  await f.request('/api/setup',{method:'POST',data:{password}});
  let snapshot=(await f.request('/api/state')).body;
  snapshot.state.topics.push({id:'custom',title:'Own skill',description:'A real editable topic',areas:['web','mobile'],icon:'code',x:350,y:450,order:80,status:'Not started',notes:'Заметки <img src=x onerror=alert(1)>',repo:'https://github.com/example/project',resources:[{title:'Docs',url:'https://developer.mozilla.org/'}]});
  snapshot.state.tasks.push({id:'custom-task',topicId:'custom',title:'Practice this',status:'In progress',priority:'high',estimate:45,plannedDate:'2026-11-25',dueDate:'2026-11-27',completedAt:null,order:3});
  snapshot.state.dependencies.push({from:'html',to:'custom'});
  snapshot.state.logs.push({id:'custom-log',topicId:'custom',date:'2026-11-25',minutes:45,type:'independent',note:'Built something myself'});
  const created=await f.request('/api/state',{method:'PUT',data:snapshot});assert.equal(created.status,200);
  snapshot=created.body;
  const task=snapshot.state.tasks.find(t=>t.id==='custom-task');
  assert.equal(task.plannedDate,'2026-11-25');assert.equal(task.estimate,45);
  snapshot.state.topics.find(t=>t.id==='custom').x=580;snapshot.state.tasks.find(t=>t.id==='custom-task').title='Edited task';
  snapshot=(await f.request('/api/state',{method:'PUT',data:snapshot})).body;
  assert.equal((await f.request('/api/state')).body.state.topics.find(t=>t.id==='custom').x,580);
  const exported=(await f.request('/api/export')).body;
  assert.deepEqual(exported.state,snapshot.state);
  const orphan=structuredClone(snapshot);orphan.state.topics=orphan.state.topics.filter(t=>t.id!=='custom');
  assert.equal((await f.request('/api/state',{method:'PUT',data:orphan})).status,400);
  snapshot.state.topics=snapshot.state.topics.filter(t=>t.id!=='custom');
  snapshot.state.tasks=snapshot.state.tasks.filter(t=>t.id!=='custom-task');
  snapshot.state.dependencies=snapshot.state.dependencies.filter(d=>d.to!=='custom');
  snapshot.state.logs.find(l=>l.id==='custom-log').topicId='';
  const deleted=await f.request('/api/state',{method:'PUT',data:snapshot});
  assert.equal(deleted.status,200);
  assert.equal(deleted.body.state.logs.find(l=>l.id==='custom-log').minutes,45);
});
test('document navigation is allowed while private data and cross-site writes stay protected',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const headers={'Sec-Fetch-Site':'cross-site','Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document'};
  assert.equal((await f.request('/',{headers,authenticated:false})).status,200);
  assert.equal((await f.request('/api/state',{headers,authenticated:false})).status,401);
  assert.equal((await f.request('/api/setup',{method:'POST',data:{password},headers})).status,403);
  assert.equal((await f.request('/api/setup',{method:'POST',data:{password}})).status,201);
  assert.equal((await f.request('/api/logout',{method:'POST',data:{},headers})).status,403);
  assert.equal((await f.request('/api/auth')).body.authenticated,true);
});
test('login throttles repeated wrong passwords',async t=>{
  const f=await fixture();t.after(()=>f.close());
  await f.request('/api/setup',{method:'POST',data:{password}});
  for(let i=0;i<10;i++)assert.equal((await f.request('/api/login',{method:'POST',data:{password:'incorrect'},authenticated:false})).status,401);
  assert.equal((await f.request('/api/login',{method:'POST',data:{password},authenticated:false})).status,429);
});

