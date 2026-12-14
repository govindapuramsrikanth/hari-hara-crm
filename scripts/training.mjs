import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";

// Only used with a new, disposable local D1 store. The fixture is plain CSV without quoted fields.
export function trainingSQL(now=Date.now()){
  const rows=readFileSync("examples/demo.csv","utf8").trim().split(/\r?\n/).slice(1);
  const stages=["new","interested","won","lost","contacted","new","waiting","demo","won","lost","new","interested","revisit","new","contacted"];
  const offsets=[null,-2,null,null,0,null,-1,2,null,null,null,1,3,null,0];
  if(rows.length!==stages.length) throw Error("Unexpected demo fixture length");
  const sql=value=>value===null?"NULL":"'"+String(value).replaceAll("'","''")+"'";
  const date=days=>new Date(now+days*86400000).toISOString();
  return rows.map((row,i)=>{
    const [name,phone,source,city,language,notes]=row.split(",");
    if(!name.startsWith("Demo buyer ") || !/^90000001\d\d$/.test(phone) || !notes) throw Error("Expected fictional records");
    const stage=stages[i], id=randomUUID(), created=date(-7), updated=stage==="new"?created:date(-3);
    const due=offsets[i]===null?null:new Date(now+19800000+offsets[i]*86400000).toISOString().slice(0,10);
    const reason=stage==="lost"?"Budget":null;
    const values=[id,"local-demo",name,phone,source,city,language,"2hp-5",notes,stage,due,stage==="new"?null:updated,created,updated,randomUUID(),reason,due?"Call":null];
    const event=[randomUUID(),"local-demo",id,"Fictional demo",reason||stage,due,updated];
    return "INSERT INTO leads(id,owner,name,phone,source,location,language,interest,notes,stage,due,first_reply,created,updated,revision,lost_reason,next_action) VALUES("+values.map(sql)+");\n"+
      "INSERT INTO activity(id,owner,lead_id,kind,note,due,created) VALUES("+event.map(sql)+");";
  }).join("\n");
}
