import type { Concept } from "@/content/concepts";

/** Paints a still of each concept's interface for the floating 3D displays. */
const W = 1024, H = 672;
const INK = "#0b1312", IVORY = "#f5f2ea", DIM = "#9aa39d", LINE = "rgba(245,242,234,.14)";

export function paintScreen(c: Concept, font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d")!;
  const text = (s: string, x: number, y: number, size: number, color = IVORY, weight = 500, align: CanvasTextAlign = "left") => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(s, x, y);
  };
  const box = (x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string) => {
    g.beginPath(); g.roundRect(x, y, w, h, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); }
  };
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, W * 0.8);
  glow.addColorStop(0, `${c.hue}66`); glow.addColorStop(1, `${c.hue}00`);
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  box(52, 46, 12, 34, 6, c.hue);
  text(c.name, 82, 74, 32, IVORY, 600);
  g.fillStyle = LINE; g.fillRect(52, 108, W - 104, 2);

  switch (c.slug) {
    case "dental-receptionist": {
      text("Incoming call, 7:42 pm", 60, 172, 28, DIM);
      for (let i = 0; i < 58; i++) {
        const h = 14 + Math.abs(Math.sin(i * 0.61) * Math.cos(i * 0.23)) * 108;
        box(60 + i * 15.6, 260 - h / 2, 7, h, 3.5, i < 38 ? c.hue : "rgba(245,242,234,.22)");
      }
      box(60, 350, 560, 76, 22, "rgba(245,242,234,.09)"); text("My tooth hurts when I drink water.", 88, 398, 29);
      box(330, 446, 634, 76, 22, c.hue); text("I can offer 10:30 or 5:15 tomorrow.", 360, 494, 29);
      text("Booked: 10:30 am. Summary sent to the clinic.", 60, 604, 28, "#d4af37");
      break;
    }
    case "beauty-booking": {
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((d, i) => {
        text(d, 118 + i * 158, 166, 27, DIM, 500, "center");
        for (let r = 0; r < 5; r++) {
          const busy = (i * 7 + r * 3) % 4 === 0, on = i === 3 && r === 2;
          box(52 + i * 158, 190 + r * 84, 134, 66, 14, on ? c.hue : busy ? "rgba(245,242,234,.05)" : "rgba(245,242,234,.12)");
          text(["11:00", "12:30", "2:00", "3:30", "5:00"][r], 119 + i * 158, 232 + r * 84, 26, busy && !on ? "#5d6762" : IVORY, on ? 650 : 480, "center");
        }
      });
      text("Hair spa with Latha, Thursday 2:00", 52, 640, 28, "#d4af37");
      break;
    }
    case "gym-membership": {
      [["Member 104", 0.92, "26 days left"], ["Member 118", 0.55, "14 days left"], ["Member 131", 0.12, "3 days left"], ["Member 097", 0, "Expired"], ["Member 142", 0.78, "22 days left"]].forEach(([n, v, l], i) => {
        const y = 166 + i * 92;
        text(String(n), 60, y, 29); text(String(l), 964, y, 27, Number(v) < 0.2 ? "#ff9d8a" : DIM, 500, "right");
        box(60, y + 18, 904, 14, 7, "rgba(245,242,234,.1)");
        if (Number(v) > 0) box(60, y + 18, 904 * Number(v), 14, 7, Number(v) < 0.2 ? "#ff9d8a" : "#4d7fe0");
      });
      text("2 renewal reminders ready to send", 60, 640, 28, "#d4af37");
      break;
    }
    case "restaurant-ordering": {
      ["Table 4", "Table 7", "Table 9"].forEach((t, i) => {
        const x = 52 + i * 314;
        box(x, 146, 290, 440, 10, IVORY);
        text(t, x + 26, 200, 34, INK, 650);
        [["2 x Masala dosa", "1 x Filter coffee", "Less spicy"], ["1 x Biryani", "2 x Lassi", "Extra raita"], ["3 x Idli", "3 x Tea", "One parcel"]][i].forEach((l, k) => text(l, x + 26, 262 + k * 48, 27, k === 2 ? "#a4571b" : "#2a302d", k === 2 ? 600 : 480));
        box(x + 26, 500, 238, 58, 29, i === 0 ? "#008f72" : c.hue); text(i === 0 ? "Ready" : "Cooking", x + 145, 538, 27, IVORY, 600, "center");
      });
      text("Average wait shown to guests live", 52, 640, 28, "#d4af37");
      break;
    }
    case "agri-shop": {
      [["Paddy seed, 25 kg", "18 bags", 0.7], ["Urea, 45 kg", "42 bags", 0.95], ["Neem oil, 1 L", "6 bottles", 0.22], ["Drip pipe, 100 m", "11 rolls", 0.48]].forEach(([n, q, v], i) => {
        const x = 52 + (i % 2) * 468, y = 146 + Math.floor(i / 2) * 220;
        box(x, y, 444, 196, 16, "rgba(245,242,234,.08)");
        text(String(n), x + 28, y + 56, 31, IVORY, 600); text(String(q), x + 28, y + 102, 27, DIM);
        box(x + 28, y + 136, 388, 16, 8, "rgba(245,242,234,.12)"); box(x + 28, y + 136, 388 * Number(v), 16, 8, Number(v) < 0.3 ? "#d4af37" : "#5fae4f");
      });
      text("Reserve by phone, collect today", 52, 640, 28, "#d4af37");
      break;
    }
    case "customer-support": {
      const rows: [string, boolean][] = [["Where is my order?", false], ["It left Hyderabad this morning. Arrives tomorrow.", true], ["Can I change the address?", false], ["Yes. I have passed this to Priya with your details.", true]];
      let y = 142;
      for (const [s, bot] of rows) {
        g.font = `500 28px ${font}`;
        const w = g.measureText(s).width + 60;
        box(bot ? W - 60 - w : 60, y, w, 78, 24, bot ? c.hue : "rgba(245,242,234,.1)");
        text(s, (bot ? W - 60 - w : 60) + 30, y + 49, 28); y += 104;
      }
      text("4 of 5 questions answered without a person", 60, 620, 28, "#d4af37");
      break;
    }
    default: {
      [["Wants to start this week", 92], ["Comparing three quotes", 64], ["Asked for price list", 41], ["Just browsing", 18]].forEach(([n, v], i) => {
        const y = 148 + i * 108;
        box(52, y, 920, 88, 14, i === 0 ? "rgba(212,175,55,.18)" : "rgba(245,242,234,.06)", i === 0 ? "#d4af37" : undefined);
        text(String(n), 84, y + 55, 31, IVORY, i === 0 ? 620 : 480);
        text(String(v), 940, y + 58, 40, Number(v) > 80 ? "#d4af37" : DIM, 600, "right");
      });
      text("Call the first one today", 52, 632, 28, "#d4af37");
    }
  }
  return canvas;
}
