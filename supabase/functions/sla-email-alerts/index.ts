import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";
Deno.serve(async (req) => {
  const secret = Deno.env.get("SLA_JOB_SECRET");
  if(req.method !== "POST" || !secret || req.headers.get("Authorization") !== "Bearer "+secret) return new Response("Forbidden",{status:403});
  const apiKey=Deno.env.get("RESEND_API_KEY"), from=Deno.env.get("SLA_FROM_EMAIL"), to=Deno.env.get("SLA_ALERT_EMAIL");
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!apiKey||!from||!to||!url||!key) return new Response("Configuration missing",{status:503});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.from("tickets").select("id,code,due_at").lt("due_at",new Date().toISOString()).not("status","in","(Resolved,Closed,Canceled)").order("due_at").order("id").limit(500);
  if(error) return new Response("Query failed",{status:500});
  let sent=0,failed=0,skipped=0;
  for(const ticket of data??[]){
    const {error:claim}=await db.from("sla_email_deliveries").insert({ticket_id:ticket.id,due_at:ticket.due_at});
    if(claim){if(claim.code==="23505")skipped++;else failed++;continue;}
    try{
      const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"sla/"+ticket.id+"/"+ticket.due_at},body:JSON.stringify({from,to:[to],subject:"PCCI Help Desk : échéance SLA dépassée",text:"Ticket "+ticket.code+" — échéance "+ticket.due_at+". Consultez le Help Desk pour le suivi."})});
      if(!response.ok){failed++;continue;}
      const {error:mark}=await db.from("sla_email_deliveries").update({sent_at:new Date().toISOString()}).eq("ticket_id",ticket.id).eq("due_at",ticket.due_at);
      if(mark)failed++;else sent++;
    }catch{failed++;}
  }
  return Response.json({sent,failed,skipped},{status:failed?502:200});
});
