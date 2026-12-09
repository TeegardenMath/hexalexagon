// test-only skin pack (never inlined): brick walls drawn as a plain red stroke, cork tray as flat tan
defSkins({
  k: 'walls',
  build(H) { this.t = 1; },
  items: {
    brick: {
      walls: { wall(g, pts, H) { g.append(H.mk('polyline', { points: pts.join(' '), fill: 'none', stroke: '#c33', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); } },
      preview: (H) => '<svg viewBox="-30 -30 60 60"><line x1="-20" y1="0" x2="20" y2="0" stroke="#c33" stroke-width="8"/></svg>',
    },
  },
});
