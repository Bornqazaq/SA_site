import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeed as createStarter } from '../src/seed.mjs';
import { applyRoadmap } from '../src/apply-roadmap.mjs';
const createSeed=()=>createStarter({includeTasks:true});
import { validateState, progress, topicStatus, areaProgress, wouldCycle, achievements, courseSummary } from '../public/core.js';

test('starter holds the master roadmap with owned courses and real plan tasks',()=>{
  const s=createStarter();
  assert.ok(s.tasks.length>40);
  assert.equal(createStarter({includeTasks:false}).tasks.length,0);
  const links=s.topics.flatMap(t=>t.resources).filter(r=>r.title.startsWith('Мой курс · '));
  assert.equal(new Set(links.map(r=>r.url)).size,6);
  assert.equal(s.topics.find(t=>t.id==='html').notes,'');
  assert.equal(s.courses.find(c=>c.id==='html-css').progress,26);
  assert.ok(s.areas.some(a=>a.id==='math'));
  assert.ok(s.tasks.some(t=>t.estimate>600));
});
test('applying the roadmap keeps notes, own tasks, logs and course progress',()=>{
  const old=createStarter({includeTasks:false});
  old.settings.roadmap='';
  old.topics.push({...old.topics.find(t=>t.id==='react'),id:'node',title:'Node.js & REST',notes:'Моя заметка про Node',resources:[],order:999});
  old.topics.find(t=>t.id==='html').notes='Мой курс Udemy: старая авто-заметка\n\nЛичная заметка HTML';
  old.topics.push({...old.topics.find(t=>t.id==='css'),id:'my-own',title:'Своя тема',notes:'',resources:[],order:1000});
  old.tasks.push({id:'t1',topicId:'node',title:'Сделать CRUD',status:'Completed',priority:'normal',estimate:60,dueDate:'',plannedDate:'',completedAt:'2026-11-01T10:00:00Z',order:0});
  old.logs.push({id:'l1',topicId:'node',date:'2026-11-01',minutes:40,type:'independent',note:''});
  old.courses.find(c=>c.id==='javascript').progress=40;
  const {state,changed}=applyRoadmap(old);
  assert.ok(changed);
  assert.ok(!state.topics.some(t=>t.id==='node'));
  assert.match(state.topics.find(t=>t.id==='fastapi').notes,/Моя заметка про Node/);
  assert.equal(state.topics.find(t=>t.id==='html').notes,'Личная заметка HTML');
  assert.ok(state.topics.some(t=>t.id==='my-own'));
  assert.equal(state.tasks.find(t=>t.id==='t1').topicId,'fastapi');
  assert.equal(state.logs[0].topicId,'fastapi');
  assert.equal(state.courses.find(c=>c.id==='javascript').progress,40);
  assert.equal(applyRoadmap(state).changed,false);
});
test('shared tasks count once globally; canceled tasks are excluded; empty progress is zero', () => {
  const s=createSeed();
  assert.equal(progress([]).percent,0);
  const total=progress(s.tasks);
  assert.equal(total.total,new Set(s.tasks.map(t=>t.id)).size);
  const sharedTopics=new Set(s.topics.filter(t=>t.areas.includes('web')||t.areas.includes('mobile')).map(t=>t.id));
  const union=s.tasks.filter(t=>sharedTopics.has(t.topicId)).length;
  assert.ok(areaProgress(s,'web').total+areaProgress(s,'mobile').total>union);
  const js=s.tasks.find(t=>t.topicId==='js');js.status='Completed';js.completedAt=new Date().toISOString();
  assert.equal(progress(s.tasks).completed,1);
  assert.equal(areaProgress(s,'web').completed,1);
  assert.equal(areaProgress(s,'mobile').completed,1);
  assert.equal(topicStatus(s,'js'),'In progress');
  s.tasks.filter(t=>t.topicId==='js').forEach(t=>t.status='Canceled');
  assert.equal(topicStatus(s,'js'),'Canceled');
  assert.equal(progress(s.tasks).completed,0);
  assert.equal(progress(s.tasks).total,total.total-s.tasks.filter(t=>t.topicId==='js').length);
});
test('dependency cycles are rejected, including indirect cycles and self-links', () => {
  assert.ok(wouldCycle([{from:'a',to:'b'},{from:'b',to:'c'}],'c','a'));
  assert.ok(wouldCycle([],'a','a'));
  assert.equal(wouldCycle([{from:'a',to:'b'}],'b','c'),false);
  const s=createSeed();s.dependencies.push({from:'react',to:'html'});
  assert.throws(()=>validateState(s),/цикл/);
});
test('backup validation rejects duplicate IDs, dangling references, dangerous links and bad dates', () => {
  const variants=[
    s=>s.tasks.push({...s.tasks[0]}),
    s=>s.tasks[0].topicId='missing',
    s=>s.topics[0].repo='javascript:alert(1)',
    s=>s.tasks[0].dueDate='2026-02-30',
    s=>s.topics[0].areas=['unknown'],
    s=>s.logs.push({id:'bad',topicId:'',date:'',minutes:0,type:'unknown',note:''}),
    s=>s.logs.push({id:'bad-date',topicId:'',date:'',minutes:30,type:'independent',note:''}),
    s=>s.tasks[0].status='surprise',
    s=>s.dependencies.push({...s.dependencies[0]})
  ];
  for(const mutate of variants){const s=createSeed();mutate(s);assert.throws(()=>validateState(s));}
  assert.doesNotThrow(()=>validateState(createSeed()));
});
test('achievements derive from actual work and are reversible', () => {
  const s=createSeed();assert.equal(achievements(s).filter(a=>a.unlocked).length,0);
  s.tasks[0].status='Completed';assert.equal(achievements(s).find(a=>a.id==='first').unlocked,true);
  s.tasks[0].status='Not started';assert.equal(achievements(s).find(a=>a.id==='first').unlocked,false);
  s.logs.push({id:'log',topicId:'js',date:'2026-11-25',minutes:30,type:'independent',note:'Made it myself'});
  assert.equal(achievements(s).find(a=>a.id==='own').unlocked,true);
  assert.equal(achievements(s).find(a=>a.id==='rhythm').value,1);
});

test('course progress upgrades old data, stays separate from skills and unlocks reversibly',()=>{
  const old=createStarter();delete old.courses;
  const s=validateState(old);
  assert.equal(s.courses.length,6);
  assert.equal(s.courses.find(c=>c.id==='html-css').progress,26);
  assert.equal(s.courses.find(c=>c.id==='htmllessons-frontend').progress,23);
  assert.deepEqual(courseSummary(s.courses),{total:6,completed:0,percent:13});
  const before=structuredClone({topics:s.topics,tasks:s.tasks});
  s.courses[0].progress=100;
  assert.equal(achievements(s).find(a=>a.id==='course:html-css').unlocked,true);
  assert.equal(courseSummary(s.courses).completed,1);
  assert.deepEqual({topics:s.topics,tasks:s.tasks},before);
  assert.equal(progress(s.tasks).percent,0);
  s.courses[0].progress=99;
  assert.equal(achievements(s).find(a=>a.id==='course:html-css').unlocked,false);
  const empty=structuredClone(s);empty.courses=[];
  assert.deepEqual(validateState(empty).courses,[]);
  assert.deepEqual(courseSummary([]),{total:0,completed:0,percent:0});
  for(const change of [c=>c.progress=-1,c=>c.progress=101,c=>c.progress=12.5,c=>c.progress='100',c=>c.topicIds=['missing'],c=>c.url='javascript:alert(1)']){
    const invalid=structuredClone(s);change(invalid.courses[0]);assert.throws(()=>validateState(invalid));
  }
  const duplicate=structuredClone(s);duplicate.courses.push({...duplicate.courses[0]});assert.throws(()=>validateState(duplicate),/Повторяющиеся/);
});

