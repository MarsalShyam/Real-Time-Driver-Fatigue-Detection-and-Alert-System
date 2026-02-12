import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock, Activity, AlertTriangle, MapPin } from "lucide-react";
import type { FatigueEvent, DetectionSession } from "@shared/schema";

export default function History() {
  const { data: events, isLoading: eventsLoading } = useQuery<FatigueEvent[]>({
    queryKey: ["/api/fatigue-events"],
  });

  const { data: sessions, isLoading: sessionsLoading } = useQuery<DetectionSession[]>({
    queryKey: ["/api/sessions"],
  });

  return (
    <div className="p-4 space-y-4 max-w-7xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            Session History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {sessionsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : sessions && sessions.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Driver</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Ended</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Alerts</TableHead>
                    <TableHead>Avg EAR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((session) => {
                    const started = new Date(session.startedAt);
                    const ended = session.endedAt ? new Date(session.endedAt) : null;
                    const durationMs = ended ? ended.getTime() - started.getTime() : 0;
                    const durationMin = Math.round(durationMs / 60000);

                    return (
                      <TableRow key={session.id} data-testid={`row-session-${session.id}`}>
                        <TableCell className="font-medium">{session.driverName}</TableCell>
                        <TableCell className="text-sm">
                          {started.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-sm">
                          {ended ? ended.toLocaleString() : (
                            <Badge variant="default" className="text-xs">Active</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {ended ? `${durationMin} min` : "-"}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {session.totalAlerts > 0 && (
                              <AlertTriangle className="w-3 h-3 text-destructive" />
                            )}
                            <span data-testid={`text-session-alerts-${session.id}`}>
                              {session.totalAlerts}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {session.avgEar?.toFixed(3) ?? "N/A"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm py-4 text-center">
              No sessions recorded yet
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="w-5 h-5" />
            All Fatigue Events
          </CardTitle>
        </CardHeader>
        <CardContent>
          {eventsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : events && events.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Driver</TableHead>
                    <TableHead>EAR Value</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>GPS Location</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => (
                    <TableRow key={event.id} data-testid={`row-event-${event.id}`}>
                      <TableCell className="text-sm">
                        {new Date(event.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-medium">{event.driverName}</TableCell>
                      <TableCell className="font-mono text-sm">
                        {event.earValue.toFixed(3)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={event.fatigueDetected ? "destructive" : "default"}
                          className="text-xs"
                        >
                          {event.fatigueDetected ? "Drowsy" : "Normal"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {event.latitude && event.longitude ? (
                          <div className="flex items-center gap-1 text-sm font-mono">
                            <MapPin className="w-3 h-3 text-muted-foreground" />
                            {event.latitude.toFixed(4)}, {event.longitude.toFixed(4)}
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-sm">N/A</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm py-4 text-center">
              No fatigue events recorded yet
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
