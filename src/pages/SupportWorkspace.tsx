import { createXlsx } from "@/utils/xlsxExport";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Link, useLocation } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
type Row = {id:string;code:string;title:string;status:string;priority:string;created_at:string;due_at:string|null;resolved_at:string|null};
const terminal = ["Resolved","Closed","Canceled"];
const csvCell = (value: unknown) => {
  const s = String(value ?? "");
  return '"' + (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s).replace(/"/g,'""') + '"';
};
export default function SupportWorkspace(){
  const reports = useLocation().pathname === "/reports";
  const [rows,setRows]=useState<Row[]>([]);
  const [state,setState]=useState("loading");
  const [filter,setFilter]=useState("all");
  const [page,setPage]=useState(0);
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[]);
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  useEffect(()=>{let active=true;setState("loading");setRows([]);void(async()=>{
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError || !user) throw Error("Authentification requise");
    const all: Row[] = [];
    for(let offset=0;active;offset+=500){
      let query=supabase.from("tickets").select("id,code,title,status,priority,created_at,due_at,resolved_at").order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499);
      if(!reports) query=query.eq("assignee_id",user.id);
      const {data,error}=await query;
      if(error) throw error;
      all.push(...(data || []));
      if(!data || data.length<500) break;
    }
    if(active){setRows(Array.from(new Map(all.map(row=>[row.id,row])).values()));setState("ready");}
  })().catch(()=>{if(active)setState("error");});return()=>{active=false;};},[reports]);
  const overdue=(r:Row)=>!terminal.includes(r.status)&&!!r.due_at&&Date.parse(r.due_at)<now;
  const visible=rows.filter(r=>{const day=r.created_at.slice(0,10);return (!from||day>=from)&&(!to||day<=to)&&(filter==="all"||(filter==="overdue"?overdue(r):filter==="open"?!terminal.includes(r.status):terminal.includes(r.status)));});
  useEffect(()=>setPage(0),[filter,from,to,reports]);
  const chartData=Object.entries(visible.reduce<Record<string,number>>((acc,r)=>{acc[r.status]=(acc[r.status]||0)+1;return acc;},{})).map(([status,count])=>({status,count}));
  const exportXlsx=()=>{try{const blob=createXlsx([["Référence","Titre","Statut","Priorité","Création","Échéance","Résolution"],...visible.map(r=>[r.code,r.title,r.status,r.priority,r.created_at,r.due_at,r.resolved_at])]);const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="pcci-helpdesk.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{toast.error("Impossible de générer le fichier Excel");}};
  const exportCsv=()=>{const csv=[["Référence","Titre","Statut","Priorité","Création","Échéance","Résolution"],...visible.map(r=>[r.code,r.title,r.status,r.priority,r.created_at,r.due_at,r.resolved_at])].map(row=>row.map(csvCell).join(";")).join("\r\n");const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="pcci-helpdesk.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return <div className="min-h-screen bg-background"><style>{`@media print {nav,aside,button,input,select,.screen-results{display:none!important} #root{padding:0!important} .print-report{display:block!important} @page{size:A4 landscape;margin:12mm}}`}</style><Navbar/><main className="container mx-auto px-4 py-8 space-y-6"><header><h1 className="text-3xl font-bold tracking-tight">{reports?"Rapports et exports":"Espace technicien"}</h1><p className="text-muted-foreground">{reports?"Tickets accessibles selon vos autorisations":"Tickets qui vous sont affectés"}</p></header>{state==="loading"?<p role="status">Chargement...</p>:state==="error"?<p role="alert">Impossible de charger les tickets.</p>:<><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[["Total",rows.length],["Ouverts",rows.filter(r=>!terminal.includes(r.status)).length],["En retard",rows.filter(overdue).length],["Terminés",rows.filter(r=>terminal.includes(r.status)).length]].map(([label,n])=><div key={label} className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-3xl font-bold">{n}</p></div>)}</div><p className="text-xs text-muted-foreground">Périmètre : tickets accessibles chargés par lots de 500, dates UTC.</p><div className="flex flex-wrap items-end gap-3"><label className="text-sm">Du<input className="block border rounded-md bg-background p-2" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="text-sm">Au<input className="block border rounded-md bg-background p-2" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label className="text-sm">Statut<select className="block border rounded-md bg-background p-2" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tous</option><option value="open">Ouverts</option><option value="overdue">En retard</option><option value="done">Terminés</option></select></label>{reports&&<><Button onClick={exportXlsx} disabled={!visible.length}>Exporter Excel XLSX</Button><Button variant="outline" onClick={exportCsv} disabled={!visible.length}>Exporter CSV (Excel)</Button><Button variant="outline" onClick={()=>window.print()} disabled={!visible.length}>Imprimer / PDF</Button></>}</div>{reports&&<section className="rounded-xl border bg-card p-4"><h2 className="font-semibold mb-4">Répartition des tickets filtrés</h2><ResponsiveContainer width="100%" height={240}><BarChart data={chartData}><XAxis dataKey="status" tick={{fontSize:10}}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" name="Tickets" fill="#2563eb" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></section>}{rows.some(overdue)&&<p role="status" className="rounded-lg border border-destructive p-3 text-destructive">{rows.filter(overdue).length} ticket(s) en retard SLA dans le périmètre chargé.</p>}{reports&&<section className="hidden print-report"><h2>Rapport PCCI Help Desk — {visible.length} tickets</h2><table className="w-full text-xs border-collapse"><thead><tr>{["Référence","Titre","Statut","Priorité","Création","Échéance"].map(h=><th key={h} className="border p-1 text-left">{h}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}>{[r.code,r.title,r.status,r.priority,r.created_at,r.due_at].map((v,i)=><td key={i} className="border p-1 break-words">{v}</td>)}</tr>)}</tbody></table></section>}<div className="screen-results rounded-xl border bg-card divide-y">{visible.length===0?<p className="p-6 text-muted-foreground">Aucun ticket.</p>:visible.slice(page*25,(page+1)*25).map(r=><Link key={r.id} to={"/tickets/"+r.id} className="block p-4 hover:bg-muted"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold break-words">{r.title}</span><span className={overdue(r)?"text-destructive font-medium":"text-muted-foreground"}>{overdue(r)?"En retard SLA":r.status}</span></div><p className="text-sm text-muted-foreground">{r.code} · {r.priority}</p></Link>)}</div><div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Précédent</Button><span className="text-sm">Page {page+1} / {Math.max(1,Math.ceil(visible.length/25))}</span><Button variant="outline" disabled={(page+1)*25>=visible.length} onClick={()=>setPage(p=>p+1)}>Suivant</Button></div></>}</main></div>;
}
