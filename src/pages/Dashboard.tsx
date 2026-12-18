import type { Tables } from "@/integrations/supabase/types";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/Navbar";
import { Plus, Ticket, Clock, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

// Import des fonctionnalités de sécurité
import { showError, safeAsync } from "@/utils/errorHandler";
import { escapeHtml } from "@/utils/sanitizer";

export default function Dashboard() {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState({
    myTickets: 0,
    newTickets: 0,
    inProgress: 0,
    resolved: 0,
    overdue: 0,
  });
  const [recentTickets, setRecentTickets] = useState<(Tables<"tickets"> & {requester:{full_name:string|null}|null;assignee:{full_name:string|null}|null;category:{name:string|null}|null})[]>([]);
  const [loading, setLoading] = useState(true);
  const [metricsFailed, setMetricsFailed] = useState(false);
  const [profile, setProfile] = useState<Tables<"profiles"> | null>(null);
  const [isSupervisor, setIsSupervisor] = useState(false);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    // 1. Récupération de l'utilisateur avec gestion d'erreurs
    const { data: user, error: userError } = await safeAsync(async () => {
      const result = await supabase.auth.getUser();
      if (result.error) throw result.error;
      return result.data.user;
    }, "Chargement utilisateur");

    if (userError || !user) {
      setMetricsFailed(true);
      showError(userError || new Error("Utilisateur non trouvé"));
      setLoading(false);
      return;
    }

    // 2. Récupération du profil
    const { data: profileData, error: profileError } = await safeAsync(async () => {
      const result = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (result.error) throw result.error;
      return result.data;
    }, "Chargement du profil");

    if (profileError) {
      showError(profileError);
    } else {
      setProfile(profileData);
    }

    // 3. Vérification du rôle supervisor
    const { data: roles } = await safeAsync(async () => {
      const result = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);
      if (result.error) throw result.error;
      return result.data;
    }, "Chargement des rôles");
    
    const isSupervisorOnly = roles?.some(r => r.role === "supervisor") && !roles?.some(r => r.role === "admin");
    setIsSupervisor(isSupervisorOnly);

    // Si supervisor, ne charge pas les métriques
    if (isSupervisorOnly) {
      setLoading(false);
      return;
    }

    // 4. Récupération des métriques avec gestion d'erreurs
    const { data: metricsData, error: metricsError } = await safeAsync(async () => {
      // Optimisation : Une seule requête avec agrégations
      const [myTickets, newTickets, inProgress, resolved, overdue] = await Promise.all([
        supabase.from("tickets").select("*", { count: "exact", head: true }),
        supabase.from("tickets").select("*", { count: "exact", head: true }).eq("status", "New"),
        supabase.from("tickets").select("*", { count: "exact", head: true }).eq("status", "In_Progress"),
        supabase.from("tickets").select("*", { count: "exact", head: true }).eq("status", "Resolved"),
        supabase.from("tickets").select("*", { count: "exact", head: true })
          .lt("due_at", new Date().toISOString())
          .not("status", "in", '("Resolved","Closed","Canceled")')
      ]);

      for (const result of [myTickets, newTickets, inProgress, resolved, overdue]) {
        if (result.error) throw result.error;
      }
      return {
        myTickets: myTickets.count || 0,
        newTickets: newTickets.count || 0,
        inProgress: inProgress.count || 0,
        resolved: resolved.count || 0,
        overdue: overdue.count || 0,
      };
    }, "Chargement des métriques");

    if (metricsError) {
      setMetricsFailed(true);
      showError(metricsError);
    } else if (metricsData) {
      setMetricsFailed(false);
      setMetrics(metricsData);
    }

    // 5. Récupération des tickets récents
    const { data: ticketsData, error: ticketsError } = await safeAsync(async () => {
      const result = await supabase
        .from("tickets")
        .select(`
          *,
          requester:profiles!tickets_requester_id_fkey(full_name),
          assignee:profiles!tickets_assignee_id_fkey(full_name),
          category:categories(name)
        `)
        .order("created_at", { ascending: false })
        .limit(5);
      
      if (result.error) throw result.error;
      return result.data;
    }, "Chargement des tickets récents");

    if (ticketsError) {
      showError(ticketsError);
    } else {
      setRecentTickets(ticketsData || []);
    }

    setLoading(false);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "Critical":
        return "bg-accent text-accent-foreground";
      case "High":
        return "bg-warning text-warning-foreground";
      case "Medium":
        return "bg-primary text-primary-foreground";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "New":
        return "bg-primary text-primary-foreground";
      case "In_Progress":
        return "bg-warning text-warning-foreground";
      case "Resolved":
        return "bg-success text-success-foreground";
      case "Closed":
        return "bg-muted text-muted-foreground";
      default:
        return "bg-secondary text-secondary-foreground";
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Chargement du tableau de bord...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col xl:flex-row gap-5 xl:justify-between xl:items-center mb-8 rounded-2xl border bg-card p-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Tableau de bord</h1>
            <p className="text-muted-foreground mt-1">
              Bienvenue, <span dangerouslySetInnerHTML={{ __html: escapeHtml(profile?.full_name || '') }} />
            </p>
          </div>
          {!isSupervisor && (
            <div className="flex gap-2 flex-wrap">
              <Button onClick={() => navigate("/fiches")} variant="outline">
                Répertoire des Fiches
              </Button>
              <Button onClick={() => navigate("/fiche-retour-materiel")} variant="outline">
                Retour Matériel
              </Button>
              <Button onClick={() => navigate("/fiche-depart-teletravail")} variant="outline">
                Départ Télétravail
              </Button>
              <Button onClick={() => navigate("/fiche-demission")} variant="outline">
                Démission
              </Button>
              <Button onClick={() => navigate("/tickets/new")} size="lg">
                <Plus className="mr-2 h-4 w-4" />
                Nouveau ticket
              </Button>
            </div>
          )}
        </div>

        {/* Show only new ticket button for supervisors */}
        {isSupervisor ? (
          <Card>
            <CardHeader>
              <CardTitle>Créer un ticket</CardTitle>
              <CardDescription>Cliquez ci-dessous pour créer un nouveau ticket</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center py-8">
              <Button onClick={() => navigate("/tickets/new")} size="lg" className="h-24 px-4 sm:px-12 max-w-full">
                <Plus className="mr-2 h-6 w-6" />
                <span className="text-xl">Nouveau ticket</span>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Metrics Cards */}
            {metricsFailed && <p role="alert" className="mb-4 text-destructive">Les indicateurs sont indisponibles. Actualisez la page pour réessayer.</p>}
            <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-5 gap-4 mb-8">
          <Card className="rounded-xl shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate("/tickets")}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Tickets accessibles</CardTitle>
              <Ticket className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metricsFailed ? "—" : metrics.myTickets}</div>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate("/tickets?status=New")}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Nouveaux</CardTitle>
              <Clock className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metricsFailed ? "—" : metrics.newTickets}</div>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate("/tickets?status=In_Progress")}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">En cours</CardTitle>
              <AlertTriangle className="h-4 w-4 text-warning" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metricsFailed ? "—" : metrics.inProgress}</div>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate("/tickets?status=Resolved")}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Résolus</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metricsFailed ? "—" : metrics.resolved}</div>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm hover:shadow-md transition-shadow cursor-pointer border-accent" onClick={() => navigate("/tickets?overdue=true")}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">En retard SLA</CardTitle>
              <XCircle className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-accent">{metricsFailed ? "—" : metrics.overdue}</div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Tickets */}
        <Card>
          <CardHeader>
            <CardTitle>Tickets récents</CardTitle>
            <CardDescription>5 derniers tickets accessibles</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {recentTickets.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  Aucun ticket pour le moment
                </p>
              ) : (
                recentTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 rounded-lg border border-border hover:bg-accent/5 cursor-pointer transition-colors"
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                  >
                    <div className="space-y-1 flex-1">
                      <p className="text-lg font-semibold" dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.title) }} />
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs text-muted-foreground" dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.code) }} />
                        <Badge className={getPriorityColor(ticket.priority)} variant="secondary">
                          {ticket.priority}
                        </Badge>
                        <Badge className={getStatusColor(ticket.status)} variant="outline">
                          {ticket.status.replace("_", " ")}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Catégorie: <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.category?.name || "Non classé") }} />
                      </p>
                    </div>
                    <div className="text-right text-sm text-muted-foreground">
                      <p>Assigné à: <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.assignee?.full_name || "Non assigné") }} /></p>
                      <p className="text-xs">
                        {new Date(ticket.created_at).toLocaleDateString("fr-FR")}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
          </>
        )}
      </div>
    </div>
  );
}
