import React, { useEffect, useRef, useState } from "react";
import type { AgentRuntimeState, AgentState, RoleProfile } from "@vo/shared";
import {
  findPath,
  GRID_COLS,
  GRID_ROWS,
  IDLE_SPOTS,
  pixelToTile,
  ROLE_STATIONS,
  SERVER_RACK_BOUNDS,
  TILE_SIZE,
  tileToPixel,
  type GridPoint
} from "./pathfinding";
import {
  buildOfficeBackgroundCanvas,
  drawDeskForegroundAndMonitor,
  drawServerRack,
  type LightingMode
} from "./pixelOfficeBg";
import {
  drawFlyingTicket,
  drawPixelCharacter,
  drawPixelSpeechBubble,
  type FacingDir
} from "./pixelSprites";
import {
  pickBanter,
  pickServerCheckLine,
  SERVER_CHECK_SPOT,
  SOCIAL_PAIR_SPOTS
} from "./idleSocial";
import {
  createInitialCat,
  drawLivingAtmosphere,
  drawLiveWhiteboard,
  drawTvPulse,
  drawWallClock,
  updateAndDrawOfficeCat,
  type OfficeCatState,
  type OfficeTheme
} from "./officeAtmosphere";

interface OfficeCanvasProps {
  roles: RoleProfile[];
  agents: AgentRuntimeState[];
  taskCounts: { queued: number; running: number; completed: number };
  selectedRoleId: string | null;
  followRoleId: string | null;
  serverRackOpen: boolean;
  reducedMotion: boolean;
  lightingMode: LightingMode;
  officeTheme: OfficeTheme;
  cameraResetSeq: number;
  onSelectRole: (roleId: string | null) => void;
  onClickServerRack: () => void;
  onPetCat: () => void;
  onCameraActiveChange: (active: boolean) => void;
}

interface AgentMotion {
  x: number;
  y: number;
  facing: FacingDir;
  arrivalFacing: FacingDir;
  path: GridPoint[];
  walkPhase: number;
  hasCoffee: boolean;
  idleChatText: string | null;
  idleChatUntil: number;
  socialBusyUntil: number;
  lastState: AgentState;
  lastTargetRole: string | null;
  nextIdleRoamAt: number;
  returningFromHandoffAt: number | null;
}

interface ActiveSocialSession {
  kind: "pair" | "server_check";
  roleA: string;
  roleB?: string;
  lineA: string;
  lineB?: string;
  phase: "walking" | "speakA" | "speakB";
  phaseUntil: number;
}

interface FlyingTicket {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  label: string;
  startedAt: number;
  durationMs: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

const CANVAS_W = GRID_COLS * TILE_SIZE; // 1120
const CANVAS_H = GRID_ROWS * TILE_SIZE; // 672
const WALK_SPEED_PX_SEC = 135;

export const OfficeCanvas: React.FC<OfficeCanvasProps> = ({
  roles,
  agents,
  taskCounts,
  selectedRoleId,
  followRoleId,
  serverRackOpen,
  reducedMotion,
  lightingMode,
  officeTheme,
  cameraResetSeq,
  onSelectRole,
  onClickServerRack,
  onPetCat,
  onCameraActiveChange
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const motionsRef = useRef<Map<string, AgentMotion>>(new Map());
  const ticketsRef = useRef<FlyingTicket[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const socialSessionRef = useRef<ActiveSocialSession | null>(null);
  const nextSocialAtRef = useRef<number>(performance.now() + 3500);
  const catRef = useRef<OfficeCatState>(createInitialCat());
  const camRef = useRef({ zoom: 1, panX: 0, panY: 0, targetZoom: 1, targetPanX: 0, targetPanY: 0 });
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; origPanX: number; origPanY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0
  });
  const [hoveredRoleId, setHoveredRoleId] = useState<string | null>(null);
  const [hoveredServerRack, setHoveredServerRack] = useState(false);

  // Reset camera when requested
  useEffect(() => {
    if (cameraResetSeq > 0) {
      camRef.current.targetZoom = 1;
      camRef.current.targetPanX = 0;
      camRef.current.targetPanY = 0;
      onCameraActiveChange(false);
    }
  }, [cameraResetSeq, onCameraActiveChange]);

  // Sync incoming realtime agent state transitions -> pathfinding, flying tickets, confetti
  useEffect(() => {
    const now = performance.now();
    const motions = motionsRef.current;

    for (const agent of agents) {
      const station = ROLE_STATIONS[agent.roleId];
      const fallbackTile = pixelToTile(agent.posX || 520, agent.posY || 315);
      const seatTile = station?.seatTile ?? fallbackTile;

      let m = motions.get(agent.roleId);
      if (!m) {
        const home = tileToPixel(seatTile);
        m = {
          x: home.x,
          y: home.y,
          facing: "down",
          arrivalFacing: "down",
          path: [],
          walkPhase: 0,
          hasCoffee: false,
          idleChatText: null,
          idleChatUntil: 0,
          socialBusyUntil: 0,
          lastState: agent.state,
          lastTargetRole: agent.targetRoleId,
          nextIdleRoamAt: now + 7000 + Math.random() * 8000,
          returningFromHandoffAt: null
        };
        motions.set(agent.roleId, m);
      }

      const stateChanged = m.lastState !== agent.state || m.lastTargetRole !== agent.targetRoleId;
      if (stateChanged) {
        if (agent.state !== "idle") {
          // Instant interrupt of any idle small-talk when real work arrives!
          m.idleChatText = null;
          m.idleChatUntil = 0;
          m.socialBusyUntil = 0;
          m.arrivalFacing = "down";
          if (
            socialSessionRef.current &&
            (socialSessionRef.current.roleA === agent.roleId || socialSessionRef.current.roleB === agent.roleId)
          ) {
            socialSessionRef.current = null;
          }
        }
        if (agent.state === "talking" && agent.targetRoleId && ROLE_STATIONS[agent.targetRoleId]) {
          // Physical walk toward peer's desk + flying task ticket!
          const targetStation = ROLE_STATIONS[agent.targetRoleId];
          const curTile = pixelToTile(m.x, m.y);
          m.path = findPath(curTile, targetStation.interactTile);
          m.hasCoffee = false;
          m.returningFromHandoffAt = now + 3800;

          const targetPx = tileToPixel(targetStation.seatTile);
          ticketsRef.current.push({
            id: `${agent.roleId}-${agent.targetRoleId}-${now}`,
            fromX: m.x,
            fromY: m.y - 36,
            toX: targetPx.x,
            toY: targetPx.y - 36,
            label: "TASK",
            startedAt: now,
            durationMs: 1100
          });
        } else if (agent.state !== "idle") {
          // Return immediately to own desk to work!
          const curTile = pixelToTile(m.x, m.y);
          if (curTile.col !== seatTile.col || curTile.row !== seatTile.row) {
            m.path = findPath(curTile, seatTile);
          }
          m.hasCoffee = false;
          m.returningFromHandoffAt = null;
        }

        // Celebration confetti burst when task completes!
        if (agent.state === "done" && m.lastState !== "done" && !reducedMotion) {
          const colors = ["#22C55E", "#F59E0B", "#38BDF8", "#A855F7", "#F43F5E"];
          for (let i = 0; i < 18; i++) {
            const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.3;
            const speed = 40 + Math.random() * 65;
            particlesRef.current.push({
              x: m.x,
              y: m.y - 45,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 45,
              color: colors[i % colors.length],
              size: 4,
              life: 0,
              maxLife: 0.9 + Math.random() * 0.5
            });
          }
        }

        m.lastState = agent.state;
        m.lastTargetRole = agent.targetRoleId;
      }
    }
  }, [agents, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cacheKey = `${lightingMode}:${officeTheme}`;
    if (!bgCacheRef.current.has(cacheKey)) {
      bgCacheRef.current.set(cacheKey, buildOfficeBackgroundCanvas(lightingMode, officeTheme));
    }

    let rafId = 0;
    let lastTs = performance.now();

    const render = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewW = canvas.clientWidth || window.innerWidth;
      const viewH = canvas.clientHeight || window.innerHeight;
      const targetW = Math.round(viewW * dpr);
      const targetH = Math.round(viewH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      // Edge-to-edge cover scale (zero left/right letterbox!)
      const baseScale = Math.max(viewW / CANVAS_W, viewH / CANVAS_H);

      // Smooth Cinematic Camera follow & lerp
      const cam = camRef.current;
      if (followRoleId) {
        const fm = motionsRef.current.get(followRoleId);
        if (fm) {
          cam.targetZoom = 1.45;
          cam.targetPanX = CANVAS_W / 2 - fm.x;
          cam.targetPanY = CANVAS_H / 2 - (fm.y - 20);
        }
      }
      const lerp = reducedMotion ? 1 : Math.min(1, dt * 8);
      cam.zoom += (cam.targetZoom - cam.zoom) * lerp;
      cam.panX += (cam.targetPanX - cam.panX) * lerp;
      cam.panY += (cam.targetPanY - cam.panY) * lerp;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, viewW, viewH);

      // Apply cover-fill + camera transform centered on the full viewport
      const totalScale = baseScale * cam.zoom;
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(totalScale, totalScale);
      ctx.translate(-CANVAS_W / 2 + cam.panX, -CANVAS_H / 2 + cam.panY);

      // Layer 0: Cached Pixel Art Office Background (Day/Night + Theme)
      const bg = bgCacheRef.current.get(cacheKey);
      if (bg) {
        ctx.drawImage(bg, 0, 0);
      }

      const activeAgentsCount = agents.filter((a) => a.state !== "idle").length;

      // Living Window Weather, Coffee Steam, Realtime Clock, Kanban Whiteboard, & TV Pulse
      drawLivingAtmosphere(ctx, lightingMode, now, reducedMotion);
      drawWallClock(ctx, now);
      drawLiveWhiteboard(ctx, taskCounts);
      drawTvPulse(ctx, activeAgentsCount, now, reducedMotion);

      const roleById = new Map(roles.map((r) => [r.roleId, r]));
      const agentByRoleId = new Map(agents.map((a) => [a.roleId, a]));

      // Idle Social Interactions Director (0 Token: Pantry/Meeting small-talk & Server Rack check)
      if (!reducedMotion) {
        const curSocial = socialSessionRef.current;
        if (curSocial) {
          const mA = motionsRef.current.get(curSocial.roleA);
          const mB = curSocial.roleB ? motionsRef.current.get(curSocial.roleB) : null;
          const agA = agentByRoleId.get(curSocial.roleA);
          const agB = curSocial.roleB ? agentByRoleId.get(curSocial.roleB) : null;

          if (!mA || !agA || agA.state !== "idle" || (curSocial.roleB && (!mB || !agB || agB.state !== "idle"))) {
            socialSessionRef.current = null;
          } else if (curSocial.phase === "walking") {
            const bothArrived = mA.path.length === 0 && (!mB || mB.path.length === 0);
            if (bothArrived) {
              curSocial.phase = "speakA";
              curSocial.phaseUntil = now + 2800;
              mA.idleChatText = curSocial.lineA;
              mA.idleChatUntil = curSocial.phaseUntil;
            }
          } else if (curSocial.phase === "speakA" && now >= curSocial.phaseUntil) {
            mA.idleChatText = null;
            if (curSocial.kind === "pair" && mB && curSocial.lineB) {
              curSocial.phase = "speakB";
              curSocial.phaseUntil = now + 2800;
              mB.idleChatText = curSocial.lineB;
              mB.idleChatUntil = curSocial.phaseUntil;
            } else {
              socialSessionRef.current = null;
              nextSocialAtRef.current = now + 7000 + Math.random() * 5000;
            }
          } else if (curSocial.phase === "speakB" && now >= curSocial.phaseUntil) {
            if (mB) mB.idleChatText = null;
            socialSessionRef.current = null;
            nextSocialAtRef.current = now + 7500 + Math.random() * 6000;
          }
        } else if (now >= nextSocialAtRef.current) {
          const idleRoles = agents
            .filter((a) => {
              const m = motionsRef.current.get(a.roleId);
              return a.state === "idle" && m && m.path.length === 0;
            })
            .map((a) => a.roleId);

          if (idleRoles.length >= 2 && Math.random() < 0.72) {
            // Pair Small-Talk at Pantry or Meeting Table
            const shuffled = idleRoles.slice().sort(() => Math.random() - 0.5);
            const roleA = shuffled[0];
            const roleB = shuffled[1];
            const mA = motionsRef.current.get(roleA)!;
            const mB = motionsRef.current.get(roleB)!;
            const spot = SOCIAL_PAIR_SPOTS[Math.floor(Math.random() * SOCIAL_PAIR_SPOTS.length)];
            const banter = pickBanter(roleA, roleB);

            mA.path = findPath(pixelToTile(mA.x, mA.y), spot.spotA);
            mA.arrivalFacing = spot.facingA;
            mA.hasCoffee = spot.withCoffee;
            mA.socialBusyUntil = now + 14000;

            mB.path = findPath(pixelToTile(mB.x, mB.y), spot.spotB);
            mB.arrivalFacing = spot.facingB;
            mB.hasCoffee = spot.withCoffee;
            mB.socialBusyUntil = now + 14000;

            socialSessionRef.current = {
              kind: "pair",
              roleA,
              roleB,
              lineA: banter.a,
              lineB: banter.b,
              phase: "walking",
              phaseUntil: now + 10000
            };
          } else if (idleRoles.length >= 1) {
            // Server Rack inspection (prefer backend or qa)
            const inspector =
              idleRoles.find((r) => r === "backend" || r === "qa") ??
              idleRoles[Math.floor(Math.random() * idleRoles.length)];
            const mA = motionsRef.current.get(inspector)!;
            mA.path = findPath(pixelToTile(mA.x, mA.y), SERVER_CHECK_SPOT.tile);
            mA.arrivalFacing = SERVER_CHECK_SPOT.facing;
            mA.hasCoffee = false;
            mA.socialBusyUntil = now + 11000;
            socialSessionRef.current = {
              kind: "server_check",
              roleA: inspector,
              lineA: pickServerCheckLine(),
              phase: "walking",
              phaseUntil: now + 8000
            };
          } else {
            nextSocialAtRef.current = now + 5000;
          }
        }
      }

      // Update motion, idle coffee breaks, & typing sparks
      for (const agent of agents) {
        const station = ROLE_STATIONS[agent.roleId];
        const m = motionsRef.current.get(agent.roleId);
        if (!m) continue;
        const homeTile = station?.seatTile ?? pixelToTile(agent.posX || 520, agent.posY || 315);

        if (m.idleChatText && now >= m.idleChatUntil) {
          m.idleChatText = null;
        }

        // Return to desk after handoff chat finishes
        if (m.returningFromHandoffAt && now >= m.returningFromHandoffAt && m.path.length === 0) {
          m.path = findPath(pixelToTile(m.x, m.y), homeTile);
          m.arrivalFacing = "down";
          m.returningFromHandoffAt = null;
        }

        // Idle life: stroll to Pantry / Coffee Corner or back to desk when not in a social chat
        if (
          agent.state === "idle" &&
          m.path.length === 0 &&
          !reducedMotion &&
          now >= m.nextIdleRoamAt &&
          now >= m.socialBusyUntil
        ) {
          const curTile = pixelToTile(m.x, m.y);
          const atHome = curTile.col === homeTile.col && curTile.row === homeTile.row;
          if (atHome) {
            const spot = IDLE_SPOTS[Math.floor(Math.random() * IDLE_SPOTS.length)];
            m.path = findPath(curTile, spot);
            m.arrivalFacing = "down";
            m.hasCoffee = spot.col >= 26;
          } else {
            m.path = findPath(curTile, homeTile);
            m.arrivalFacing = "down";
            m.hasCoffee = false;
          }
          m.nextIdleRoamAt = now + 10000 + Math.random() * 9000;
        }

        // Step along A* path
        if (m.path.length > 0) {
          const nextPx = tileToPixel(m.path[0]);
          const dx = nextPx.x - m.x;
          const dy = nextPx.y - m.y;
          const dist = Math.hypot(dx, dy);
          const step = (reducedMotion ? 9999 : WALK_SPEED_PX_SEC) * dt;

          if (Math.abs(dx) > Math.abs(dy)) {
            m.facing = dx > 0 ? "right" : "left";
          } else if (Math.abs(dy) > 0.5) {
            m.facing = dy > 0 ? "down" : "up";
          }

          if (dist <= step) {
            m.x = nextPx.x;
            m.y = nextPx.y;
            m.path.shift();
            if (m.path.length === 0) {
              m.facing = m.arrivalFacing;
            }
          } else {
            m.x += (dx / dist) * step;
            m.y += (dy / dist) * step;
            m.walkPhase += dt * 1.4;
          }
        }

        // Typing sparks particles when actively coding
        if (station && agent.state === "typing" && m.path.length === 0 && !reducedMotion && Math.random() < 0.14) {
          particlesRef.current.push({
            x: station.monitorPos.x + (Math.random() - 0.5) * 20,
            y: station.monitorPos.y - 10,
            vx: (Math.random() - 0.5) * 24,
            vy: -25 - Math.random() * 25,
            color: Math.random() < 0.5 ? "#4ADE80" : "#38BDF8",
            size: 3,
            life: 0,
            maxLife: 0.55
          });
        }
      }

      // Layer 1: Y-Sorted Characters & Foreground Desks + Monitors
      type Drawable = { sortY: number; draw: () => void };
      const drawables: Drawable[] = [];

      for (const st of Object.values(ROLE_STATIONS)) {
        const ag = agentByRoleId.get(st.roleId);
        const deskBottomY = (st.deskTile.row + st.deskTile.h) * TILE_SIZE;
        drawables.push({
          sortY: deskBottomY,
          draw: () =>
            drawDeskForegroundAndMonitor(
              ctx,
              st.roleId,
              ag?.state ?? "idle",
              now,
              lightingMode === "night"
            )
        });
      }

      for (const agent of agents) {
        const role = roleById.get(agent.roleId);
        const m = motionsRef.current.get(agent.roleId);
        if (!role || !m) continue;
        drawables.push({
          sortY: m.y + 8,
          draw: () =>
            drawPixelCharacter(ctx, role, {
              x: m.x,
              y: m.y,
              facing: m.facing,
              state: m.path.length > 0 && agent.state === "idle" ? "walking" : agent.state,
              isWalking: m.path.length > 0,
              hasCoffee: m.hasCoffee && agent.state === "idle",
              walkPhase: m.walkPhase,
              timeMs: now,
              selected: selectedRoleId === role.roleId,
              hovered: hoveredRoleId === role.roleId,
              reducedMotion
            })
        });
      }

      // Interactive Server Rack inside the office (Y-sorted with desks & characters)
      const errorAgentsCount = agents.filter((a) => a.state === "error").length;
      drawables.push({
        sortY: SERVER_RACK_BOUNDS.y + SERVER_RACK_BOUNDS.h,
        draw: () =>
          drawServerRack(ctx, {
            runningCount: taskCounts.running,
            activeAgentsCount,
            errorCount: errorAgentsCount,
            timeMs: now,
            isNight: lightingMode === "night",
            hovered: hoveredServerRack,
            selected: serverRackOpen
          })
      });

      // Office Cat ("Mochi") Y-sorted inside the office!
      const cat = catRef.current;
      drawables.push({
        sortY: cat.y + 4,
        draw: () => updateAndDrawOfficeCat(ctx, cat, dt, now, reducedMotion)
      });

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (const d of drawables) d.draw();

      // Layer 2: Particles (Typing Sparks & Confetti)
      const aliveParticles: Particle[] = [];
      for (const pt of particlesRef.current) {
        pt.life += dt;
        if (pt.life < pt.maxLife) {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 90 * dt;
          ctx.globalAlpha = Math.max(0, 1 - pt.life / pt.maxLife);
          ctx.fillStyle = pt.color;
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
          aliveParticles.push(pt);
        }
      }
      ctx.globalAlpha = 1;
      particlesRef.current = aliveParticles;

      // Layer 3: Flying Task Tickets during Handoff
      const aliveTickets: FlyingTicket[] = [];
      for (const tk of ticketsRef.current) {
        const prog = (now - tk.startedAt) / tk.durationMs;
        if (prog < 1) {
          const ease = 1 - Math.pow(1 - prog, 3);
          const arcY = Math.sin(prog * Math.PI) * -54;
          const tx = tk.fromX + (tk.toX - tk.fromX) * ease;
          const ty = tk.fromY + (tk.toY - tk.fromY) * ease + arcY;
          drawFlyingTicket(ctx, tx, ty, tk.label);
          aliveTickets.push(tk);
        }
      }
      ticketsRef.current = aliveTickets;

      // Layer 4: Anti-Overlap Speech Bubbles on top (work speech OR 0-token idle banter)
      const bubbles: Array<{ x: number; y: number; text: string; state: AgentRuntimeState["state"]; isBanter: boolean }> = [];
      for (const agent of agents) {
        const m = motionsRef.current.get(agent.roleId);
        if (!m) continue;
        if (agent.state !== "idle" && agent.speechText) {
          bubbles.push({ x: m.x, y: m.y, text: agent.speechText, state: agent.state, isBanter: false });
        } else if (agent.state === "idle" && m.idleChatText) {
          bubbles.push({ x: m.x, y: m.y, text: m.idleChatText, state: "idle", isBanter: true });
        }
      }
      bubbles.sort((a, b) => a.x - b.x);
      let lastBubbleX = -999;
      let lastBubbleY = -999;
      let stagger = 0;
      for (const b of bubbles) {
        if (Math.abs(b.x - lastBubbleX) < 175 && Math.abs(b.y - lastBubbleY) < 48) {
          stagger = stagger === 0 ? -30 : 0;
        } else {
          stagger = 0;
        }
        drawPixelSpeechBubble(ctx, b.x, b.y, b.text, b.state, b.isBanter, stagger, now);
        lastBubbleX = b.x;
        lastBubbleY = b.y + stagger;
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [roles, agents, taskCounts, selectedRoleId, followRoleId, hoveredRoleId, hoveredServerRack, serverRackOpen, reducedMotion, lightingMode, officeTheme]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const viewW = rect.width;
    const viewH = rect.height;
    const baseScale = Math.max(viewW / CANVAS_W, viewH / CANVAS_H);
    const cam = camRef.current;
    const totalScale = baseScale * cam.zoom;

    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      mx: (sx - viewW / 2) / totalScale + CANVAS_W / 2 - cam.panX,
      my: (sy - viewH / 2) / totalScale + CANVAS_H / 2 - cam.panY
    };
  };

  const isPointInServerRack = (mx: number, my: number): boolean => {
    return (
      mx >= SERVER_RACK_BOUNDS.x - 8 &&
      mx <= SERVER_RACK_BOUNDS.x + SERVER_RACK_BOUNDS.w + 8 &&
      my >= SERVER_RACK_BOUNDS.y - 24 &&
      my <= SERVER_RACK_BOUNDS.y + SERVER_RACK_BOUNDS.h + 8
    );
  };

  const isPointOnCat = (mx: number, my: number): boolean => {
    const cat = catRef.current;
    return Math.hypot(mx - cat.x, my - (cat.y - 8)) <= 24;
  };

  const findRoleAtPoint = (mx: number, my: number): string | null => {
    for (const [roleId, m] of motionsRef.current.entries()) {
      const dx = mx - m.x;
      const dy = my - (m.y - 26);
      if (dx * dx + dy * dy <= 38 * 38) {
        return roleId;
      }
    }
    return null;
  };

  return (
    <div className="canvas-shell">
      <canvas
        ref={canvasRef}
        className="office-canvas"
        style={{
          cursor: dragRef.current.active ? "grabbing" : hoveredRoleId || hoveredServerRack ? "pointer" : "grab",
          imageRendering: "pixelated"
        }}
        onWheel={(e) => {
          e.preventDefault();
          const cam = camRef.current;
          const next = Math.max(0.9, Math.min(2.2, cam.targetZoom - e.deltaY * 0.0012));
          cam.targetZoom = next;
          onCameraActiveChange(Math.abs(next - 1) > 0.05 || Math.abs(cam.targetPanX) > 4 || Math.abs(cam.targetPanY) > 4);
        }}
        onMouseDown={(e) => {
          dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            origPanX: camRef.current.targetPanX,
            origPanY: camRef.current.targetPanY
          };
        }}
        onMouseMove={(e) => {
          if (dragRef.current.active) {
            const dx = e.clientX - dragRef.current.startX;
            const dy = e.clientY - dragRef.current.startY;
            if (Math.hypot(dx, dy) > 5) {
              dragRef.current.moved = true;
              const cam = camRef.current;
              cam.targetPanX = Math.max(-360, Math.min(360, dragRef.current.origPanX + dx / cam.zoom));
              cam.targetPanY = Math.max(-240, Math.min(240, dragRef.current.origPanY + dy / cam.zoom));
              onCameraActiveChange(true);
            }
            return;
          }
          const pt = toCanvasCoords(e.clientX, e.clientY);
          if (!pt) return;
          const hitRole = findRoleAtPoint(pt.mx, pt.my);
          setHoveredRoleId(hitRole);
          setHoveredServerRack(!hitRole && (isPointInServerRack(pt.mx, pt.my) || isPointOnCat(pt.mx, pt.my)));
        }}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoveredRoleId(null);
          setHoveredServerRack(false);
        }}
        onClick={(e) => {
          if (dragRef.current.moved) return;
          const pt = toCanvasCoords(e.clientX, e.clientY);
          if (!pt) return;
          const hitRole = findRoleAtPoint(pt.mx, pt.my);
          if (hitRole) {
            onSelectRole(hitRole);
          } else if (isPointOnCat(pt.mx, pt.my)) {
            catRef.current.petHeartsUntil = performance.now() + 1400;
            catRef.current.sleeping = false;
            onPetCat();
          } else if (isPointInServerRack(pt.mx, pt.my)) {
            onClickServerRack();
          } else {
            onSelectRole(null);
          }
        }}
        aria-label="Virtual Office AI Pixel Art 2D Interactive Canvas"
      />
    </div>
  );
};
