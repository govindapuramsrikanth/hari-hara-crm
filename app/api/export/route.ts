import {env} from "cloudflare:workers";
import {currentUser} from "../../auth";
import {readWorkspace} from "../../workspace-data";
import {businessExport} from "../../business-export";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  const user=await currentUser(request);
  if(!user || user.role!=="owner") return Response.json({error:"Owner access required."},{status:user?403:401});
  if(!env.DB) return Response.json({error:"Database unavailable."},{status:503});
  try {
    const data=await readWorkspace(env.DB,user.userId);
    return new Response(new Uint8Array(businessExport(data)),{headers:{
      "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":'attachment; filename="CRM-business-data.xlsx"',
      "Cache-Control":"private, no-store"
    }});
  } catch {return Response.json({error:"Export failed."},{status:500});}
}
