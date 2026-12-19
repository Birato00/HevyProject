const STREAK_RANKS = [
  { name: "Iron",     minWeeks: 1,   maxWeeks: 3,        color: "#6b7280", img: "img/iron.png" },
  { name: "Bronze",   minWeeks: 4,   maxWeeks: 7,        color: "#cd7f32", img: "img/bronze.png" },
  { name: "Gold",     minWeeks: 8,   maxWeeks: 15,       color: "#f5b014", img: "img/gold.png" },
  { name: "Platinum", minWeeks: 16,  maxWeeks: 25,       color: "#60a5fa", img: "img/platinum.png" },
  { name: "Emerald",  minWeeks: 26,  maxWeeks: 39,       color: "#10b981", img: "img/emerald.png" },
  { name: "Ruby",     minWeeks: 40,  maxWeeks: 51,       color: "#ef4444", img: "img/ruby.png" },
  { name: "Amethyst", minWeeks: 52,  maxWeeks: 77,       color: "#a855f7", img: "img/amethyst.png" },
  { name: "Diamond",  minWeeks: 78,  maxWeeks: 103,      color: "#22d3ee", img: "img/diamond.png" },
  { name: "Obsidian", minWeeks: 104, maxWeeks: Infinity, color: "#8b5cf6", img: "img/obsidian.png" }
];

function getRankInfo(weeks) {
  if (weeks <= 0) {
    return {
      current: { name: "Unranked", color: "#4b5563", img: "" },
      next: STREAK_RANKS[0],
      progress: 0,
      weeksToNext: 1
    };
  }

  const index = STREAK_RANKS.findIndex(r => weeks >= r.minWeeks && weeks <= r.maxWeeks);
  const current = STREAK_RANKS[index];
  const next = STREAK_RANKS[index + 1] || null;

  if (!next) {
    return { current, next: null, progress: 100, weeksToNext: 0 };
  }

  const span = next.minWeeks - current.minWeeks;
  const progress = Math.min(100, Math.round(((weeks - current.minWeeks) / span) * 100));
  const weeksToNext = next.minWeeks - weeks;

  return { current, next, progress, weeksToNext };
}