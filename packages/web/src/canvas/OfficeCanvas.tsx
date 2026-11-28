import React, { useEffect, useRef, useState } from "react";
import type { AgentRuntimeState, RoleProfile } from "@vo/shared";
import type { OfficeMap, OfficePropPlacement } from "../types";
import { drawAgentCharacter, drawSpeechBubble } from "./characterRenderer";

interface OfficeCanvasProps {
  map: OfficeMap | null;
  roles: RoleProfile[];
  agents: AgentRuntimeState[];
  selectedRoleId: string | null;
  reducedMotion: boolean;
  onSelectRole: (roleId: string) => void;
}

interface LoadedImageEntry {
  img: HTMLImageElement;
  status: "loading" | "loaded" | "error";
}

function drawFallbackProp(ctx: CanvasRenderingContext2D, prop: OfficePropPlacement) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.fillStyle = "#CBD5E1";
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  ctx.fillRect(-24, -22, 48, 22);
  ctx.strokeRect(-24, -22, 48, 22);
  ctx.restore();
}

export const OfficeCanvas: React.FC<OfficeCanvasProps> = ({
  map,
  roles,
  agents,
  selectedRoleId,
  reducedMotion,
  onSelectRole
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, LoadedImageEntry>>(new Map());
  const [hoveredRoleId, setHoveredRoleId] = useState<string | null>(null);

  // Preload ModernOffice2DProps_v1.0 PNGs from local Bridge (/assets/office-props/...)
  useEffect(() => {
    if (!map) return;
    const cache = imageCacheRef.current;
    for (const prop of map.props) {
      if (cache.has(prop.file)) continue;
      const img = new Image();
      const entry: LoadedImageEntry = { img, status: "loading" };
      cache.set(prop.file, entry);
      img.onload = () => {
        entry.status = "loaded";
      };
      img.onerror = () => {
        entry.status = "error";
      };
      img.src = `/assets/office-props/${prop.file}`;
    }
  }, [map]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !map) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = map.width * dpr;
      const targetH = map.height * dpr;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Layer 0: Base floor & back wall (2.5D top-down three-quarter)
      ctx.fillStyle = "#F5F0E6";
      ctx.fillRect(0, 0, map.width, map.height);

      // Subtle architectural floor grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= map.width; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 72);
        ctx.lineTo(gx, map.height);
        ctx.stroke();
      }
      for (let gy = 72; gy <= map.height; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(map.width, gy);
        ctx.stroke();
      }

      // Top Wall strip
      ctx.fillStyle = "#DDE4E6";
      ctx.fillRect(0, 0, map.width, 72);
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 68, map.width, 5);

      // Windows on top wall
      for (const wx of [120, 460, 790]) {
        ctx.fillStyle = "#E0F2FE";
        ctx.fillRect(wx, 14, 150, 42);
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(wx, 14, 150, 42);
        ctx.beginPath();
        ctx.moveTo(wx + 75, 14);
        ctx.lineTo(wx + 75, 56);
        ctx.stroke();
      }

      // Department zones / rugs
      for (const zone of map.zones) {
        ctx.fillStyle = zone.floorColor;
        ctx.strokeStyle = "rgba(51, 65, 85, 0.22)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(zone.x, zone.y, zone.w, zone.h, 14);
        ctx.fill();
        ctx.stroke();

        // Zone label tag
        ctx.font = "700 11px ui-sans-serif, system-ui, sans-serif";
        ctx.fillStyle = zone.accentColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(zone.label.toUpperCase(), zone.x + 14, zone.y + 12);
      }

      // Layer 1: Depth-sorted entities (Props + Characters using bottom-center Y)
      type DrawItem = { sortY: number; draw: () => void };
      const drawList: DrawItem[] = [];

      for (const prop of map.props) {
        const sortY = prop.layer === "back" ? prop.y - 30 : prop.y + (prop.zBoost ?? 0);
        drawList.push({
          sortY,
          draw: () => {
            const entry = imageCacheRef.current.get(prop.file);
            if (entry && entry.status === "loaded") {
              const w = entry.img.naturalWidth * prop.scale;
              const h = entry.img.naturalHeight * prop.scale;
              // Bottom-center anchor alignment matching ModernOffice2DProps_v1.0
              ctx.drawImage(entry.img, prop.x - w / 2, prop.y - h, w, h);
            } else {
              drawFallbackProp(ctx, prop);
            }
          }
        });
      }

      const roleById = new Map(roles.map((r) => [r.roleId, r]));
      const agentByRoleId = new Map(agents.map((a) => [a.roleId, a]));

      for (const agent of agents) {
        const role = roleById.get(agent.roleId);
        if (!role) continue;
        drawList.push({
          sortY: agent.posY,
          draw: () =>
            drawAgentCharacter(ctx, role, agent, now, {
              selected: selectedRoleId === role.roleId,
              hovered: hoveredRoleId === role.roleId,
              reducedMotion
            })
        });
      }

      drawList.sort((a, b) => a.sortY - b.sortY);
      for (const item of drawList) {
        item.draw();
      }

      // Layer 2: Handoff lines & speech bubbles (always readable on top)
      for (const agent of agents) {
        if (agent.state === "talking" && agent.targetRoleId) {
          const target = agentByRoleId.get(agent.targetRoleId);
          if (target) {
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([7, 5]);
            ctx.lineDashOffset = reducedMotion ? 0 : -(now / 35);
            ctx.moveTo(agent.posX, agent.posY - 35);
            ctx.quadraticCurveTo(
              (agent.posX + target.posX) / 2,
              Math.min(agent.posY, target.posY) - 85,
              target.posX,
              target.posY - 35
            );
            ctx.strokeStyle = "#7E22CE";
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (const agent of agents) {
        drawSpeechBubble(ctx, agent);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [map, roles, agents, selectedRoleId, hoveredRoleId, reducedMotion]);

  const findRoleAtClientPoint = (clientX: number, clientY: number): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || !map) return null;
    const rect = canvas.getBoundingClientRect();
    const mx = ((clientX - rect.left) / rect.width) * map.width;
    const my = ((clientY - rect.top) / rect.height) * map.height;

    for (const agent of agents) {
      const dx = mx - agent.posX;
      const dy = my - (agent.posY - 32);
      if (dx * dx + dy * dy <= 42 * 42) {
        return agent.roleId;
      }
    }
    return null;
  };

  return (
    <div className="canvas-shell">
      <canvas
        ref={canvasRef}
        className="office-canvas"
        style={{ cursor: hoveredRoleId ? "pointer" : "default" }}
        onMouseMove={(e) => setHoveredRoleId(findRoleAtClientPoint(e.clientX, e.clientY))}
        onMouseLeave={() => setHoveredRoleId(null)}
        onClick={(e) => {
          const hit = findRoleAtClientPoint(e.clientX, e.clientY);
          if (hit) onSelectRole(hit);
        }}
        aria-label="Virtual Office AI 2D Interactive Canvas"
      />
    </div>
  );
};
