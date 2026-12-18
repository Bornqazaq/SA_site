import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const url='http://localhost:'+(process.env.PORT||4317);
async function ready(){
  try{
    const response=await fetch(url+'/api/health',{signal:AbortSignal.timeout(600)});
    if(!response.ok)return false;
    const body=await response.json();
    if(body.service!=='master-roadmap')throw new Error('Порт занят другим приложением.');
    return true;
  }catch(error){if(error.message==='Порт занят другим приложением.')throw error;return false;}
}
try{
  if(!await ready()){
    const child=spawn(process.execPath,[path.join(root,'server.mjs')],{cwd:root,stdio:'inherit',windowsHide:true,env:process.env});
    child.on('error',error=>{console.error('Ошибка запуска:',error.message);process.exitCode=1;});
    let up=false;
    for(let i=0;i<40;i++){await new Promise(resolve=>setTimeout(resolve,150));if(await ready()){up=true;break;}if(child.exitCode!==null)break;}
    if(!up)throw new Error('Сервер не запустился. Проверь сообщение выше.');
  }
  console.log('Roadmap открыт: '+url);
  if(process.platform==='win32'){
    const opener=spawn('explorer.exe',[url],{stdio:'ignore',windowsHide:true});opener.on('error',()=>{});opener.unref();
  }
}catch(error){console.error(error.message);process.exitCode=1;}

