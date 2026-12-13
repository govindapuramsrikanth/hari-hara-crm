import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {build} from "esbuild";
import {runInThisContext} from "node:vm";

// Exercise the real handlers offline with the subset of D1 used by this CRM.
const db=new DatabaseSync(":memory:");
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())
  db.exec(readFileSync("drizzle/"+file,"utf8"));
const DB={
  prepare(sql){
    const stmt=db.prepare(sql);
    let args=[];
    return {
      bind(...values){args=values;return this},
      first(){return stmt.get(...args)??null},
      all(){return {results:stmt.all(...args)}},
      run(){return stmt.columns().length?this.all():{meta:stmt.run(...args)}}
    };
  },
  batch(statements){
    db.exec("BEGIN");
    try{
      const results=statements.map(s=>s.run());
      db.exec("COMMIT");
      return results;
    }catch(error){db.exec("ROLLBACK");throw error}
  }
};
const routes={};
for(const name of ["account","crm","export","market"]){
  const result=await build({entryPoints:["app/api/"+name+"/route.ts"],platform:"node",format:"cjs",bundle:true,write:false,external:["cloudflare:workers"]});
  const mod={exports:{}};
  runInThisContext("(function(module,require){"+result.outputFiles[0].text+"\n})")(mod,id=>{
    if(id==="cloudflare:workers")return {env:{DB,CRM_LOCAL_SETUP:"1"}};
    return process.getBuiltinModule(id);
  });
  routes[name]=mod.exports;
}
globalThis.fetch=async(url,init)=>{
  const request=new Request(url,init);
  return routes[new URL(url).pathname.split("/").pop()][request.method](request);
};
await import("./access.mjs");
db.close();
