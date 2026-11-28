import type { AgentRuntimeState, AgentState, RoleProfile } from "@vo/shared";

const STATE_BADGE: Record<AgentState, { bg: string; fg: string; label: string; icon: string }> = {
  idle: { bg: "#E2E8F0", fg: "#334155", label: "Idle", icon: "" },
  walking: { bg: "#DBEAFE", fg: "#1D4ED8", label: "Walking", icon: ">" },
  thinking: { bg: "#FEF3C7", fg: "#B45309", label: "Thinking", icon: "..." },
  reading: { bg: "#E0F2FE", fg: "#0369A1", label: "Reading", icon: "R" },
  typing: { bg: "#DCFCE7", fg: "#15803D", label: "Working", icon: "<>" },
  talking: { bg: "#F3E8FF", fg: "#7E22CE", label: "Handoff", icon: ">>" },
  waiting_approval: { bg: "#FEF08A", fg: "#A16207", label: "Need Input", icon: "?" },
  error: { bg: "#FEE2E2", fg: "#B91C1C", label: "Error", icon: "!" },
  done: { bg: "#BBF7D0", fg: "#166534", label: "Done", icon: "OK" }
};

export function getStateMeta(state: AgentState) {
  return STATE_BADGE[state] ?? STATE_BADGE.idle;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawAgentCharacter(
  ctx: CanvasRenderingContext2D,
  role: RoleProfile,
  agent: AgentRuntimeState,
  timeMs: number,
  opts: { selected: boolean; hovered: boolean; reducedMotion: boolean }
) {
  const x = agent.posX;
  const y = agent.posY;
  const state = agent.state;
  const t = opts.reducedMotion ? 0 : timeMs / 1000;

  const bob =
    state === "typing"
      ? Math.sin(t * 14) * 1.6
      : state === "thinking" || state === "talking"
        ? Math.sin(t * 4) * 1.4
        : state === "error"
          ? Math.sin(t * 28) * 1.5
          : Math.sin(t * 2) * 0.8;

  const outline = "#1E293B";

  ctx.save();
  ctx.translate(x, y);

  // Selection / hover ring on floor
  if (opts.selected || opts.hovered) {
    ctx.beginPath();
    ctx.ellipse(0, 4, 28, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = opts.selected ? "rgba(15, 118, 110, 0.20)" : "rgba(37, 99, 235, 0.14)";
    ctx.fill();
    ctx.lineWidth = opts.selected ? 2.5 : 1.5;
    ctx.strokeStyle = opts.selected ? "#0F766E" : "#3B82F6";
    ctx.stroke();
  }

  // Contact shadow
  ctx.beginPath();
  ctx.ellipse(0, 3, 19, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  ctx.fill();

  ctx.translate(0, bob);

  // Torso (2D flat cartoon with dark outline matching ModernOffice2DProps)
  drawRoundedRect(ctx, -16, -34, 32, 32, 10);
  ctx.fillStyle = role.avatarTheme.shirt;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = outline;
  ctx.stroke();

  // Collar / accent V
  ctx.beginPath();
  ctx.moveTo(-6, -33);
  ctx.lineTo(0, -23);
  ctx.lineTo(6, -33);
  ctx.closePath();
  ctx.fillStyle = role.avatarTheme.accent;
  ctx.fill();

  // Arms (animated when typing / reading)
  const leftArmY = state === "typing" ? -16 + Math.sin(t * 18) * 3 : -15;
  const rightArmY = state === "typing" ? -16 + Math.cos(t * 18) * 3 : -15;

  ctx.fillStyle = "#F6D5B0";
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(-16, leftArmY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(16, rightArmY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(0, -49, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#F6D5B0";
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = outline;
  ctx.stroke();

  // Hair cap
  ctx.beginPath();
  ctx.arc(0, -52, 16, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(10, -58, 0, -57);
  ctx.quadraticCurveTo(-10, -58, -15, -52);
  ctx.closePath();
  ctx.fillStyle = "#292524";
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = outline;
  const eyeOffsetY = state === "reading" ? -46 : -48;
  ctx.beginPath();
  ctx.arc(-5.5, eyeOffsetY, 2, 0, Math.PI * 2);
  ctx.arc(5.5, eyeOffsetY, 2, 0, Math.PI * 2);
  ctx.fill();

  // Mouth
  ctx.beginPath();
  ctx.lineWidth = 1.8;
  if (state === "talking") {
    ctx.arc(0, -42, 3, 0, Math.PI * 2);
  } else if (state === "error") {
    ctx.arc(0, -39, 4, Math.PI * 1.15, Math.PI * 1.85);
  } else {
    ctx.arc(0, -43, 3.5, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  ctx.stroke();

  // Role-specific accessory
  if (role.avatarTheme.accessory === "glasses") {
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-10, -51, 8, 6);
    ctx.strokeRect(2, -51, 8, 6);
    ctx.beginPath();
    ctx.moveTo(-2, -48);
    ctx.lineTo(2, -48);
    ctx.stroke();
  } else if (role.avatarTheme.accessory === "headphones") {
    ctx.strokeStyle = role.avatarTheme.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -51, 17.5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(-20, -53, 5, 10);
    ctx.fillRect(15, -53, 5, 10);
  } else if (role.avatarTheme.accessory === "badge") {
    ctx.fillStyle = role.avatarTheme.accent;
    ctx.fillRect(4, -24, 8, 10);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(4, -24, 8, 10);
  }

  // Nameplate pill below feet
  ctx.font = "600 11px ui-sans-serif, system-ui, -apple-system, sans-serif";
  const nameText = role.name;
  const textW = ctx.measureText(nameText).width;
  const pillW = textW + 16;
  drawRoundedRect(ctx, -pillW / 2, 10, pillW, 20, 10);
  ctx.fillStyle = opts.selected ? "#0F766E" : "rgba(30, 41, 59, 0.90)";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(nameText, 0, 20);

  // Active status badge (top-right of head)
  if (state !== "idle") {
    const meta = getStateMeta(state);
    ctx.font = "700 10px ui-sans-serif, system-ui, sans-serif";
    const badgeW = Math.max(22, ctx.measureText(meta.icon).width + 10);
    drawRoundedRect(ctx, 12, -73, badgeW, 18, 9);
    ctx.fillStyle = meta.bg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = meta.fg;
    ctx.stroke();
    ctx.fillStyle = meta.fg;
    ctx.fillText(meta.icon, 12 + badgeW / 2, -64);
  }

  ctx.restore();
}

export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  agent: AgentRuntimeState
) {
  if (!agent.speechText || agent.state === "idle") return;
  const text = agent.speechText.length > 34 ? `${agent.speechText.slice(0, 33)}...` : agent.speechText;
  const meta = getStateMeta(agent.state);

  ctx.save();
  ctx.font = "600 11px ui-sans-serif, system-ui, -apple-system, sans-serif";
  const textW = ctx.measureText(text).width;
  const padX = 10;
  const boxW = Math.min(230, textW + padX * 2);
  const boxH = 26;
  const bx = agent.posX - boxW / 2;
  const by = agent.posY - 102;

  drawRoundedRect(ctx, bx, by, boxW, boxH, 8);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = meta.fg;
  ctx.stroke();

  // Pointer triangle
  ctx.beginPath();
  ctx.moveTo(agent.posX - 5, by + boxH);
  ctx.lineTo(agent.posX + 5, by + boxH);
  ctx.lineTo(agent.posX, by + boxH + 6);
  ctx.closePath();
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#0F172A";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, agent.posX, by + boxH / 2);
  ctx.restore();
}
