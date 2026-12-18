import type { Tables } from "@/integrations/supabase/types";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/Navbar";
import { Plus, Search, Filter } from "lucide-react";
import { toast } from "sonner";
import { showError, safeAsync } from "@/utils/errorHandler";
import { escapeHtml, sanitizeString } from "@/utils/sanitizer";

type Ticket = Omit<Tables<"tickets">,"status"|"priority"> & {status:string;priority:string;requester:{full_name:string}|null;assignee:{full_name:string}|null;category:{name:string}|null};
export default function TicketsList() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get("overdue") === "true");

  useEffect(() => { setStatusFilter(searchParams.get("status") || "all"); setOverdueOnly(searchParams.get("overdue") === "true"); }, [searchParams]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    fetchTickets();
  }, [statusFilter, priorityFilter]);
  const isOverdue = (ticket: Ticket) => Boolean(ticket.due_at && !["Resolved", "Closed", "Canceled"].includes(ticket.status) && new Date(ticket.due_at).getTime() < now);

  const fetchTickets = async () => {
    try {
      // Get user with error handling
      const { data: user, error: userError } = await safeAsync(async () => {
        const result = await supabase.auth.getUser();
        if (result.error) throw result.error;
        if (!result.data.user) throw new Error("Non authentifié");
        return result.data.user;
      }, "Authentification");

      if (userError || !user) return;

      // Build query with filters
      let query = supabase
        .from("tickets")
        .select(`
          *,
          requester:profiles!tickets_requester_id_fkey(full_name),
          assignee:profiles!tickets_assignee_id_fkey(full_name),
          category:categories(name)
        `)
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter as Tables<"tickets">["status"]);
      }

      if (priorityFilter !== "all") {
        query = query.eq("priority", priorityFilter as Tables<"tickets">["priority"]);
      }


      // Execute query with error handling
      const { data, error: ticketsError } = await safeAsync(async () => {
        const result = await query;
        if (result.error) throw result.error;
        return result.data;
      }, "Chargement des tickets");

      if (ticketsError) {
        showError(ticketsError, "Chargement des tickets");
        return;
      }

      // Sanitize ticket data
      const sanitizedTickets = (data || []).map(ticket => ({
        ...ticket,
        code: sanitizeString(ticket.code || ""),
        title: sanitizeString(ticket.title || ""),
        priority: sanitizeString(ticket.priority || ""),
        status: sanitizeString(ticket.status || ""),
        requester: ticket.requester ? {
          full_name: sanitizeString(ticket.requester.full_name || "")
        } : null,
        assignee: ticket.assignee ? {
          full_name: sanitizeString(ticket.assignee.full_name || "")
        } : null,
        category: ticket.category ? {
          name: sanitizeString(ticket.category.name || "")
        } : null,
      }));

      setTickets(sanitizedTickets);
    } catch (error) {
      showError(error, "Chargement des tickets");
    } finally {
      setLoading(false);
    }
  };

  const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const normalizePhone = (value: unknown) => String(value ?? "").replace(/\D/g, "").replace(/^221(?=\d{9}$)/, "");
  const term = normalize(searchTerm);
  const phoneTerm = /^[+\d\s().-]+$/.test(searchTerm.trim()) ? normalizePhone(searchTerm) : "";
  const filteredTickets = tickets.filter((ticket) => {
    if (overdueOnly && !isOverdue(ticket)) return false;
    if (!term) return true;
    const metadata = ticket.metadata && typeof ticket.metadata === "object" && !Array.isArray(ticket.metadata) ? ticket.metadata : {};
    const values = [ticket.id, ticket.code, ticket.title, ticket.requester?.full_name,
      ticket.assignee?.full_name, [metadata.prenom, metadata.nom].filter(Boolean).join(" "),
      ...Object.values(metadata).filter(value => typeof value === "string" || typeof value === "number")];
    return values.some(value => normalize(value).includes(term)) ||
      Boolean(phoneTerm && Object.entries(metadata).some(([key, value]) =>
        /tel|phone|sim|numero/i.test(key) && normalizePhone(value).includes(phoneTerm)));
  });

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
          <p className="text-muted-foreground">Chargement des tickets...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row gap-4 sm:justify-between sm:items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold">Mes Tickets</h1>
            <p className="text-muted-foreground mt-1">
              Gérez vos demandes d'assistance
            </p>
          </div>
          <Button onClick={() => navigate("/tickets/new")} size="lg">
            <Plus className="mr-2 h-4 w-4" />
            Nouveau ticket
          </Button>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center">
              <Filter className="mr-2 h-5 w-5" />
              Filtres
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label="Rechercher un ticket"
                  placeholder="Nom, téléphone, SIM, ID, titre..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="New">Nouveau</SelectItem>
                  <SelectItem value="Triaged">Trié</SelectItem>
                  <SelectItem value="In_Progress">En cours</SelectItem>
                  <SelectItem value="Pending_User">En attente utilisateur</SelectItem>
                  <SelectItem value="Resolved">Résolu</SelectItem>
                  <SelectItem value="Closed">Fermé</SelectItem>
                </SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Priorité" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les priorités</SelectItem>
                  <SelectItem value="Low">Basse</SelectItem>
                  <SelectItem value="Medium">Moyenne</SelectItem>
                  <SelectItem value="High">Haute</SelectItem>
                  <SelectItem value="Critical">Critique</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button type="button" variant={overdueOnly ? "default" : "outline"} aria-pressed={overdueOnly} onClick={() => setOverdueOnly(!overdueOnly)}>En retard SLA</Button>
              <Button type="button" variant="ghost" onClick={() => { setSearchParams({}); setSearchTerm(""); setStatusFilter("all"); setPriorityFilter("all"); setOverdueOnly(false); }}>Réinitialiser les filtres</Button>
              <span className="text-sm text-muted-foreground" aria-live="polite">{filteredTickets.length} ticket(s) affiché(s)</span>
            </div>
          </CardContent>
        </Card>

        {/* Tickets List */}
        <Card>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {filteredTickets.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">
                  Aucun ticket trouvé
                </p>
              ) : (
                filteredTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="p-6 hover:bg-accent/5 cursor-pointer transition-colors"
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                  >
                    <div className="flex flex-col sm:flex-row gap-3 sm:items-start sm:justify-between">
                      <div className="space-y-2 flex-1">
                        <p className="text-lg font-semibold">
                          <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.title) }} />
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                          <p className="text-xs text-muted-foreground">
                            <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.code) }} />
                          </p>
                          <Badge className={getPriorityColor(ticket.priority)} variant="secondary">
                            <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.priority) }} />
                          </Badge>
                          <Badge className={getStatusColor(ticket.status)} variant="outline">
                            <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.status.replace("_", " ")) }} />
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                          <span>Catégorie: <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.category?.name || "Non classé") }} /></span>
                          <span>•</span>
                          <span>Assigné à: <span dangerouslySetInnerHTML={{ __html: escapeHtml(ticket.assignee?.full_name || "Non assigné") }} /></span>
                        </div>
                      </div>
                      <div className="text-right text-sm text-muted-foreground">
                        <p>Créé le {new Date(ticket.created_at).toLocaleDateString("fr-FR")}</p>
                        {ticket.due_at && (
                          <p className={isOverdue(ticket) ? "text-destructive font-semibold" : ""}>
                            {isOverdue(ticket) ? "En retard SLA — " : "Échéance : "}{new Date(ticket.due_at).toLocaleString("fr-FR")}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
