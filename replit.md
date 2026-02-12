# Driver Fatigue Detection System

## Overview
A real-time driver drowsiness monitoring web application that uses webcam-based facial landmark detection to calculate Eye Aspect Ratio (EAR) and trigger voice alerts when fatigue is detected.

## Architecture
- **Frontend**: React + TypeScript + Vite + Tailwind CSS + shadcn/ui
- **Backend**: Express.js + TypeScript
- **Database**: PostgreSQL via Drizzle ORM
- **Face Detection**: MediaPipe Face Landmarker (client-side, browser-based)
- **Voice Alerts**: OpenAI TTS via Replit AI Integrations
- **Routing**: wouter (frontend), Express (backend)
- **Data Fetching**: @tanstack/react-query

## Key Features
- Real-time webcam face mesh detection with EAR calculation
- Drowsiness alert when EAR < 0.25 for 15 consecutive frames
- Voice alerts via OpenAI text-to-speech
- GPS coordinate tracking via browser Geolocation API
- Session management with start/stop detection
- Event logging with 10-second debounce
- Dashboard with live stats and recent events
- History page with session and event tables

## Project Structure
- `shared/schema.ts` - Database schema (fatigueEvents, detectionSessions tables)
- `shared/routes.ts` - API contract and type definitions
- `server/routes.ts` - Express API route handlers
- `server/storage.ts` - DatabaseStorage class (IStorage interface)
- `server/db.ts` - PostgreSQL connection via drizzle-orm/node-postgres
- `server/replit_integrations/audio/` - OpenAI TTS integration
- `client/src/pages/dashboard.tsx` - Main monitoring dashboard
- `client/src/pages/history.tsx` - Event/session history view
- `client/src/App.tsx` - App shell with navigation

## Technical Parameters
- EAR threshold: 0.25
- Consecutive frames for alert: 15
- Event logging debounce: 10 seconds
- MediaPipe eye landmark indices: Left [33,160,158,133,153,144], Right [362,385,387,263,373,380]

## User Preferences
- Dark monitoring theme (dark blues/grays)
- No sidebar - top navigation with tabs
- Browser-based approach (no Python/OpenCV)
