// Íconos en pixel art (solo decoración).
const svg = (vb, body, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" shape-rendering="crispEdges" aria-hidden="true" class="ico">${body}</svg>`;

export const ICONOS = {
  moneda: s => svg(8, '<path fill="#B45309" d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z"/><path fill="#FBBF24" d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z"/><path fill="#FEF3C7" d="M2 2h1v2h-1z"/><path fill="#B45309" d="M4 2h1v4h-1z"/>', s),
  corazon: s => svg(8, '<path fill="#DC2626" d="M1 1h2v1h2v-1h2v1h1v3h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-3h1z"/><path fill="#FECACA" d="M1 2h1v1h-1z"/>', s),
  estrella: s => svg(8, '<path fill="#B45309" d="M3 0h2v2h3v2h-1v1h1v3h-2v-1h-2v1h-2v-3h1v-1h-1v-2h3z"/><path fill="#FBBF24" d="M3 1h2v2h2v1h-1v1h1v2h-1v-1h-2v1h-1v-2h1v-1h-1v-1h2z"/>', s),
  palomita: s => svg(8, '<path fill="currentColor" d="M6 1h2v2h-1v1h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-2h2v1h1v-1h1v-1h1v-1h1z"/>', s),
  calendario: s => svg(10, '<path fill="#14213D" fill-rule="evenodd" d="M1 2h8v7h-8zM2 4v4h6v-4z"/><path fill="#14213D" d="M3 1h1v2h-1zM6 1h1v2h-1z"/><path fill="#2563EB" d="M3 5h2v2h-2z"/>', s),
  trofeo: s => svg(8, '<path fill="#B45309" d="M1 0h6v1h1v2h-1v1h-1v1h-1v1h1v1h1v1h-6v-1h1v-1h1v-1h-1v-1h-1v-1h-1v-2h1z"/><path fill="#FBBF24" d="M2 1h4v2h-1v1h-2v-1h-1z"/>', s),
  flama: s => svg(8, '<path fill="#EA580C" d="M3 0h1v1h1v1h1v1h1v4h-1v1h-4v-1h-1v-3h1v-1h1z"/><path fill="#FBBF24" d="M3 4h1v1h1v2h-2v-1h-1v-1h1z"/>', s),
};
