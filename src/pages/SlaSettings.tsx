import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";

export default function SlaSettings() {
  const [rows,setRows] = useState<Tables<"sla_policies">[]>([]);
  const [state,setState] = useState<"loading"|"denied"|"error"|"ready">("loading");
  const [saving,setSaving] = useState<string|null>(null);
  useEffect(() => { void (async () => {
    const {data:{user}} = await supabase.auth.getUser();
    if(!user){setState("denied");return;}
    const {data:role,error:roleError} = await supabase.from("user_roles").select("role").eq("user_id",user.id).eq("role","admin").maybeSingle();
    if(roleError || !role){setState("denied");return;}
    const {data,error} = await supabase.from("sla_policies").select("*").order("name");
    if(error){setState("error");return;}
    setRows(data || []);setState("ready");
  })().catch(()=>setState("error")); },[]);
  const save = async (row: Tables<"sla_policies">) => {
    if(saving || state !== "ready") return;
    if(!Number.isSafeInteger(row.response_time_minutes) || !Number.isSafeInteger(row.resolve_time_minutes) || row.response_time_minutes < 1 || row.resolve_time_minutes < row.response_time_minutes || row.resolve_time_minutes > 525600){toast.error("Délais invalides");return;}
    setSaving(row.id);
    try {
      const {error} = await supabase.from("sla_policies").update({response_time_minutes:row.response_time_minutes,resolve_time_minutes:row.resolve_time_minutes}).eq("id",row.id).select("id").single();
      if(error) throw error;
      toast.success("Politique SLA enregistrée");
    } catch {toast.error("Enregistrement refusé ou indisponible");} finally {setSaving(null);}
  };
  return <div className="min-h-screen bg-background"><Navbar/><main className="container mx-auto max-w-4xl px-4 py-8 space-y-5"><h1 className="text-2xl font-bold">Configuration SLA</h1><p className="text-muted-foreground">Délais en minutes. La modification ne recalcule pas les échéances des tickets existants.</p>{state !== "ready" ? <p role="status">{state === "loading" ? "Chargement..." : state === "denied" ? "Accès administrateur requis." : "Configuration indisponible."}</p> : rows.length === 0 ? <p>Aucune politique SLA configurée.</p> : rows.map(row=><form key={row.id} className="rounded-xl border bg-card p-4 space-y-4" onSubmit={e=>{e.preventDefault();void save(row);}}><h2 className="font-semibold">{row.name}</h2><p className="text-sm text-muted-foreground">{row.business_hours ? "Heures ouvrées configurées" : "Temps continu configuré"}</p><div className="grid gap-4 sm:grid-cols-2">{(["response_time_minutes","resolve_time_minutes"] as const).map(key=><label key={key} className="space-y-2 block"><span>{key === "response_time_minutes" ? "Prise en charge" : "Résolution"}</span><Input type="number" min={1} max={525600} required value={Number.isNaN(row[key]) ? "" : row[key]} disabled={saving !== null} onChange={e=>{const value=e.target.valueAsNumber;setRows(old=>old.map(r=>r.id===row.id?{...r,[key]:value}:r));}}/></label>)}</div><Button type="submit" disabled={saving !== null}>{saving===row.id?"Enregistrement...":"Enregistrer"}</Button></form>)}</main></div>;
}
