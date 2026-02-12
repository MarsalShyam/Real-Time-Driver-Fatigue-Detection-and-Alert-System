import { useEffect, useRef, useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Camera,
  CameraOff,
  Activity,
  AlertTriangle,
  MapPin,
  Eye,
  BarChart3,
  Shield,
  ShieldAlert,
  Wifi,
  WifiOff,
  Navigation,
} from "lucide-react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import type { FatigueEvent } from "@shared/schema";
import type { StatsResponse } from "@shared/routes";

const LEFT_EYE = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE = [362, 385, 387, 263, 373, 380];
const EAR_THRESHOLD = 0.25;
const CONSECUTIVE_FRAMES = 15;
const DEBOUNCE_MS = 10000;

function distance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): number {
  return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);
}

function calculateEAR(landmarks: { x: number; y: number }[], indices: number[]): number {
  const p1 = landmarks[indices[0]];
  const p2 = landmarks[indices[1]];
  const p3 = landmarks[indices[2]];
  const p4 = landmarks[indices[3]];
  const p5 = landmarks[indices[4]];
  const p6 = landmarks[indices[5]];

  const vertical1 = distance(p2, p6);
  const vertical2 = distance(p3, p5);
  const horizontal = distance(p1, p4);

  if (horizontal === 0) return 0;
  return (vertical1 + vertical2) / (2 * horizontal);
}

export default function Dashboard() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const animationFrameRef = useRef<number>(0);
  const drowsyFrameCountRef = useRef(0);
  const lastAlertTimeRef = useRef(0);
  const sessionIdRef = useRef<number | null>(null);
  const alertCountRef = useRef(0);
  const earSumRef = useRef(0);
  const earCountRef = useRef(0);

  const [isDetecting, setIsDetecting] = useState(false);
  const [driverName, setDriverName] = useState("Driver");
  const [earValue, setEarValue] = useState<number>(0);
  const [isDrowsy, setIsDrowsy] = useState(false);
  const [webcamConnected, setWebcamConnected] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsAvailable, setGpsAvailable] = useState(false);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);

  const { data: stats, isLoading: statsLoading } = useQuery<StatsResponse>({
    queryKey: ["/api/fatigue-events/stats"],
    refetchInterval: 5000,
  });

  const createEventMutation = useMutation({
    mutationFn: async (data: {
      earValue: number;
      fatigueDetected: boolean;
      driverName: string;
      latitude: number | null;
      longitude: number | null;
    }) => {
      const res = await apiRequest("POST", "/api/fatigue-events", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fatigue-events/stats"] });
    },
  });

  const createSessionMutation = useMutation({
    mutationFn: async (data: { driverName: string }) => {
      const res = await apiRequest("POST", "/api/sessions", data);
      return res.json();
    },
  });

  const updateSessionMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Record<string, unknown> }) => {
      const res = await apiRequest("PUT", `/api/sessions/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sessions"] });
    },
  });

  const voiceAlertMutation = useMutation({
    mutationFn: async (message: string) => {
      const res = await apiRequest("POST", "/api/alerts/voice", { message });
      return res.json();
    },
    onSuccess: (data: { audioBase64: string }) => {
      try {
        const audioData = atob(data.audioBase64);
        const bytes = new Uint8Array(audioData.length);
        for (let i = 0; i < audioData.length; i++) {
          bytes[i] = audioData.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "audio/mp3" });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.play().catch(() => { });
        audio.onended = () => URL.revokeObjectURL(url);
      } catch {
        // ignore audio errors
      }
    },
  });

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setGpsAvailable(true);
        },
        () => {
          setGpsAvailable(false);
        }
      );

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setGpsAvailable(true);
        },
        () => { }
      );

      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, []);

  const initFaceLandmarker = useCallback(async () => {
    if (faceLandmarkerRef.current || modelLoading) return;
    setModelLoading(true);
    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
      );
      const landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "GPU",
        },
        outputFaceBlendshapes: false,
        runningMode: "VIDEO",
        numFaces: 1,
      });
      faceLandmarkerRef.current = landmarker;
      setModelLoaded(true);
    } catch (err) {
      console.error("Failed to load face landmarker:", err);
    } finally {
      setModelLoading(false);
    }
  }, [modelLoading]);

  const startWebcam = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setWebcamConnected(true);
      }
    } catch {
      setWebcamConnected(false);
    }
  }, []);

  const stopWebcam = useCallback(() => {
    if (videoRef.current?.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setWebcamConnected(false);
  }, []);

  const detectFrame = useCallback(() => {
    if (!faceLandmarkerRef.current || !videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx || video.readyState < 2) {
      animationFrameRef.current = requestAnimationFrame(detectFrame);
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const now = performance.now();
    const results = faceLandmarkerRef.current.detectForVideo(video, now);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (results.faceLandmarks && results.faceLandmarks.length > 0) {
      const landmarks = results.faceLandmarks[0];

      ctx.fillStyle = "rgba(0, 200, 255, 0.4)";
      for (const lm of landmarks) {
        ctx.beginPath();
        ctx.arc(lm.x * canvas.width, lm.y * canvas.height, 1, 0, 2 * Math.PI);
        ctx.fill();
      }

      const drawEyeOutline = (indices: number[]) => {
        ctx.strokeStyle = "rgba(0, 255, 100, 0.8)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < indices.length; i++) {
          const pt = landmarks[indices[i]];
          const x = pt.x * canvas.width;
          const y = pt.y * canvas.height;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      };

      drawEyeOutline(LEFT_EYE);
      drawEyeOutline(RIGHT_EYE);

      const leftEAR = calculateEAR(landmarks, LEFT_EYE);
      const rightEAR = calculateEAR(landmarks, RIGHT_EYE);
      const avgEAR = (leftEAR + rightEAR) / 2;

      setEarValue(avgEAR);

      earSumRef.current += avgEAR;
      earCountRef.current += 1;

      if (avgEAR < EAR_THRESHOLD) {
        drowsyFrameCountRef.current += 1;

        if (drowsyFrameCountRef.current >= CONSECUTIVE_FRAMES) {
          setIsDrowsy(true);

          const currentTime = Date.now();
          // if (currentTime - lastAlertTimeRef.current > DEBOUNCE_MS) {
          //   lastAlertTimeRef.current = currentTime;
          //   alertCountRef.current += 1;

          //   createEventMutation.mutate({
          //     earValue: avgEAR,
          //     fatigueDetected: true,
          //     driverName,
          //     latitude: gpsCoords?.lat ?? null,
          //     longitude: gpsCoords?.lng ?? null,
          //   });

          //   voiceAlertMutation.mutate(
          //     "Warning! Driver fatigue detected. Please take a break."
          //   );
          // }
          if (currentTime - lastAlertTimeRef.current > DEBOUNCE_MS) {
            lastAlertTimeRef.current = currentTime;
            alertCountRef.current += 1;

            createEventMutation.mutate({
              earValue: avgEAR,
              fatigueDetected: true,
              driverName,
              latitude: gpsCoords?.lat ?? null,
              longitude: gpsCoords?.lng ?? null,
            });

            const speech = new SpeechSynthesisUtterance(
              "Warning! Driver fatigue detected. Please take a break."
            );
            speech.rate = 1;
            speech.pitch = 1;
            speech.volume = 1;

            window.speechSynthesis.speak(speech);
          }

        }
      } else {
        drowsyFrameCountRef.current = 0;
        setIsDrowsy(false);
      }
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.font = "16px Inter, sans-serif";
      ctx.fillText("No face detected", 10, 30);
    }

    animationFrameRef.current = requestAnimationFrame(detectFrame);
  }, [driverName, gpsCoords, createEventMutation, voiceAlertMutation]);

  const startDetection = useCallback(async () => {
    await initFaceLandmarker();
    await startWebcam();

    const session = await createSessionMutation.mutateAsync({ driverName });
    sessionIdRef.current = session.id;
    alertCountRef.current = 0;
    earSumRef.current = 0;
    earCountRef.current = 0;
    drowsyFrameCountRef.current = 0;
    lastAlertTimeRef.current = 0;

    setIsDetecting(true);
  }, [driverName, initFaceLandmarker, startWebcam, createSessionMutation]);

  const stopDetection = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    stopWebcam();
    setIsDetecting(false);
    setIsDrowsy(false);
    setEarValue(0);
    drowsyFrameCountRef.current = 0;

    if (sessionIdRef.current) {
      const avgEar = earCountRef.current > 0 ? earSumRef.current / earCountRef.current : 0;
      updateSessionMutation.mutate({
        id: sessionIdRef.current,
        data: {
          totalAlerts: alertCountRef.current,
          avgEar,
          endedAt: new Date().toISOString(),
        },
      });
      sessionIdRef.current = null;
    }
  }, [stopWebcam, updateSessionMutation]);

  useEffect(() => {
    if (isDetecting && webcamConnected && modelLoaded) {
      animationFrameRef.current = requestAnimationFrame(detectFrame);
    }
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isDetecting, webcamConnected, modelLoaded, detectFrame]);

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      stopWebcam();
    };
  }, [stopWebcam]);

  const earPercent = Math.min(Math.max(earValue * 200, 0), 100);

  return (
    <div className="p-4 space-y-4 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Card className={isDrowsy ? "animate-pulse-red" : ""}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Camera className="w-5 h-5" />
                Live Camera Feed
              </CardTitle>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  variant={webcamConnected ? "default" : "secondary"}
                  data-testid="badge-webcam-status"
                >
                  {webcamConnected ? (
                    <Wifi className="w-3 h-3 mr-1" />
                  ) : (
                    <WifiOff className="w-3 h-3 mr-1" />
                  )}
                  {webcamConnected ? "Connected" : "Disconnected"}
                </Badge>
                <Badge
                  variant={gpsAvailable ? "default" : "secondary"}
                  data-testid="badge-gps-status"
                >
                  <Navigation className="w-3 h-3 mr-1" />
                  {gpsAvailable ? "GPS Active" : "No GPS"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="relative bg-black rounded-md overflow-hidden aspect-video">
                <video
                  ref={videoRef}
                  className="w-full h-full object-cover"
                  playsInline
                  muted
                  data-testid="video-webcam"
                />
                <canvas
                  ref={canvasRef}
                  className="absolute inset-0 w-full h-full"
                  data-testid="canvas-overlay"
                />
                {!webcamConnected && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center text-muted-foreground">
                      <CameraOff className="w-12 h-12 mx-auto mb-2" />
                      <p>Camera not active</p>
                      <p className="text-sm">Click Start Detection to begin</p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <BarChart3 className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">Total Events</span>
                </div>
                <p className="text-2xl font-bold" data-testid="text-total-events">
                  {statsLoading ? "-" : (stats?.totalEvents ?? 0)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle className="w-4 h-4 text-destructive" />
                  <span className="text-sm text-muted-foreground">Total Alerts</span>
                </div>
                <p className="text-2xl font-bold" data-testid="text-total-alerts">
                  {statsLoading ? "-" : (stats?.totalAlerts ?? 0)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Eye className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">Avg EAR</span>
                </div>
                <p className="text-2xl font-bold" data-testid="text-avg-ear">
                  {statsLoading ? "-" : (stats?.avgEar?.toFixed(3) ?? "N/A")}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <MapPin className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">GPS Location</span>
                </div>
                <p className="text-sm font-mono" data-testid="text-gps-coords">
                  {gpsCoords
                    ? `${gpsCoords.lat.toFixed(4)}, ${gpsCoords.lng.toFixed(4)}`
                    : "Unavailable"}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Recent Fatigue Events</CardTitle>
            </CardHeader>
            <CardContent>
              {stats?.recentEvents && stats.recentEvents.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Time</TableHead>
                        <TableHead>EAR Value</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Location</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stats.recentEvents.map((event: FatigueEvent) => (
                        <TableRow key={event.id} data-testid={`row-event-${event.id}`}>
                          <TableCell className="text-sm">
                            {new Date(event.createdAt).toLocaleString()}
                          </TableCell>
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
                          <TableCell className="text-sm font-mono">
                            {event.latitude && event.longitude
                              ? `${event.latitude.toFixed(4)}, ${event.longitude.toFixed(4)}`
                              : "N/A"}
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

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Activity className="w-5 h-5" />
                Detection Controls
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">
                  Driver Name
                </label>
                <Input
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Enter driver name"
                  disabled={isDetecting}
                  data-testid="input-driver-name"
                />
              </div>

              <Button
                className="w-full"
                variant={isDetecting ? "destructive" : "default"}
                onClick={isDetecting ? stopDetection : startDetection}
                disabled={modelLoading || createSessionMutation.isPending}
                data-testid="button-toggle-detection"
              >
                {modelLoading ? (
                  "Loading Model..."
                ) : isDetecting ? (
                  <>
                    <CameraOff className="w-4 h-4 mr-2" />
                    Stop Detection
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4 mr-2" />
                    Start Detection
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          <Card className={isDrowsy ? "animate-pulse-red" : ""}>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                {isDrowsy ? (
                  <ShieldAlert className="w-5 h-5 text-destructive" />
                ) : (
                  <Shield className="w-5 h-5 text-green-500" />
                )}
                Fatigue Status
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-center">
                <Badge
                  variant={isDrowsy ? "destructive" : "default"}
                  className="text-lg px-4 py-1"
                  data-testid="badge-fatigue-status"
                >
                  {isDrowsy ? "DROWSY - ALERT!" : "Normal"}
                </Badge>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-muted-foreground">EAR Value</span>
                  <span className="text-sm font-mono font-bold" data-testid="text-ear-value">
                    {earValue.toFixed(3)}
                  </span>
                </div>
                <Progress
                  value={earPercent}
                  className="h-3"
                  data-testid="progress-ear"
                />
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-muted-foreground">Closed (0)</span>
                  <span className="text-xs text-destructive font-medium">
                    Threshold: {EAR_THRESHOLD}
                  </span>
                  <span className="text-xs text-muted-foreground">Open (0.5)</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="text-muted-foreground">Consecutive frames:</div>
                <div className="font-mono text-right" data-testid="text-drowsy-frames">
                  {drowsyFrameCountRef.current} / {CONSECUTIVE_FRAMES}
                </div>
                <div className="text-muted-foreground">Session alerts:</div>
                <div className="font-mono text-right" data-testid="text-session-alerts">
                  {alertCountRef.current}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <MapPin className="w-5 h-5" />
                GPS Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge
                    variant={gpsAvailable ? "default" : "secondary"}
                    data-testid="badge-gps-detail-status"
                  >
                    {gpsAvailable ? "Active" : "Unavailable"}
                  </Badge>
                </div>
                {gpsCoords && (
                  <>
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-muted-foreground">Latitude:</span>
                      <span className="font-mono" data-testid="text-latitude">
                        {gpsCoords.lat.toFixed(6)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-muted-foreground">Longitude:</span>
                      <span className="font-mono" data-testid="text-longitude">
                        {gpsCoords.lng.toFixed(6)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
