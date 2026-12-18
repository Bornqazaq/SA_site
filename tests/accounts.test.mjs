process.env.AUTH_ENABLED='1';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { scryptSync,createHash } from 'node:crypto';
import { createApp } from '../server.mjs';
import { createSeed } from '../src/seed.mjs';
import { readdir } from 'node:fs/promises';
import { levelFor,treeRating,skillPoints,competitionDay,weekStart,RULES } from '../public/rating.js';
import { validateState } from '../public/core.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const ownerPassword='owner-local-test-password',friendPassword='friend-local-test-password';
async function fixture(before){
  const dir=await mkdtemp(path.join(root,'.runtime-duo-'));if(before)await before(dir);
  const server=await createApp({dataDir:dir});server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const client=()=>({cookie:''});
  const request=async(who,route,method='GET',data)=>{
    const response=await fetch(origin+route,{method,headers:{...(who.cookie?{Cookie:who.cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
    const cookie=response.headers.get('set-cookie');if(cookie)who.cookie=cookie.split(';')[0];
    return {status:response.status,body:await response.json()};
  };
  return {dir,client,request,close:async()=>{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});assert.ok(path.resolve(dir).startsWith(root+path.sep+'.runtime-duo-'));await rm(dir,{recursive:true,force:true});}};
}
test('rating boundaries, zero start, timezone and migration to a top-down tree',()=>{
  const s=createSeed();assert.equal(treeRating(s,'stack').score,0);assert.equal(treeRating(s,'stack').level,1);
  for(const [score,level] of [[0,1],[500,1],[501,2],[750,2],[751,3],[900,3],[901,4],[1051,5],[1201,6],[1351,7],[1531,8],[1751,9],[2000,9],[2001,10],[100000,10]])assert.equal(levelFor(score).level,level);
  assert.equal(levelFor(2001).next,null);assert.equal(levelFor(500).remaining,1);
  assert.equal(competitionDay('2026-11-25T20:01:00Z'),'2026-11-26');assert.equal(weekStart('2026-11-26'),'2026-11-23');
  assert.deepEqual(validateState(s),s);
  for(const edge of s.dependencies){const a=s.topics.find(t=>t.id===edge.from),b=s.topics.find(t=>t.id===edge.to);assert.ok(a.y<b.y,edge.from+' must precede '+edge.to);}
  const x=s.topics[0].x;s.topics[0].x+=20;assert.equal(validateState(s).topics[0].x,x+20);
});
test('two closed accounts, expiring single-use invites, independent data and session isolation',async t=>{
  const f=await fixture();t.after(()=>f.close());const owner=f.client(),friend=f.client(),stranger=f.client();
  assert.equal((await f.request(stranger,'/api/ranking')).status,401);
  assert.equal((await f.request(owner,'/api/setup','POST',{password:ownerPassword})).status,201);
  assert.equal((await f.request(stranger,'/api/setup','POST',{password:friendPassword})).status,409);
  assert.equal((await f.request(stranger,'/api/invite','POST',{username:'friend',displayName:'Друг'})).status,401);
  assert.equal((await f.request(owner,'/api/register','POST',{username:'third',password:friendPassword})).status,404);
  assert.equal((await f.request(owner,'/api/invite','POST',{username:'nurbek',displayName:'Друг'})).status,409);
  const first=await f.request(owner,'/api/invite','POST',{username:'teammate',displayName:'Товарищ'});assert.equal(first.status,201);
  const db=new DatabaseSync(path.join(f.dir,'roadmap.sqlite'));db.prepare('UPDATE account_invites SET expires=?').run(Date.now()-1);db.close();
  assert.equal((await f.request(friend,'/api/invite/inspect','POST',{token:first.body.token})).status,400);
  const next=await f.request(owner,'/api/invite','POST',{username:'teammate',displayName:'Товарищ'});assert.equal(next.status,201);
  assert.equal((await f.request(friend,'/api/invite/inspect','POST',{token:first.body.token})).status,400);
  const inspection=await f.request(friend,'/api/invite/inspect','POST',{token:next.body.token});assert.equal(inspection.body.user.username,'teammate');assert.equal('hash' in inspection.body.user,false);
  assert.equal((await f.request(friend,'/api/activate','POST',{token:next.body.token,password:'short'})).status,400);
  assert.equal((await f.request(friend,'/api/activate','POST',{token:next.body.token,password:friendPassword})).status,200);
  assert.equal((await f.request(stranger,'/api/activate','POST',{token:next.body.token,password:friendPassword})).status,400);
  assert.equal((await f.request(friend,'/api/invite','POST',{username:'third',displayName:'Третий'})).status,403);
  assert.equal((await f.request(owner,'/api/invite','POST',{username:'third',displayName:'Третий'})).status,409);
  let mine=(await f.request(owner,'/api/state')).body;
  mine.state.topics[0].notes='PRIVATE_OWNER_NOTE';mine.state.topics[0].repo='https://github.com/private/project';
  mine=(await f.request(owner,'/api/state','PUT',mine)).body;
  const theirs=(await f.request(friend,'/api/state?userId=1')).body;
  assert.equal(theirs.userId,2);assert.equal(theirs.state.topics[0].notes,'');assert.equal(theirs.state.courses.length,0);
  assert.equal((await f.request(friend,'/api/state','PUT',{...mine,userId:1})).status,409);
  assert.equal(JSON.stringify((await f.request(friend,'/api/export')).body).includes('PRIVATE_OWNER_NOTE'),false);
  assert.equal(JSON.stringify((await f.request(friend,'/api/ranking')).body).includes('PRIVATE_OWNER_NOTE'),false);
  assert.equal(JSON.stringify((await f.request(friend,'/api/ranking')).body).includes('/private/project'),false);
  const oldCookie=friend.cookie;
  assert.equal((await f.request(friend,'/api/password','POST',{currentPassword:friendPassword,password:'changed-friend-password'})).status,200);
  const oldFriend={cookie:oldCookie};assert.equal((await f.request(oldFriend,'/api/state')).status,401);
  assert.equal((await f.request(owner,'/api/state')).status,200);
  assert.equal((await f.request(owner,'/api/auth')).body.user.id,1);
  assert.equal((await f.request(friend,'/api/auth')).body.user.id,2);
});
test('server-derived Elo, no repeated rewards and authoritative completion time',async t=>{
  const f=await fixture();t.after(()=>f.close());const owner=f.client();await f.request(owner,'/api/setup','POST',{password:ownerPassword});
  let snapshot=(await f.request(owner,'/api/state')).body;
  snapshot.state.tasks=[];
  snapshot.state.tasks.push({id:'real-task',topicId:'html',title:'Самостоятельная задача',status:'Completed',priority:'normal',estimate:30,dueDate:'',plannedDate:'',completedAt:'2000-01-01T00:00:00Z',order:0});
  snapshot.state.score=999999;snapshot.state.topics.find(t=>t.id==='html').weight=99999;
  snapshot=(await f.request(owner,'/api/state','PUT',snapshot)).body;
  assert.equal('score' in snapshot.state,false);assert.notEqual(snapshot.state.tasks[0].completedAt,'2000-01-01T00:00:00Z');
  assert.equal(snapshot.state.topics.find(t=>t.id==='html').weight,createSeed().topics.find(t=>t.id==='html').weight,'weight of a core skill is fixed');
  const expected=Math.round(skillPoints(snapshot.state,'stack').get('html')+RULES.streakPerDay);
  const get=async()=>(await f.request(owner,'/api/ranking')).body.players.find(p=>p.id===1).ratings.stack;
  assert.equal((await get()).score,expected);assert.equal((await get()).todayPoints,expected);
  snapshot=(await f.request(owner,'/api/state','PUT',snapshot)).body;assert.equal((await get()).score,expected,'saving again gives nothing');
  snapshot.state.tasks[0].status='Not started';snapshot=(await f.request(owner,'/api/state','PUT',snapshot)).body;
  assert.equal((await get()).score,0);
  snapshot.state.tasks[0].status='Completed';snapshot=(await f.request(owner,'/api/state','PUT',snapshot)).body;
  assert.equal((await get()).score,expected);assert.equal((await get()).weekPoints,expected);
});
test('core skills stay, shared skills reach the friend, personal skills stay private, owner sets the friend account',async t=>{
  const f=await fixture();t.after(()=>f.close());const owner=f.client(),friend=f.client();
  await f.request(owner,'/api/setup','POST',{password:ownerPassword});
  assert.equal((await f.request(friend,'/api/friend','POST',{username:'damir',displayName:'Дамир',password:friendPassword})).status,401);
  assert.equal((await f.request(owner,'/api/friend','POST',{username:'damir',displayName:'Дамир',password:'short'})).status,400);
  assert.equal((await f.request(owner,'/api/friend','POST',{username:'damir',displayName:'Дамир',password:friendPassword})).status,200);
  assert.equal((await f.request(friend,'/api/login','POST',{username:'damir',password:friendPassword})).status,200);
  assert.equal((await f.request(friend,'/api/friend','POST',{username:'x',displayName:'X',password:friendPassword})).status,403);
  let mine=(await f.request(owner,'/api/state')).body;
  const removeCore=structuredClone(mine);removeCore.state.topics=removeCore.state.topics.filter(t=>t.id!=='git');removeCore.state.tasks=removeCore.state.tasks.filter(t=>t.topicId!=='git');
  assert.equal((await f.request(owner,'/api/state','PUT',removeCore)).status,400);
  const base={description:'',areas:['web'],icon:'code',x:500,y:500,order:90,status:'Not started',notes:'',repo:'',resources:[]};
  mine.state.topics.push({...base,id:'shared-next',title:'Next.js',scope:'shared'},{...base,id:'secret-skill',title:'SECRET_PERSONAL',scope:'personal',core:true});
  mine=(await f.request(owner,'/api/state','PUT',mine)).body;
  assert.equal(mine.state.topics.find(t=>t.id==='secret-skill').core,false,'clients cannot create core skills');
  let theirs=(await f.request(friend,'/api/state')).body;
  assert.ok(theirs.state.topics.some(t=>t.id==='shared-next'&&t.scope==='shared'&&t.owner===1));
  assert.equal(JSON.stringify(theirs).includes('SECRET_PERSONAL'),false);
  assert.equal(JSON.stringify((await f.request(friend,'/api/ranking')).body).includes('SECRET_PERSONAL'),false);
  const cut=structuredClone(theirs);cut.state.topics=cut.state.topics.filter(t=>t.id!=='shared-next');
  assert.equal((await f.request(friend,'/api/state','PUT',cut)).status,400,'only the author deletes a shared skill');
  mine.state.topics.find(t=>t.id==='shared-next').title='Next.js 15';mine=(await f.request(owner,'/api/state','PUT',mine)).body;
  theirs=(await f.request(friend,'/api/state')).body;assert.equal(theirs.state.topics.find(t=>t.id==='shared-next').title,'Next.js 15');
  mine.state.topics=mine.state.topics.filter(t=>t.id!=='shared-next');mine=(await f.request(owner,'/api/state','PUT',mine)).body;
  theirs=(await f.request(friend,'/api/state')).body;assert.equal(theirs.state.topics.some(t=>t.id==='shared-next'),false);
  // Shared calendar
  assert.equal((await f.request(friend,'/api/events','POST',{title:'Дедлайн',date:'2026-12-20',start:'18:00',end:'17:00'})).status,400);
  assert.equal((await f.request(friend,'/api/events','POST',{title:'Дедлайн',date:'2026-12-20',start:'18:00',end:'19:30'})).status,200);
  const events=(await f.request(owner,'/api/events')).body.events;assert.equal(events.length,1);assert.equal(events[0].createdBy,2);
  assert.equal((await f.request(owner,'/api/events?id='+events[0].id,'DELETE')).body.events.length,0);
});
test('legacy password, notes and active sessions survive the account migration',async t=>{
  const legacyToken='a'.repeat(64),salt='migration-test-salt';
  const f=await fixture(async dir=>{
    const db=new DatabaseSync(path.join(dir,'roadmap.sqlite'));
    db.exec('CREATE TABLE credentials(id INTEGER PRIMARY KEY,salt TEXT,hash TEXT);CREATE TABLE workspace(id INTEGER PRIMARY KEY,revision INTEGER,payload TEXT);CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,expires INTEGER);');
    db.prepare('INSERT INTO credentials VALUES(1,?,?)').run(salt,scryptSync(ownerPassword,salt,64).toString('hex'));
    const s=createSeed();s.topics[0].notes='Сохранить мою заметку';
    db.prepare('INSERT INTO workspace VALUES(1,7,?)').run(JSON.stringify(s));db.prepare('INSERT INTO sessions VALUES(?,?)').run(createHash('sha256').update(legacyToken).digest('hex'),Date.now()+60000);db.close();
  });t.after(()=>f.close());
  const existing={cookie:'roadmap_session='+legacyToken};
  const auth=await f.request(existing,'/api/auth');assert.equal(auth.body.authenticated,true);assert.equal(auth.body.user.username,'nurbek');
  const snapshot=(await f.request(existing,'/api/state')).body;assert.equal(snapshot.revision,7);assert.equal(snapshot.state.topics[0].notes,'Сохранить мою заметку');
  const again=f.client();assert.equal((await f.request(again,'/api/login','POST',{username:'nurbek',password:ownerPassword})).status,200);
  assert.equal((await f.request(existing,'/api/ranking')).body.players.length,2);
});

test('v1 data migrates to trees with a backup and keeps own skills private',async t=>{
  const f=await fixture(async dir=>{
    const server=await createApp({dataDir:dir});server.close();
    const db=new DatabaseSync(path.join(dir,'roadmap.sqlite'));
    const s=JSON.parse(db.prepare('SELECT payload FROM user_workspaces WHERE user_id=1').get().payload);
    s.settings.version=1;delete s.settings.trees;delete s.settings.treeStart;s.topics.forEach(t=>{delete t.core;delete t.scope;delete t.weight;});
    s.topics.push({id:'old-own',title:'Мой старый навык',description:'',areas:['web'],icon:'code',x:300,y:300,order:80,status:'Not started',notes:'',repo:'',resources:[]});
    db.prepare('UPDATE user_workspaces SET payload=? WHERE user_id=1').run(JSON.stringify(s));db.close();
  });t.after(()=>f.close());
  const owner=f.client();await f.request(owner,'/api/setup','POST',{password:ownerPassword});
  const state=(await f.request(owner,'/api/state')).body.state;
  assert.equal(state.settings.version,3);assert.equal(state.settings.trees.length,6);
  assert.ok(state.topics.find(t=>t.id==='html').core);assert.equal(state.topics.find(t=>t.id==='old-own').scope,'personal');
  assert.ok((await readdir(f.dir)).some(name=>name.startsWith('backup-before-v3-user1')));
});
