import {put,get,list} from '@vercel/blob'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
const prefix='genomes/'
const cache=new Map()
async function read(path){
 if(cache.has(path))return cache.get(path)
 const item=await get(path,{access:'private',useCache:false})
 if(!item)return null
 const row=await new Response(item.stream).json()
 if(cache.size>=250)cache.delete(cache.keys().next().value)
 cache.set(path,row)
 return row
}
const cloud={
 find:signature=>read(prefix+signature+'.json'),
 async all(){
 let cursor,rows=[]
 do{
 const page=await list({prefix,cursor,limit:1000})
 rows.push(...page.blobs)
 cursor=page.hasMore?page.cursor:null
 }while(cursor)
 const selected=rows.sort((a,b)=>b.uploadedAt-a.uploadedAt).slice(0,250)
 const records=[]
 for(let i=0;i<selected.length;i+=12)records.push(...await Promise.all(selected.slice(i,i+12).map(b=>read(b.pathname))))
 return records.filter(Boolean)
 },
 async add(row){
 await put(prefix+row.signature+'.json',JSON.stringify(row),{access:'private',addRandomSuffix:false,contentType:'application/json'})
 }
}
function local(){
 const directory=process.env.R3D_DATA||join(homedir(),'.r3d')
 mkdirSync(directory,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(directory,'registry.sqlite'))
 db.exec('CREATE TABLE IF NOT EXISTS genomes(signature TEXT PRIMARY KEY,address TEXT NOT NULL,hash TEXT NOT NULL,record TEXT NOT NULL)')
 return {
 find:s=>db.prepare('SELECT address,hash FROM genomes WHERE signature=?').get(s),
 all:()=>db.prepare('SELECT * FROM genomes ORDER BY rowid DESC LIMIT 250').all().map(x=>({...x,record:JSON.parse(x.record)})),
 add:({signature,address,hash,record})=>db.prepare('INSERT OR IGNORE INTO genomes VALUES(?,?,?,?)').run(signature,address,hash,JSON.stringify(record))
 }
}
export default process.env.VERCEL||process.env.BLOB_READ_WRITE_TOKEN?cloud:local()
