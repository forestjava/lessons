const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Pool } = require('pg');
const backendDir = __dirname, rootDir = path.resolve(backendDir, '..');
const pool = new Pool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||5432),database:process.env.DB_NAME||'taskmanager_test',user:process.env.DB_USER||'taskuser',password:process.env.DB_PASSWORD||'taskpass'});
const port=3002, base=`http://127.0.0.1:${port}/api/tasks`;
async function api(url,method='GET',body){const r=await fetch(url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()}}
async function waitForApi(child){for(let i=0;i<60;i++){if(child.exitCode!==null)throw Error(`Backend exited with code ${child.exitCode}`);try{const r=await fetch(base);if(r.ok)return}catch{}await new Promise(resolve=>setTimeout(resolve,500))}throw Error('Backend did not become ready within 30 seconds')}
async function main(){
 await pool.query(fs.readFileSync(path.join(rootDir,'database/init.sql'),'utf8'));
 const child=spawn(process.execPath,['server.js'],{cwd:backendDir,env:{...process.env,PORT:String(port)},stdio:'inherit'});let taskId;
 try{
  await waitForApi(child);
  let r=await api(base,'POST',{title:'TT-17 discussion integration test',project:'TT',assignee:'Андрей'});assert.equal(r.status,201,JSON.stringify(r.data));taskId=r.data.id;
  r=await api(`${base}/${taskId}/messages`);assert.equal(r.status,200);assert.deepEqual(r.data,[]);
  r=await api(`${base}/${taskId}/messages`,'POST',{author_name:'Андрей',author_role:'Разработчик',message:'Исправил ошибку, прошу проверить.'});assert.equal(r.status,201,JSON.stringify(r.data));assert.equal(r.data.author_name,'Андрей');assert.equal(r.data.author_role,'Разработчик');assert.ok(r.data.created_at);
  r=await api(`${base}/${taskId}/messages`,'POST',{author_name:'Никита',author_role:'Тестировщик',message:'Проверка не пройдена: ошибка повторяется.'});assert.equal(r.status,201,JSON.stringify(r.data));
  r=await api(`${base}/${taskId}/messages`);assert.equal(r.status,200);assert.equal(r.data.length,2);assert.deepEqual(r.data.map(x=>x.author_role),['Разработчик','Тестировщик']);assert.ok(new Date(r.data[1].created_at)>=new Date(r.data[0].created_at));
  r=await api(`${base}/${taskId}/messages`,'POST',{author_name:'Андрей',author_role:'Наблюдатель',message:'Недопустимая роль'});assert.equal(r.status,400);
  r=await api(`${base}/${taskId}/messages`,'POST',{author_name:'Андрей',author_role:'Разработчик',message:'   '});assert.equal(r.status,400);
  r=await api(`${base}/${taskId}/messages`,'POST',{author_name:'Андрей',author_role:'Разработчик',message:'x'.repeat(4001)});assert.equal(r.status,400);
  r=await api(`${base}/2147483647/messages`);assert.equal(r.status,404);
  r=await api(`${base}/${taskId}/history`);assert.equal(r.status,200);assert.equal(r.data.length,0,'Chat messages must not be mixed with status history');
  console.log('TT-17 integration tests passed: persistence, author/role/timestamp, validation and task isolation.');
 }finally{if(taskId)await pool.query('DELETE FROM tasks WHERE id=$1',[taskId]).catch(()=>{});child.kill('SIGTERM');await pool.end()}
}
main().catch(error=>{console.error(error);process.exit(1)});
