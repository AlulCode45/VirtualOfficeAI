import type { AgentState, RoleProfile } from "@vo/shared";

export type FacingDir = "down" | "up" | "left" | "right";

const STATE_META: Record<AgentState, { bg: string; fg: string; label: string; emote: string }> = {
  idle: { bg: "#E2E8F0", fg: "#334155", label: "Idle", emote: "" },
  walking: { bg: "#DBEAFE", fg: "#1D4ED8", label: "Walking", emote: "..." },
  thinking: { bg: "#FEF3C7", fg: "#B45309", label: "Thinking", emote: "?" },
  reading: { bg: "#E0F2FE", fg: "#0369A1", label: "Reading", emote: "DOC" },
  typing: { bg: "#DCFCE7", fg: "#15803D", label: "Coding", emote: "</>" },
  talking: { bg: "#F3E8FF", fg: "#7E22CE", label: "Handoff", emote: "MSG" },
  waiting_approval: { bg: "#FEF08A", fg: "#A16207", label: "Approval", emote: "?! " },
  error: { bg: "#FEE2E2", fg: "#B91C1C", label: "Error", emote: "!" },
  done: { bg: "#BBF7D0", fg: "#166534", label: "Done", emote: "OK" }
};

export function getStateMeta(state: AgentState) {
  return STATE_META[state] ?? STATE_META.idle;
}

const HAIR_COLORS: Record<string, string> = {
  owner: "#1C1917",
  pm: "#713F12",
  frontend: "#1E293B",
  backend: "#3F2E21",
  qa: "#4C1D95"
};

/**
 * Crisp 16x22 pixel-art character renderer (scaled 2.5x -> 40x55) supporting 4 directions,
 * 4-frame walk cycle, typing hands, and coffee break cup.
 */
export function drawPixelCharacter(
  ctx: CanvasRenderingContext2D,
  role: RoleProfile,
  opts: {
    x: number;
    y: number;
    facing: FacingDir;
    state: AgentState;
    isWalking: boolean;
    hasCoffee: boolean;
    walkPhase: number;
    timeMs: number;
    selected: boolean;
    hovered: boolean;
    reducedMotion: boolean;
  }
) {
  const { x, y, facing, state, isWalking, hasCoffee, walkPhase, timeMs, selected, hovered, reducedMotion } = opts;
  const s = 2.5; // pixel scale
  const p = (gx: number, gy: number, gw: number, gh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(gx * s), Math.round(gy * s), Math.round(gw * s), Math.round(gh * s));
  };

  const t = reducedMotion ? 0 : timeMs / 1000;
  const stepFrame = isWalking ? Math.floor(walkPhase * 8) % 4 : 0;
  const leftLegY = stepFrame === 1 ? -1 : stepFrame === 3 ? 1 : 0;
  const rightLegY = stepFrame === 1 ? 1 : stepFrame === 3 ? -1 : 0;
  const bob = isWalking
    ? Math.abs(Math.sin(walkPhase * Math.PI * 4)) * -2.5
    : state === "typing"
      ? Math.sin(t * 16) * 1.2
      : Math.sin(t * 2.5) * 0.7;

  const skin = "#F5CBA7";
  const outline = "#0F172A";
  const shirt = role.avatarTheme.shirt;
  const accent = role.avatarTheme.accent;
  const hair = HAIR_COLORS[role.roleId] ?? "#1E293B";

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Selection / hover pixel ring
  if (selected || hovered) {
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = selected ? "rgba(15, 118, 110, 0.28)" : "rgba(59, 130, 246, 0.20)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = selected ? "#0F766E" : "#3B82F6";
    ctx.stroke();
  }

  // Soft contact shadow (scales subtly with walk bounce)
  const shadowW = isWalking ? 24 : 26;
  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  ctx.fillRect(Math.round(-shadowW / 2), -1, shadowW, 6);

  ctx.translate(0, Math.round(bob));

  // Legs / Shoes
  p(-4, -5 + leftLegY, 3, 5, "#1E293B");
  p(1, -5 + rightLegY, 3, 5, "#1E293B");
  p(-4, -1 + leftLegY, 3, 2, "#0F172A");
  p(1, -1 + rightLegY, 3, 2, "#0F172A");

  // Torso outline + shirt
  p(-6, -13, 12, 9, outline);
  p(-5, -12, 10, 7, shirt);
  // Collar / tie / accent
  if (facing !== "up") {
    p(-1, -12, 2, 4, accent);
  }

  // Arms
  const armBounce = state === "typing" && !reducedMotion ? (Math.floor(timeMs / 110) % 2 === 0 ? -1 : 1) : 0;
  p(-7, -12 + armBounce, 2, 6, shirt);
  p(-7, -7 + armBounce, 2, 2, skin);
  p(5, -12 - armBounce, 2, 6, shirt);
  p(5, -7 - armBounce, 2, 2, skin);

  // Coffee cup in hand during idle coffee break
  if (hasCoffee) {
    p(6, -9, 3, 4, "#FFFFFF");
    p(7, -8, 1, 2, "#78350F");
  }

  // Head outline + face
  p(-6, -22, 12, 10, outline);
  p(-5, -21, 10, 8, skin);

  // Hair
  p(-5, -22, 10, 3, hair);
  if (facing === "up") {
    p(-5, -21, 10, 7, hair);
  } else if (facing === "left") {
    p(-5, -21, 3, 5, hair);
  } else if (facing === "right") {
    p(2, -21, 3, 5, hair);
  } else {
    p(-5, -20, 2, 2, hair);
    p(3, -20, 2, 2, hair);
  }

  // Eyes (directional)
  if (facing === "down") {
    p(-3, -17, 2, 2, outline);
    p(1, -17, 2, 2, outline);
  } else if (facing === "left") {
    p(-4, -17, 2, 2, outline);
  } else if (facing === "right") {
    p(2, -17, 2, 2, outline);
  }

  // Role accessories
  if (role.avatarTheme.accessory === "glasses" && facing !== "up") {
    p(-4, -17, 3, 2, "#0F172A");
    p(1, -17, 3, 2, "#0F172A");
    p(-1, -17, 2, 1, "#0F172A");
  } else if (role.avatarTheme.accessory === "headphones") {
    p(-6, -22, 12, 1, accent);
    p(-7, -19, 2, 4, "#1E293B");
    p(5, -19, 2, 4, "#1E293B");
  } else if (role.avatarTheme.accessory === "badge" && facing !== "up") {
    p(2, -10, 2, 3, accent);
  }

  // Nameplate below feet
  ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  const label = role.name;
  const tw = ctx.measureText(label).width + 12;
  ctx.fillStyle = selected ? "#0F766E" : "rgba(15, 23, 42, 0.88)";
  ctx.fillRect(Math.round(-tw / 2), 6, Math.round(tw), 16);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 14);

  // RPG Emote badge above head (pulsing when waiting_approval!)
  const emoteText = hasCoffee ? "COFFEE" : state === "waiting_approval" ? "✋ JAWAB" : getStateMeta(state).emote;
  if (emoteText) {
    const meta = getStateMeta(state);
    const ew = Math.max(24, ctx.measureText(emoteText).width + 10);
    const ex = Math.round(10);
    const pulseY = state === "waiting_approval" && !reducedMotion ? Math.round(Math.sin(t * 7) * 2.5) : 0;
    const ey = Math.round(-68 + pulseY);
    ctx.fillStyle = hasCoffee ? "#FEF3C7" : meta.bg;
    ctx.fillRect(ex, ey, ew, 16);
    ctx.strokeStyle = hasCoffee ? "#B45309" : meta.fg;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ex, ey, ew, 16);
    ctx.fillStyle = hasCoffee ? "#92400E" : meta.fg;
    ctx.fillText(emoteText, ex + ew / 2, ey + 8);
  }

  ctx.restore();
}

export function drawPixelSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string | null,
  state: AgentState,
  isIdleBanter = false,
  yOffset = 0,
  timeMs = 0
) {
  if (!text || (state === "idle" && !isIdleBanter)) return;
  let display = text;
  if (state === "thinking" && display.endsWith("...")) {
    const dots = ".".repeat((Math.floor(timeMs / 400) % 3) + 1);
    display = display.slice(0, -3) + dots;
  }
  const clipped = display.length > 32 ? `${display.slice(0, 31)}...` : display;
  const borderColor = isIdleBanter ? "#64748B" : getStateMeta(state).fg;

  ctx.save();
  ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tw = ctx.measureText(clipped).width;
  const bw = Math.min(240, tw + 18);
  const bh = 24;
  const bx = Math.round(x - bw / 2);
  const by = Math.round(y - 96 + yOffset);

  // Pixel box with crisp shadow
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fillRect(bx + 3, by + 3, bw, bh);
  ctx.fillStyle = isIdleBanter ? "#FFFBEB" : "#FFFFFF";
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  // Tail
  ctx.fillStyle = isIdleBanter ? "#FFFBEB" : "#FFFFFF";
  ctx.fillRect(Math.round(x - 4), by + bh, 8, 5);
  ctx.fillStyle = borderColor;
  ctx.fillRect(Math.round(x - 5), by + bh, 2, 5);
  ctx.fillRect(Math.round(x + 3), by + bh, 2, 5);
  ctx.fillRect(Math.round(x - 3), by + bh + 5, 6, 2);

  ctx.fillStyle = "#0F172A";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(clipped, x, by + bh / 2);
  ctx.restore();
}

export function drawFlyingTicket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string
) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  // Pixel document/ticket icon
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(-10, -12, 20, 24);
  ctx.fillStyle = "#FEF08A";
  ctx.fillRect(-8, -10, 16, 20);
  ctx.fillStyle = "#0F766E";
  ctx.fillRect(-5, -6, 10, 2);
  ctx.fillRect(-5, -2, 10, 2);
  ctx.fillRect(-5, 2, 7, 2);
  if (label) {
    ctx.font = "700 9px ui-monospace, monospace";
    ctx.fillStyle = "#0F172A";
    ctx.textAlign = "center";
    ctx.fillText(label, 0, -16);
  }
  ctx.restore();
}
