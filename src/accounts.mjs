import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { validateState, TREES, SHARED_TREES } from '../public/core.js';
import { allTreeRatings, todayFeed, competitionDay } from '../public/rating.js';

const digest=value=>createHash('sha256').update(value).digest('hex');
export class AccountError extends Error {constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new AccountError(status,message);};
const publicUser=row=>({id:row.id,username:row.username,displayName:row.display_name,role:row.id===1?'owner':'member',active:row.id===1||!!row.hash});
export function createAccounts(db,seed,{dataDir}={}) {
  db.exec('CREATE TABLE IF NOT EXISTS account_users (id INTEGER PRIMARY KEY CHECK(id IN (1,2)),username TEXT NOT NULL UNIQUE COLLATE NOCASE,display_name TEXT NOT NULL,salt TEXT,hash TEXT);'+
    'CREATE TABLE IF NOT EXISTS user_workspaces (user_id INTEGER PRIMARY KEY REFERENCES account_users(id),revision INTEGER NOT NULL,payload TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS account_invites (user_id INTEGER PRIMARY KEY CHECK(user_id=2),token_hash TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS rating_events (id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,day TEXT NOT NULL,created_at TEXT NOT NULL,score_delta INTEGER NOT NULL,details TEXT NOT NULL);'+
    'CREATE INDEX IF NOT EXISTS rating_events_user_day ON rating_events(user_id,day);'+
    'CREATE TABLE IF NOT EXISTS shared_events (id TEXT PRIMARY KEY,title TEXT NOT NULL,date TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,note TEXT NOT NULL,created_by INTEGER NOT NULL,created_at TEXT NOT NULL);');
  if(!db.prepare('PRAGMA table_info(sessions)').all().some(column=>column.name==='user_id'))db.exec('ALTER TABLE sessions ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;');
  db.exec('BEGIN IMMEDIATE;');
  try{
    if(!db.prepare('SELECT id FROM account_users WHERE id=1').get()){
      const old=db.prepare('SELECT salt,hash FROM credentials WHERE id=1').get();
      db.prepare('INSERT INTO account_users VALUES(1,?,?,?,?)').run('nurbek','Нурбек',old?.salt??null,old?.hash??null);
      db.prepare('INSERT INTO account_users VALUES(2,?,?,NULL,NULL)').run('friend','Друг');
      const workspace=db.prepare('SELECT revision,payload FROM workspace WHERE id=1').get();
      db.prepare('INSERT INTO user_workspaces VALUES(1,?,?)').run(workspace.revision,JSON.stringify(validateState(JSON.parse(workspace.payload))));
      const starter=validateState(seed());
      starter.tasks=[];starter.logs=[];starter.courses=[];
      for(const topic of starter.topics){topic.status='Not started';topic.notes='';topic.repo='';topic.resources=topic.resources.filter(r=>!r.title.startsWith('Мой курс'));}
      starter.settings.trees=[...SHARED_TREES];
      db.prepare('INSERT INTO user_workspaces VALUES(2,0,?)').run(JSON.stringify(starter));
      db.prepare('UPDATE schema_version SET version=2').run();
    }
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  // v3: trees, core skills, personal/shared skills, per-tree Elo start dates. A JSON backup is written first.
  {
    const template=validateState(seed()),coreById=new Map(template.topics.map(t=>[t.id,t])),day=competitionDay();
    for(const {user_id:id,payload} of db.prepare('SELECT user_id,payload FROM user_workspaces ORDER BY user_id').all()){
      const raw=JSON.parse(payload);if(raw.settings?.version>=3)continue;
      if(dataDir)writeFileSync(path.join(dataDir,'backup-before-v3-user'+id+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'),JSON.stringify({format:'master-roadmap',version:1,state:raw},null,1));
      const state=validateState(raw);
      for(const topic of state.topics){
        const core=coreById.get(topic.id);
        if(core){topic.core=true;topic.scope='core';topic.weight=core.weight;}
        else{topic.core=false;topic.scope='personal';topic.owner=id;topic.weight=1;}
      }
      for(const core of template.topics)if(!state.topics.some(t=>t.id===core.id))state.topics.push({...core,status:'Not started',notes:'',repo:'',resources:[]});
      state.settings.trees=id===1?TREES.map(t=>t.id):[...SHARED_TREES];
      state.settings.treeStart=Object.fromEntries(TREES.map(t=>[t.id,day]));
      state.settings.version=3;
      db.prepare('UPDATE user_workspaces SET revision=revision+1,payload=? WHERE user_id=?').run(JSON.stringify(validateState(state)),id);
    }
  }
  const row=id=>db.prepare('SELECT * FROM account_users WHERE id=?').get(id);
  const username=value=>{if(typeof value!=='string'||!/^[a-z0-9_][a-z0-9_.-]{2,31}$/i.test(value))fail(400,'Логин: 3–32 латинские буквы, цифры, точка, дефис или подчёркивание.');return value.toLowerCase();};
  const name=value=>{if(typeof value!=='string'||!value.trim()||value.trim().length>60)fail(400,'Имя должно содержать от 1 до 60 символов.');return value.trim();};
  const available=(login,id)=>{const found=db.prepare('SELECT id FROM account_users WHERE username=? COLLATE NOCASE').get(login);if(found&&found.id!==id)fail(409,'Этот логин уже используется.');};
  function password(id,value){
    if(typeof value!=='string'||value.length<10||value.length>256)fail(400,'Пароль должен содержать от 10 до 256 символов.');
    const salt=randomBytes(32).toString('hex'),hash=scryptSync(value,salt,64).toString('hex');
    db.prepare('UPDATE account_users SET salt=?,hash=? WHERE id=?').run(salt,hash,id);
    if(id===1)db.prepare('INSERT OR REPLACE INTO credentials VALUES(1,?,?)').run(salt,hash);
  }
  function verify(value,record){if(typeof value!=='string'||value.length>256||!record?.hash)return false;return timingSafeEqual(scryptSync(value,record.salt,64),Buffer.from(record.hash,'hex'));}
  function workspace(id){const data=db.prepare('SELECT revision,payload FROM user_workspaces WHERE user_id=?').get(id);return {userId:id,revision:data.revision,state:validateState(JSON.parse(data.payload))};}
  const SYNC_FIELDS=['title','description','areas','icon','x','y','order'];
  // Rules the client cannot bypass: core skills stay, their weight is fixed, completion times come from the server,
  // shared custom skills are copied to the other player and only their author can delete them.
  function enforce(id,before,state){
    const now=new Date().toISOString(),oldTopics=new Map(before.topics.map(t=>[t.id,t])),oldTasks=new Map(before.tasks.map(t=>[t.id,t]));
    for(const old of before.topics){
      const kept=state.topics.find(t=>t.id===old.id);
      if(old.core&&!kept)fail(400,'Базовый навык нельзя удалить. Можно менять только его модули.');
      if(!old.core&&old.scope==='shared'&&!kept&&old.owner&&old.owner!==id)fail(400,'Общий навык может удалить только его автор.');
    }
    for(const topic of state.topics){
      const old=oldTopics.get(topic.id);
      if(old?.core){topic.core=true;topic.scope='core';topic.weight=old.weight;}
      else{topic.core=false;topic.weight=1;if(topic.scope!=='shared')topic.scope='personal';topic.owner=old?old.owner||id:id;if(old&&old.scope==='shared'&&old.owner!==id)topic.scope='shared';}
      const manual=topic.status==='Completed'&&!state.tasks.some(t=>t.topicId===topic.id&&t.status!=='Canceled');
      topic.completedAt=manual?(old&&old.status==='Completed'&&old.completedAt?old.completedAt:now):null;
    }
    for(const task of state.tasks)task.completedAt=task.status==='Completed'?(oldTasks.get(task.id)?.status==='Completed'?oldTasks.get(task.id).completedAt||now:now):null;
  }
  function propagate(id,before,state){
    const other=id===1?2:1,shared=list=>new Map(list.filter(t=>!t.core&&t.scope==='shared'&&t.owner===id).map(t=>[t.id,t]));
    const was=shared(before.topics),now=shared(state.topics);
    const changed=[...now.values()].filter(t=>{const old=was.get(t.id);return !old||SYNC_FIELDS.some(k=>JSON.stringify(old[k])!==JSON.stringify(t[k]));});
    const removed=[...was.keys()].filter(key=>!now.has(key));
    if(!changed.length&&!removed.length)return;
    const target=workspace(other),copy=structuredClone(target.state);
    for(const t of changed){
      const mine=copy.topics.find(x=>x.id===t.id);
      const values=Object.fromEntries(SYNC_FIELDS.map(k=>[k,structuredClone(t[k])]));
      if(mine)Object.assign(mine,values);
      else copy.topics.push({id:t.id,...values,status:'Not started',notes:'',repo:'',resources:[],core:false,scope:'shared',owner:id,weight:1,completedAt:null});
    }
    if(removed.length){
      const gone=new Set(removed);
      copy.topics=copy.topics.filter(t=>!gone.has(t.id));copy.tasks=copy.tasks.filter(t=>!gone.has(t.topicId));
      copy.dependencies=copy.dependencies.filter(d=>!gone.has(d.from)&&!gone.has(d.to));
      copy.courses.forEach(c=>{c.topicIds=c.topicIds.filter(x=>!gone.has(x));});copy.logs.forEach(l=>{if(gone.has(l.topicId))l.topicId='';});
    }
    db.prepare('UPDATE user_workspaces SET revision=revision+1,payload=? WHERE user_id=?').run(JSON.stringify(validateState(copy)),other);
  }
  function save(id,revision,input){
    if(!Number.isSafeInteger(revision)||revision<0)fail(400,'Не указана версия данных.');
    let state;try{state=validateState(input);}catch(error){fail(400,error.message);}
    db.exec('BEGIN IMMEDIATE;');
    try{
      const before=workspace(id);if(before.revision!==revision)fail(409,'Данные изменились в другой вкладке. Обнови страницу и повтори действие.');
      enforce(id,before.state,state);
      try{state=validateState(state);}catch(error){fail(400,error.message);}
      db.prepare('UPDATE user_workspaces SET revision=revision+1,payload=? WHERE user_id=? AND revision=?').run(JSON.stringify(state),id,revision);
      if(row(id===1?2:1))propagate(id,before.state,state);
      db.exec('COMMIT');return {userId:id,revision:revision+1,state};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  function invite(user,input){
    if(user.id!==1)fail(403,'Приглашение создаёт владелец пространства.');
    if(row(2).hash)fail(409,'Второй аккаунт уже активирован. Третий аккаунт не предусмотрен.');
    const login=username(input.username),displayName=name(input.displayName);available(login,2);
    const token=randomBytes(32).toString('hex'),expires=Date.now()+24*60*60*1000;
    db.exec('BEGIN IMMEDIATE;');try{db.prepare('UPDATE account_users SET username=?,display_name=? WHERE id=2').run(login,displayName);db.prepare('INSERT OR REPLACE INTO account_invites VALUES(2,?,?)').run(digest(token),expires);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
    return {token,expires,user:publicUser(row(2))};
  }
  function invitation(token){
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))fail(400,'Приглашение недействительно или истекло.');
    const found=db.prepare('SELECT expires FROM account_invites WHERE user_id=2 AND token_hash=?').get(digest(token));
    if(!found||found.expires<Date.now()||row(2).hash)fail(400,'Приглашение недействительно или истекло.');
    return {user:publicUser(row(2)),expires:found.expires};
  }
  function activate(token,value){
    db.exec('BEGIN IMMEDIATE;');try{invitation(token);password(2,value);db.prepare('DELETE FROM account_invites WHERE user_id=2').run();db.exec('COMMIT');return publicUser(row(2));}catch(error){db.exec('ROLLBACK');throw error;}
  }
  function profile(id,input){
    const login=username(input.username),displayName=name(input.displayName);available(login,id);
    db.prepare('UPDATE account_users SET username=?,display_name=? WHERE id=?').run(login,displayName,id);return publicUser(row(id));
  }
  function ranking(){
    const day=competitionDay();
    const players=db.prepare('SELECT * FROM account_users ORDER BY id').all().map(user=>{
      const state=workspace(user.id).state;
      return {...publicUser(user),trees:state.settings.trees,ratings:allTreeRatings(state,{today:day}),feed:todayFeed(state,day)};
    });
    return {day,timeZone:'Asia/Qyzylorda',players};
  }
  // Owner sets the friend's login, name and password directly. No open registration.
  function setFriend(user,input){
    if(user.id!==1)fail(403,'Аккаунт друга настраивает владелец.');
    const login=username(input.username),displayName=name(input.displayName);available(login,2);
    db.exec('BEGIN IMMEDIATE;');
    try{db.prepare('UPDATE account_users SET username=?,display_name=? WHERE id=2').run(login,displayName);password(2,input.password);db.prepare('DELETE FROM account_invites WHERE user_id=2').run();db.prepare('DELETE FROM sessions WHERE user_id=2').run();db.exec('COMMIT');}
    catch(error){db.exec('ROLLBACK');throw error;}
    return publicUser(row(2));
  }
  // Shared calendar: deadlines and events both players see.
  const clock=value=>{if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))fail(400,'Время в формате ЧЧ:ММ, 24 часа.');return value;};
  function events(){return db.prepare('SELECT id,title,date,start,end,note,created_by AS createdBy,created_at AS createdAt FROM shared_events ORDER BY date,start').all();}
  function addEvent(user,input){
    const title=typeof input.title==='string'?input.title.trim():'';if(!title||title.length>200)fail(400,'Название события: от 1 до 200 символов.');
    if(typeof input.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||!Number.isFinite(Date.parse(input.date+'T12:00:00Z')))fail(400,'Некорректная дата.');
    const start=clock(input.start),end=clock(input.end);if(end<start)fail(400,'Событие заканчивается раньше, чем начинается.');
    const note=typeof input.note==='string'?input.note.slice(0,2000):'';
    const id=typeof input.id==='string'&&/^[\w-]{8,100}$/.test(input.id)?input.id:randomBytes(12).toString('hex');
    const existing=db.prepare('SELECT id FROM shared_events WHERE id=?').get(id);
    if(existing)db.prepare('UPDATE shared_events SET title=?,date=?,start=?,end=?,note=? WHERE id=?').run(title,input.date,start,end,note,id);
    else db.prepare('INSERT INTO shared_events VALUES(?,?,?,?,?,?,?,?)').run(id,title,input.date,start,end,note,user.id,new Date().toISOString());
    return events();
  }
  function removeEvent(id){db.prepare('DELETE FROM shared_events WHERE id=?').run(String(id));return events();}
  return {row,publicUser,username,name,password,verify,workspace,save,invite,invitation,activate,profile,ranking,setFriend,events,addEvent,removeEvent};
}
