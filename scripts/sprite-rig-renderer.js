/**
 * High-Detail 2D Articulated Rigging Sprite Sheet Renderer
 * Renders dark-fantasy gothic characters, enemies, beasts, and bosses with
 * real skeletal FK joints, layered armor/cloth shading, metallic speculars,
 * glowing runes/flames, crisp ink outlines, and exact ground-foot alignment.
 */

(function () {
  const DEG = Math.PI / 180;
  const INK = '#12080f';

  // ==================== LOW-LEVEL SHADING PRIMITIVES ====================

  function polar(x, y, angDeg, len) {
    const r = angDeg * DEG;
    return { x: x + Math.cos(r) * len, y: y + Math.sin(r) * len };
  }

  function makePerpGrad(ctx, x1, y1, x2, y2, width, cLight, cMid, cDark) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * width;
    const ny = (dx / len) * width;
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const g = ctx.createLinearGradient(mx - nx, my - ny, mx + nx, my + ny);
    g.addColorStop(0, cLight);
    g.addColorStop(0.45, cMid);
    g.addColorStop(1, cDark);
    return g;
  }

  function drawTaperedLimb(ctx, x1, y1, x2, y2, r1, r2, colors, inkW = 2.4) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const nx = -dy / len;
    const ny = dx / len;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
    ctx.arc(x2, y2, r2, ang + Math.PI / 2, ang - Math.PI / 2, true);
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.arc(x1, y1, r1, ang - Math.PI / 2, ang + Math.PI / 2, true);
    ctx.closePath();

    ctx.fillStyle = makePerpGrad(ctx, x1, y1, x2, y2, Math.max(r1, r2), colors[0], colors[1], colors[2]);
    ctx.fill();
    if (inkW > 0) {
      ctx.lineWidth = inkW;
      ctx.strokeStyle = INK;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Specular highlight ridge along upper edge
    ctx.beginPath();
    ctx.moveTo(x1 - nx * (r1 * 0.42), y1 - ny * (r1 * 0.42));
    ctx.lineTo(x2 - nx * (r2 * 0.42), y2 - ny * (r2 * 0.42));
    ctx.strokeStyle = 'rgba(255,248,235,0.22)';
    ctx.lineWidth = Math.max(1, Math.min(r1, r2) * 0.28);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function drawPoly(ctx, pts, fill, stroke = INK, lineW = 2.4) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke && lineW > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEllipseShaded(ctx, cx, cy, rx, ry, rotRad, colors, inkW = 2.4) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);
    const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.3, Math.min(rx, ry) * 0.1, 0, 0, Math.max(rx, ry) * 1.15);
    g.addColorStop(0, colors[0]);
    g.addColorStop(0.55, colors[1]);
    g.addColorStop(1, colors[2]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    if (inkW > 0) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = inkW;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGlow(ctx, x, y, radius, color, alpha = 0.75) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(0.45, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFlowingCape(ctx, ax, ay, len, width, windDeg, wave, colors, tattered = true) {
    ctx.save();
    const r = windDeg * DEG;
    const dirX = Math.cos(r);
    const dirY = Math.sin(r);
    const perpX = -dirY;
    const perpY = dirX;

    const midX = ax + dirX * len * 0.52 + perpX * (Math.sin(wave) * 7);
    const midY = ay + dirY * len * 0.52 + perpY * (Math.sin(wave) * 5);
    const endX = ax + dirX * len + perpX * (Math.cos(wave) * 9);
    const endY = ay + dirY * len + perpY * (Math.cos(wave) * 6);

    const g = ctx.createLinearGradient(ax, ay, endX, endY);
    g.addColorStop(0, colors[0]);
    g.addColorStop(0.55, colors[1]);
    g.addColorStop(1, colors[2]);

    ctx.beginPath();
    ctx.moveTo(ax - perpX * (width * 0.35), ay - perpY * (width * 0.35));
    ctx.quadraticCurveTo(
      midX - perpX * (width * 0.52),
      midY - perpY * (width * 0.52),
      endX - perpX * (width * 0.7),
      endY - perpY * (width * 0.7)
    );

    if (tattered) {
      const notches = 4;
      for (let i = 1; i <= notches; i++) {
        const t = i / notches;
        const pMid = -0.7 + t * 1.4 - 0.175;
        const pEnd = -0.7 + t * 1.4;
        const notchDepth = i % 2 === 0 ? 0.84 : 0.9;
        ctx.lineTo(
          ax + dirX * len * notchDepth + perpX * (width * pMid),
          ay + dirY * len * notchDepth + perpY * (width * pMid)
        );
        ctx.lineTo(
          endX + perpX * (width * pEnd),
          endY + perpY * (width * pEnd)
        );
      }
    } else {
      ctx.lineTo(endX + perpX * (width * 0.7), endY + perpY * (width * 0.7));
    }

    ctx.quadraticCurveTo(
      midX + perpX * (width * 0.5),
      midY + perpY * (width * 0.5),
      ax + perpX * (width * 0.35),
      ay + perpY * (width * 0.35)
    );
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner fold shadow
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.strokeStyle = 'rgba(10,4,10,0.34)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawSlashArc(ctx, cx, cy, radius, startDeg, endDeg, colorOuter, colorInner, alpha = 0.88) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const steps = 16;
    const outerPts = [];
    const innerPts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = (startDeg + (endDeg - startDeg) * t) * DEG;
      const thickness = Math.sin(t * Math.PI) * radius * 0.34;
      outerPts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
      innerPts.push([cx + Math.cos(a) * (radius - thickness), cy + Math.sin(a) * (radius - thickness)]);
    }
    ctx.beginPath();
    ctx.moveTo(outerPts[0][0], outerPts[0][1]);
    for (let i = 1; i < outerPts.length; i++) ctx.lineTo(outerPts[i][0], outerPts[i][1]);
    for (let i = innerPts.length - 1; i >= 0; i--) ctx.lineTo(innerPts[i][0], innerPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = colorOuter;
    ctx.fill();

    // Crisp hot core
    ctx.beginPath();
    ctx.moveTo(outerPts[0][0], outerPts[0][1]);
    for (let i = 1; i < outerPts.length; i++) ctx.lineTo(outerPts[i][0], outerPts[i][1]);
    ctx.strokeStyle = colorInner;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // ==================== WEAPONS & SHIELDS ====================

  function drawWeapon(ctx, type, hx, hy, angDeg, scale = 1) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angDeg * DEG);
    ctx.scale(scale, scale);

    if (type === 'paladin_sword' || type === 'mercenary_axe' || type === 'witchhunter_rapier' ||
        type === 'witchhunter_crossbow' || type === 'cleric_mace') {
      drawHeroWeapon(ctx, type, angDeg, hx, hy, scale);
    } else if (type === 'mirror_sabre' || type === 'thief_hook') {
      const mirror = type === 'mirror_sabre';
      const steel = bossEnamel(ctx, ['#ffffff','#b9ecff','#5992c4','#243561'], -6, 12);
      drawTaperedLimb(ctx,-10,0,3,0,2.6,2.8,['#ccb990','#542d35','#170e20'],1.6);
      drawPoly(ctx,mirror
        ? [[2,-4],[31,-4],[49,-10],[42,-2],[32,3],[2,4]]
        : [[2,-4],[23,-3],[31,-10],[30,1],[24,5],[2,4]],steel,INK,2);
      drawPoly(ctx,[[4,-1],[mirror?40:24,-3],[6,2]],mirror?'#44eaff':'#ffad4d',null);
      drawPoly(ctx,[[0,-10],[9,-13],[5,-2],[9,11],[2,8]],bossEnamel(ctx,gilt,-8,18),INK,1.8);
      drawEllipseShaded(ctx,4,0,3.5,3.5,0,mirror?['#ffffff','#28edff','#20519c']:gilt,1);
    } else if (type === 'skeleton_sword') {
      drawTaperedLimb(ctx, -8, 0, 2, 0, 2.2, 2.2, ['#6b4f3a', '#443022', '#20150e'], 1.8);
      drawPoly(ctx, [[0, -9], [4, -9], [4, 9], [0, 9]], '#8f7b64', INK, 1.8);
      const sg = ctx.createLinearGradient(4, -4, 4, 4);
      sg.addColorStop(0, '#d8cfc4');
      sg.addColorStop(0.5, '#8a7a6d');
      sg.addColorStop(1, '#584336');
      drawPoly(ctx, [[4, -4.5], [24, -4], [26, -2.5], [38, -3.2], [46, 0], [38, 3.2], [4, 4.2]], sg, INK, 2.0);
    } else if (type === 'cultist_dagger') {
      drawTaperedLimb(ctx, -6, 0, 2, 0, 2.2, 2.2, ['#69333c', '#3d1920', '#1c090e'], 1.8);
      drawPoly(ctx, [[0, -8], [5, -10], [4, 0], [5, 10], [0, 8]], '#a88462', INK, 1.8);
      // Curved sacrificial blood blade
      ctx.beginPath();
      ctx.moveTo(4, -4);
      ctx.quadraticCurveTo(22, -9, 34, -2);
      ctx.quadraticCurveTo(22, 6, 4, 4);
      ctx.closePath();
      ctx.fillStyle = '#c4525c';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    } else if (type === 'wraith_scythe') {
      drawTaperedLimb(ctx, -28, 0, 44, 0, 2.5, 2.8, ['#4e5d66', '#2a353c', '#12181c'], 2.0);
      drawGlow(ctx, 38, -14, 24, 'rgba(66,245,230,0.5)', 0.55);
      // Massive curved spectral scythe blade
      ctx.beginPath();
      ctx.moveTo(38, -2);
      ctx.quadraticCurveTo(46, -26, 18, -38);
      ctx.quadraticCurveTo(28, -20, 30, 2);
      ctx.closePath();
      const sg = ctx.createLinearGradient(18, -38, 44, 0);
      sg.addColorStop(0, '#c2fff8');
      sg.addColorStop(0.45, '#42b8b4');
      sg.addColorStop(1, '#23363c');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (type === 'crimson_halberd') {
      drawTaperedLimb(ctx, -28, 0, 48, 0, 2.8, 3.0, ['#732e38', '#441920', '#1f0a0e'], 2.0);
      // Spear tip
      drawPoly(ctx, [[46, -4], [64, 0], [46, 4]], '#dfe6f0', INK, 2.0);
      // Halberd axe blade + back hook
      const hg = ctx.createLinearGradient(32, -20, 46, 16);
      hg.addColorStop(0, '#edf2fa');
      hg.addColorStop(0.5, '#7e8694');
      hg.addColorStop(1, '#343842');
      drawPoly(ctx, [[32, -3], [36, -19], [48, -14], [48, -2]], hg, INK, 2.1);
      drawPoly(ctx, [[34, 3], [42, 13], [46, 3]], '#a82238', INK, 1.9);
    } else if (type === 'malakor_greatsword') {
      // Colossal Judge of Ash Greatsword
      drawTaperedLimb(ctx, -20, 0, 4, 0, 3.6, 3.8, ['#5a282e', '#321216', '#140608'], 2.4);
      drawEllipseShaded(ctx, -23, 0, 5.5, 5.5, 0, ['#ff8652', '#a82834', '#380a10'], 2.2);
      drawPoly(ctx, [[2, -18], [10, -21], [12, 0], [10, 21], [2, 18], [5, 0]], '#565a66', INK, 2.6);
      const mg = ctx.createLinearGradient(10, -9, 10, 9);
      mg.addColorStop(0, '#c8ced8');
      mg.addColorStop(0.38, '#5a5f6c');
      mg.addColorStop(0.5, '#ff4824');
      mg.addColorStop(0.62, '#3d404c');
      mg.addColorStop(1, '#8d94a2');
      drawPoly(ctx, [[10, -8.5], [76, -6], [92, 0], [76, 6], [10, 8.5]], mg, INK, 2.8);
      // Burning ash runes down center
      drawGlow(ctx, 48, 0, 28, 'rgba(255,72,32,0.55)', 0.55);
      ctx.strokeStyle = '#ff9642';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(74, 0);
      ctx.stroke();
      for (let x = 16; x < 68; x += 13) {
        drawPoly(ctx, [[x,-1],[x+3,-5],[x+6,0],[x+3,5]], '#fff4a3', '#751d12', 1);
      }
      drawPoly(ctx, [[0,0],[8,-8],[16,0],[8,8]], '#ef8548', INK, 1.6);
    } else if (type === 'ossian_staff') {
      // Tall gnarled bone necromancer staff with glowing cyan skull lantern
      drawTaperedLimb(ctx, -30, 0, 52, 0, 3.4, 3.8, ['#dfd4ba', '#9c8e72', '#4c4234'], 2.4);
      // Curved rib prongs at head
      drawPoly(ctx, [[48, -5], [60, -18], [66, -12], [56, -2]], '#e8dec8', INK, 2.2);
      drawPoly(ctx, [[48, 5], [60, 18], [66, 12], [56, 2]], '#e8dec8', INK, 2.2);
      // Floating cyan soul fire orb + skull centerpiece
      drawGlow(ctx, 64, 0, 26, 'rgba(72,245,255,0.75)', 0.8);
      drawEllipseShaded(ctx, 60, 0, 9, 8, 0, ['#f4ecda', '#c4b89c', '#6e624e'], 2.2);
      drawGlow(ctx, 62, -3, 5, '#58f8ff', 0.95);
      drawGlow(ctx, 62, 3, 5, '#58f8ff', 0.95);
    } else if (type === 'carmilla_rapier') {
      // Ornate gilded crimson blood-rapier
      drawTaperedLimb(ctx, -14, 0, 4, 0, 2.8, 2.8, ['#8a142c', '#520a18', '#22040a'], 2.0);
      drawPoly(ctx, [[2, -16], [9, -14], [7, 0], [9, 14], [2, 16]], '#f2c45a', INK, 2.2);
      drawGlow(ctx, 48, 0, 22, 'rgba(255,34,78,0.55)', 0.5);
      const cg = ctx.createLinearGradient(7, -4, 7, 4);
      cg.addColorStop(0, '#ffe4ec');
      cg.addColorStop(0.5, '#ff3660');
      cg.addColorStop(1, '#7a0a24');
      drawPoly(ctx, [[7, -4.5], [76, -2], [88, 0], [76, 2], [7, 4.5]], cg, INK, 2.2);
      drawPoly(ctx, [[-12,1],[-10,11],[3,15],[19,6],[13,5],[4,9],[-5,7]], '#ffcc68', INK, 1.4);
      drawEllipseShaded(ctx, 6, 0, 4, 5, 0, ['#ffefa1','#e31541','#340c2c'], 1.4);
    } else if (type === 'ignis_hammer') {
      // Colossal Ironblood Magma Warhammer
      drawTaperedLimb(ctx, -26, 0, 56, 0, 4.6, 5.2, ['#787e8a', '#444852', '#1d1f26'], 2.8);
      // Giant anvil hammer head with glowing lava vents
      const ig = ctx.createLinearGradient(44, -26, 74, 26);
      ig.addColorStop(0, '#8d929e');
      ig.addColorStop(0.5, '#464852');
      ig.addColorStop(1, '#201e24');
      drawPoly(ctx, [[44, -25], [74, -28], [80, -18], [80, 18], [74, 28], [44, 25]], ig, INK, 3.0);
      drawGlow(ctx, 62, 0, 32, 'rgba(255,112,24,0.7)', 0.72);
      // Molten lava fissures across hammer face
      ctx.strokeStyle = '#ffae2b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(50, -18);
      ctx.lineTo(62, -6);
      ctx.lineTo(74, -14);
      ctx.moveTo(50, 18);
      ctx.lineTo(62, 6);
      ctx.lineTo(74, 14);
      ctx.moveTo(48, 0);
      ctx.lineTo(76, 0);
      ctx.stroke();
    } else if (type === 'ashvael_eclipse_sword') {
      // Colossal Sovereign Eclipse Greatsword with blazing crimson runes
      drawTaperedLimb(ctx, -24, 0, 5, 0, 4.0, 4.2, ['#4a1824', '#260b14', '#100408'], 2.6);
      drawEllipseShaded(ctx, -27, 0, 6.5, 6.5, 0, ['#ffd678', '#b88632', '#4c3210'], 2.2);
      // Ornate gold & obsidian winged crossguard
      drawPoly(ctx, [[2, -22], [14, -26], [16, -8], [14, 0], [16, 8], [14, 26], [2, 22], [6, 0]], '#cfa048', INK, 2.6);
      drawEllipseShaded(ctx, 9, 0, 4.5, 4.5, 0, ['#ff7092', '#d8163e', '#580618'], 1.8);
      // Wide obsidian blade
      const eg = ctx.createLinearGradient(14, -11, 14, 11);
      eg.addColorStop(0, '#c6cbd6');
      eg.addColorStop(0.25, '#3b3844');
      eg.addColorStop(0.5, '#19141e');
      eg.addColorStop(0.75, '#464150');
      eg.addColorStop(1, '#b6bcc8');
      drawPoly(ctx, [[14, -10.5], [84, -7.5], [104, 0], [84, 7.5], [14, 10.5]], eg, INK, 2.8);
      // Blazing crimson eclipse runes
      drawGlow(ctx, 56, 0, 34, 'rgba(255,36,68,0.65)', 0.65);
      ctx.strokeStyle = '#ff3658';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(84, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffd2c8';
      ctx.lineWidth = 1.3;
      for (let rx = 26; rx <= 74; rx += 12) {
        ctx.beginPath();
        ctx.moveTo(rx - 3, -3.5);
        ctx.lineTo(rx + 3, 3.5);
        ctx.moveTo(rx + 3, -3.5);
        ctx.lineTo(rx - 3, 3.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawShield(ctx, type, x, y, angDeg = 0, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angDeg * DEG);
    ctx.scale(scale, scale);

    if (type === 'paladin_shield') {
      drawSolarShield(ctx);
    } else if (type === 'mirror_shield') {
      const rim = bossEnamel(ctx, ['#ffffc4','#fab557','#ae6526','#794652'], -26, 50);
      drawPoly(ctx, [[-17,-13],[-9,-25],[0,-29],[13,-24],[20,-6],[16,13],[1,30],[-16,14]],rim,INK,2.7);
      const glass = ctx.createLinearGradient(-11,-20,11,16);
      ['#123c78','#57cdff','#f8ffff','#5fa5dc','#183775','#39b6fc'].forEach((c,i)=>glass.addColorStop(i/5,c));
      drawPoly(ctx, [[-14,-10],[-7,-21],[0,-24],[11,-19],[15,-5],[12,10],[1,23],[-12,11]],glass,INK,2);
      drawPoly(ctx, [[-11,4],[-11,-4],[7,-20],[10,-17]],'#efffff',null);
      drawPoly(ctx, [[-6,16],[11,-3],[11,2],[-5,17]],'#91fff8',null);
      drawPoly(ctx, [[-9,-1],[-3,-4],[0,-14],[3,-5],[10,-2],[3,1],[1,12],[-2,2]],'#e8ffff','#194b85',1.4);
      drawGlow(ctx,0,-2,14,'#5dfcfe',0.72);
      for (const x of [-14,16]) drawEllipseShaded(ctx,x,0,2.6,4,0,moonsteel,1.2);
    } else if (type === 'skeleton_shield') {
      drawEllipseShaded(ctx, 0, 0, 12, 15, 0, ['#8e6a4a', '#5a3d28', '#2a1a10'], 2.4);
      ctx.strokeStyle = '#7e8692';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawEllipseShaded(ctx, 0, 0, 4.5, 5, 0, ['#bfc8d4', '#6d7580', '#2d323a'], 1.8);
    } else if (type === 'crimson_shield') {
      const sg = ctx.createLinearGradient(-12, -18, 12, 18);
      sg.addColorStop(0, '#5a5f6c');
      sg.addColorStop(0.5, '#333540');
      sg.addColorStop(1, '#181820');
      drawPoly(ctx, [[-11, -18], [11, -18], [13, 2], [0, 21], [-13, 2]], sg, '#c2263c', 3.2);
      drawPoly(ctx, [[-12, -19], [12, -19], [14, 2], [0, 22], [-14, 2]], null, INK, 2.2);
      drawPoly(ctx,[[-11,-16],[2,-12],[11,-16],[3,-6],[0,12],[-4,0]],bossEnamel(ctx,['#ff726b','#aa163d','#510f22'],-17,24),INK,1.6);
      drawPoly(ctx, [[0, -10], [6, 0], [0, 10], [-6, 0]], '#d82842', INK, 1.6);
      drawPoly(ctx, [[0,-8],[3,0],[0,5],[-2,0]],'#ffbd71',null);
    }
    ctx.restore();
  }

  // ==================== WINGS (Carmilla & Ashvael) ====================

  function drawDemonWing(ctx, ax, ay, dir, flapDeg, scale, isFeathered, colors) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(dir * scale, scale);
    ctx.rotate(flapDeg * DEG);

    const g = ctx.createLinearGradient(0, -40, 82, 40);
    g.addColorStop(0, colors[0]);
    g.addColorStop(0.55, colors[1]);
    g.addColorStop(1, colors[2]);

    if (isFeathered) {
      // Huge tattered fallen-angel wing (Ashvael)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(28, -44, 78, -28);
      ctx.quadraticCurveTo(96, -6, 88, 22);
      // Tattered feather scallops
      ctx.lineTo(74, 14);
      ctx.lineTo(76, 36);
      ctx.lineTo(58, 22);
      ctx.lineTo(58, 44);
      ctx.lineTo(40, 28);
      ctx.lineTo(36, 46);
      ctx.lineTo(20, 24);
      ctx.lineTo(12, 34);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Feather rib highlights
      ctx.strokeStyle = 'rgba(255,95,110,0.34)';
      ctx.lineWidth = 2.0;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(12 + i * 14, -8 - i * 4);
        ctx.lineTo(26 + i * 17, 26 - i * 2);
        ctx.stroke();
      }
      // Overlapping feather plates follow the shoulder rotation.
      for (let i=4;i>=0;i--) {
        ctx.save();
        ctx.translate(10+i*13,-4-i*3);
        ctx.rotate((i-2)*-0.13);
        const tone = bossEnamel(ctx,['#cd5f79','#7b203e','#3c1026','#150d20'],-15,45);
        drawPoly(ctx, [[-7,3],[0,-15],[13,-13],[20,6],[14,3],[23,37],[5,19]],tone,INK,1.6);
        drawPoly(ctx, [[-2,-7],[6,-11],[14,0],[6,-6],[10,8]],'#f27480',null);
        ctx.restore();
      }
      drawPoly(ctx, [[8,-7],[21,-29],[51,-33],[79,-28],[45,-24],[18,-14]],bossEnamel(ctx,gilt,-33,23),INK,1.4);
      // Upper wing bone claw
      drawPoly(ctx, [[0, -2], [30, -36], [42, -32], [34, -44], [24, -38], [0, -8]], '#48303a', INK, 2.0);
    } else {
      // Giant crimson bat-demon wing (Carmilla)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(28, -36);
      ctx.lineTo(72, -24);
      ctx.quadraticCurveTo(58, -2, 68, 18);
      ctx.quadraticCurveTo(44, 8, 44, 30);
      ctx.quadraticCurveTo(22, 12, 16, 28);
      ctx.quadraticCurveTo(6, 12, 0, 8);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Wing fingers / blood veins
      ctx.strokeStyle = '#ff486c';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(28, -34);
      ctx.lineTo(68, 16);
      ctx.moveTo(28, -34);
      ctx.lineTo(44, 28);
      ctx.moveTo(28, -34);
      ctx.lineTo(16, 24);
      ctx.stroke();
      for(const [x,y] of [[16,28],[44,30],[68,18],[72,-24]]) {
        drawPoly(ctx, [[24,-34],[29,-38],[x+2,y-8],[x,y+7],[x-4,y-6]],
          bossEnamel(ctx,['#ffd07d','#a03545','#54062a'],-32,53),INK,1.4);
      }
      drawPoly(ctx,[[0,0],[20,-34],[28,-47],[36,-30],[27,-23]],bossEnamel(ctx,gilt,-47,46),INK,1.4);
      drawEllipseShaded(ctx,28,-34,4.4,6,0,['#ffe895','#f22548','#540527'],1.2);
    }
    ctx.restore();
  }

  // ==================== HUMANOID KINEMATIC POSES ====================
  // Angles are in canvas degrees (0 = right, 90 = straight down, -90 = straight up, 180 = left)

  function getHeroPoses() {
    const poses = [];

    // 0..3: IDLE (4 frames)
    for (let i = 0; i < 4; i++) {
      const b = Math.sin((i / 4) * Math.PI * 2);
      poses.push({
        name: `idle_${i}`,
        torsoLean: 3 + b * 1.8,
        pelvisY: b * 1.8,
        backHip: 102,
        backKnee: 112,
        frontHip: 76,
        frontKnee: 86,
        backShoulder: 46 + b * 4,
        backElbow: 18 + b * 4,
        frontShoulder: 62 - b * 4,
        frontElbow: 16 - b * 5,
        weaponAngle: -28 - b * 4,
        capeWind: 116 + b * 7,
        capeWave: i * 1.4,
      });
    }

    // 4..9: WALK (6 frames — true opposing alternating leg & arm stride!)
    const walkCycle = [
      // f0: Front leg stride forward contact, back leg pushing behind
      { pelvisY: -1, lean: 7, fHip: 54, fKnee: 64, bHip: 124, bKnee: 142, fSh: 114, fEl: 76, bSh: 52, bEl: 20, wAng: -16, cw: 128 },
      // f1: Weight-bearing down on front leg, back leg lifting behind
      { pelvisY: 3.5, lean: 9, fHip: 76, fKnee: 96, bHip: 112, bKnee: 164, fSh: 94, fEl: 54, bSh: 70, bEl: 34, wAng: -24, cw: 134 },
      // f2: Passing — front leg under body, back leg swinging forward knee-high
      { pelvisY: -2.5, lean: 6, fHip: 96, fKnee: 106, bHip: 66, bKnee: 126, fSh: 62, fEl: 24, bSh: 100, bEl: 62, wAng: -32, cw: 126 },
      // f3: Back leg stride forward contact, front leg pushing behind
      { pelvisY: -1, lean: 7, fHip: 124, fKnee: 142, bHip: 54, bKnee: 64, fSh: 42, fEl: 10, bSh: 116, bEl: 82, wAng: -36, cw: 130 },
      // f4: Weight-bearing down on back leg, front leg lifting behind
      { pelvisY: 3.5, lean: 9, fHip: 112, fKnee: 164, bHip: 76, bKnee: 96, fSh: 68, fEl: 30, bSh: 92, bEl: 54, wAng: -28, cw: 136 },
      // f5: Passing — back leg under body, front leg swinging forward knee-high
      { pelvisY: -2.5, lean: 6, fHip: 66, fKnee: 126, bHip: 96, bKnee: 106, fSh: 96, fEl: 58, bSh: 66, bEl: 28, wAng: -20, cw: 124 },
    ];
    walkCycle.forEach((w, idx) => {
      poses.push({
        name: `walk_${idx}`,
        torsoLean: w.lean,
        pelvisY: w.pelvisY,
        frontHip: w.fHip,
        frontKnee: w.fKnee,
        backHip: w.bHip,
        backKnee: w.bKnee,
        frontShoulder: w.fSh,
        frontElbow: w.fEl,
        backShoulder: w.bSh,
        backElbow: w.bEl,
        weaponAngle: w.wAng,
        capeWind: w.cw,
        capeWave: idx * 1.1,
      });
    });

    // 10..13: RUN / DASH (4 frames — forward pitch + explosive scissor stride + streaming cape!)
    const runCycle = [
      { pelvisY: -3, lean: 22, fHip: 40, fKnee: 56, bHip: 140, bKnee: 185, fSh: 128, fEl: 82, bSh: 36, bEl: -8, wAng: -130, cw: 166 },
      { pelvisY: 2.5, lean: 24, fHip: 74, fKnee: 108, bHip: 112, bKnee: 172, fSh: 86, fEl: 40, bSh: 80, bEl: 34, wAng: -142, cw: 172 },
      { pelvisY: -3, lean: 22, fHip: 140, fKnee: 185, bHip: 40, bKnee: 56, fSh: 32, fEl: -14, bSh: 130, bEl: 88, wAng: -152, cw: 168 },
      { pelvisY: 2.5, lean: 24, fHip: 112, fKnee: 172, bHip: 74, bKnee: 108, fSh: 82, fEl: 36, bSh: 88, bEl: 44, wAng: -136, cw: 174 },
    ];
    runCycle.forEach((r, idx) => {
      poses.push({
        name: `run_${idx}`,
        torsoLean: r.lean,
        pelvisY: r.pelvisY,
        frontHip: r.fHip,
        frontKnee: r.fKnee,
        backHip: r.bHip,
        backKnee: r.bKnee,
        frontShoulder: r.fSh,
        frontElbow: r.fEl,
        backShoulder: r.bSh,
        backElbow: r.bEl,
        weaponAngle: r.wAng,
        capeWind: r.cw,
        capeWave: idx * 1.6,
      });
    });

    // 14..16: ATTACK1 (3 frames — Windup back -> Explosive forward cleave + slash arc -> Follow-through)
    poses.push({
      name: 'attack1_0',
      torsoLean: -14,
      pelvisY: 2,
      frontHip: 62,
      frontKnee: 84,
      backHip: 116,
      backKnee: 126,
      backShoulder: 36,
      backElbow: 8,
      frontShoulder: -132,
      frontElbow: -154,
      weaponAngle: -162,
      capeWind: 102,
      capeWave: 0.5,
    });
    poses.push({
      name: 'attack1_1',
      torsoLean: 22,
      pelvisY: 4,
      frontHip: 48,
      frontKnee: 74,
      backHip: 132,
      backKnee: 144,
      backShoulder: 130,
      backElbow: 102,
      frontShoulder: 6,
      frontElbow: -4,
      weaponAngle: 8,
      capeWind: 158,
      capeWave: 2.2,
      slash: { start: -105, end: 42, r: 50 },
    });
    poses.push({
      name: 'attack1_2',
      torsoLean: 12,
      pelvisY: 2,
      frontHip: 58,
      frontKnee: 82,
      backHip: 122,
      backKnee: 134,
      backShoulder: 108,
      backElbow: 72,
      frontShoulder: 44,
      frontElbow: 36,
      weaponAngle: 48,
      capeWind: 142,
      capeWave: 3.1,
      slash: { start: -32, end: 56, r: 44, alpha: 0.35 },
    });

    // 17..19: ATTACK2 (3 frames — Low reverse coil -> Upward rising uppercut slash -> High finish)
    poses.push({
      name: 'attack2_0',
      torsoLean: 14,
      pelvisY: 6,
      frontHip: 56,
      frontKnee: 94,
      backHip: 122,
      backKnee: 142,
      backShoulder: 28,
      backElbow: 10,
      frontShoulder: 122,
      frontElbow: 92,
      weaponAngle: 128,
      capeWind: 136,
      capeWave: 1.0,
    });
    poses.push({
      name: 'attack2_1',
      torsoLean: -10,
      pelvisY: -3,
      frontHip: 60,
      frontKnee: 72,
      backHip: 124,
      backKnee: 136,
      backShoulder: 118,
      backElbow: 88,
      frontShoulder: -66,
      frontElbow: -72,
      weaponAngle: -64,
      capeWind: 150,
      capeWave: 2.8,
      slash: { start: 82, end: -76, r: 52 },
    });
    poses.push({
      name: 'attack2_2',
      torsoLean: -4,
      pelvisY: -1,
      frontHip: 68,
      frontKnee: 82,
      backHip: 112,
      backKnee: 122,
      backShoulder: 74,
      backElbow: 40,
      frontShoulder: -48,
      frontElbow: -42,
      weaponAngle: -46,
      capeWind: 134,
      capeWave: 3.6,
      slash: { start: 18, end: -72, r: 44, alpha: 0.35 },
    });

    // 20..21: JUMP (2 frames — Rising knees tucked / Descending legs extended)
    poses.push({
      name: 'jump_0',
      airborneOffset: -12,
      torsoLean: 10,
      pelvisY: 0,
      frontHip: 34,
      frontKnee: 112,
      backHip: 62,
      backKnee: 140,
      backShoulder: -42,
      backElbow: -72,
      frontShoulder: -66,
      frontElbow: -88,
      weaponAngle: -82,
      capeWind: 96,
      capeWave: 1.4,
    });
    poses.push({
      name: 'jump_1',
      airborneOffset: -6,
      torsoLean: -4,
      pelvisY: 0,
      frontHip: 64,
      frontKnee: 88,
      backHip: 114,
      backKnee: 132,
      backShoulder: -124,
      backElbow: -102,
      frontShoulder: -18,
      frontElbow: -32,
      weaponAngle: -28,
      capeWind: -145,
      capeWave: 2.7,
    });

    // 22: GUARD (1 frame — unmistakable braced shield/weapon guard in front!)
    poses.push({
      name: 'guard_0',
      isGuard: true,
      torsoLean: -8,
      pelvisY: 5,
      frontHip: 58,
      frontKnee: 92,
      backHip: 120,
      backKnee: 134,
      backShoulder: 22,
      backElbow: -36,
      frontShoulder: 36,
      frontElbow: -42,
      weaponAngle: -78,
      capeWind: 112,
      capeWave: 0.8,
    });

    // 23: HURT (1 frame — recoiling backward stagger)
    poses.push({
      name: 'hurt_0',
      torsoLean: -24,
      headPitch: -20,
      pelvisY: 3,
      frontHip: 68,
      frontKnee: 102,
      backHip: 124,
      backKnee: 144,
      backShoulder: -135,
      backElbow: -115,
      frontShoulder: -38,
      frontElbow: -14,
      weaponAngle: -10,
      capeWind: 78,
      capeWave: 2.0,
    });

    // 24: DOWN (1 frame — completely knocked flat on ground!)
    poses.push({
      name: 'down_0',
      isDown: true,
    });

    // 25: MAGIC (1 frame — heroic weapon raised spellcast!)
    poses.push({
      name: 'magic_0',
      isMagic: true,
      torsoLean: -8,
      pelvisY: -3,
      frontHip: 72,
      frontKnee: 84,
      backHip: 108,
      backKnee: 120,
      backShoulder: -110,
      backElbow: -122,
      frontShoulder: -92,
      frontElbow: -98,
      weaponAngle: -92,
      capeWind: 148,
      capeWave: 3.0,
    });

    // 26: SLIDE (1 frame — low arcade sliding kick!)
    poses.push({
      name: 'slide_0',
      isSlide: true,
      torsoLean: -38,
      pelvisY: 22,
      frontHip: 14,
      frontKnee: 16,
      backHip: 76,
      backKnee: 158,
      backShoulder: 128,
      backElbow: 104,
      frontShoulder: 28,
      frontElbow: 8,
      weaponAngle: -24,
      capeWind: 166,
      capeWave: 2.5,
    });

    // 27: BACKHOP (1 frame — agile backward air evade)
    poses.push({
      name: 'backhop_0',
      airborneOffset: -10,
      torsoLean: -18,
      pelvisY: 0,
      frontHip: 44,
      frontKnee: 112,
      backHip: 82,
      backKnee: 152,
      backShoulder: 36,
      backElbow: -10,
      frontShoulder: 18,
      frontElbow: -20,
      weaponAngle: -32,
      capeWind: 42,
      capeWave: 1.9,
    });

    // 28..30: ATTACK3 (3 frames — Colossal overhead finisher cleave!)
    poses.push({
      name: 'attack3_0',
      torsoLean: -18,
      pelvisY: -2,
      frontHip: 66,
      frontKnee: 82,
      backHip: 116,
      backKnee: 132,
      backShoulder: -118,
      backElbow: -128,
      frontShoulder: -108,
      frontElbow: -122,
      weaponAngle: -135,
      capeWind: 116,
      capeWave: 1.1,
      isCharge: true,
    });
    poses.push({
      name: 'attack3_1',
      torsoLean: 26,
      pelvisY: 6,
      frontHip: 44,
      frontKnee: 76,
      backHip: 136,
      backKnee: 150,
      backShoulder: 126,
      backElbow: 92,
      frontShoulder: 28,
      frontElbow: 24,
      weaponAngle: 34,
      capeWind: 166,
      capeWave: 2.6,
      slash: { start: -132, end: 52, r: 58 },
    });
    poses.push({
      name: 'attack3_2',
      torsoLean: 18,
      pelvisY: 5,
      frontHip: 50,
      frontKnee: 82,
      backHip: 130,
      backKnee: 142,
      backShoulder: 108,
      backElbow: 78,
      frontShoulder: 56,
      frontElbow: 50,
      weaponAngle: 64,
      capeWind: 148,
      capeWave: 3.4,
      slash: { start: -48, end: 68, r: 50, alpha: 0.38 },
    });

    return poses;
  }

  function getEnemyHumanoidPoses() {
    const poses = [];
    // 0..1: IDLE (2f)
    for (let i = 0; i < 2; i++) {
      const b = i === 0 ? -1 : 1;
      poses.push({
        name: `idle_${i}`,
        torsoLean: 5 + b * 2.5,
        pelvisY: b * 2,
        backHip: 104,
        backKnee: 114,
        frontHip: 74,
        frontKnee: 86,
        backShoulder: 52 + b * 5,
        backElbow: 20 + b * 5,
        frontShoulder: 64 - b * 5,
        frontElbow: 18 - b * 6,
        weaponAngle: -24 - b * 6,
        capeWind: 118 + b * 9,
        capeWave: i * 1.8,
      });
    }
    // 2..5: WALK (4f)
    const wc = [
      { pelvisY: -1, lean: 9, fHip: 52, fKnee: 66, bHip: 126, bKnee: 146, fSh: 110, fEl: 70, bSh: 48, bEl: 16, wAng: -14, cw: 132 },
      { pelvisY: 3, lean: 11, fHip: 84, fKnee: 102, bHip: 96, bKnee: 152, fSh: 76, fEl: 36, bSh: 82, bEl: 46, wAng: -26, cw: 140 },
      { pelvisY: -1, lean: 9, fHip: 126, fKnee: 146, bHip: 52, bKnee: 66, fSh: 44, fEl: 10, bSh: 114, bEl: 76, wAng: -34, cw: 134 },
      { pelvisY: 3, lean: 11, fHip: 96, fKnee: 152, bHip: 84, bKnee: 102, fSh: 82, fEl: 44, bSh: 76, bEl: 38, wAng: -22, cw: 142 },
    ];
    wc.forEach((w, idx) =>
      poses.push({
        name: `walk_${idx}`,
        torsoLean: w.lean,
        pelvisY: w.pelvisY,
        frontHip: w.fHip,
        frontKnee: w.fKnee,
        backHip: w.bHip,
        backKnee: w.bKnee,
        frontShoulder: w.fSh,
        frontElbow: w.fEl,
        backShoulder: w.bSh,
        backElbow: w.bEl,
        weaponAngle: w.wAng,
        capeWind: w.cw,
        capeWave: idx * 1.5,
      })
    );
    // 6..8: ATTACK (3f)
    poses.push({
      name: 'attack_0',
      torsoLean: -14,
      pelvisY: 2,
      frontHip: 62,
      frontKnee: 84,
      backHip: 118,
      backKnee: 130,
      backShoulder: 36,
      backElbow: 8,
      frontShoulder: -126,
      frontElbow: -144,
      weaponAngle: -152,
      capeWind: 106,
      capeWave: 0.7,
    });
    poses.push({
      name: 'attack_1',
      torsoLean: 24,
      pelvisY: 4,
      frontHip: 48,
      frontKnee: 76,
      backHip: 132,
      backKnee: 146,
      backShoulder: 122,
      backElbow: 88,
      frontShoulder: 10,
      frontElbow: 2,
      weaponAngle: 14,
      capeWind: 158,
      capeWave: 2.3,
      slash: { start: -102, end: 48, r: 48 },
    });
    poses.push({
      name: 'attack_2',
      torsoLean: 12,
      pelvisY: 2,
      frontHip: 60,
      frontKnee: 84,
      backHip: 120,
      backKnee: 134,
      backShoulder: 92,
      backElbow: 58,
      frontShoulder: 48,
      frontElbow: 40,
      weaponAngle: 52,
      capeWind: 138,
      capeWave: 3.1,
      slash: { start: -24, end: 58, r: 42, alpha: 0.35 },
    });
    // 9: GUARD
    poses.push({
      name: 'guard_0',
      isGuard: true,
      torsoLean: -8,
      pelvisY: 4,
      frontHip: 60,
      frontKnee: 92,
      backHip: 120,
      backKnee: 136,
      backShoulder: 22,
      backElbow: -36,
      frontShoulder: 42,
      frontElbow: -32,
      weaponAngle: -72,
      capeWind: 112,
      capeWave: 0.8,
    });
    // 10: HURT
    poses.push({
      name: 'hurt_0',
      torsoLean: -24,
      headPitch: -18,
      pelvisY: 3,
      frontHip: 68,
      frontKnee: 102,
      backHip: 126,
      backKnee: 146,
      backShoulder: -130,
      backElbow: -110,
      frontShoulder: -36,
      frontElbow: -12,
      weaponAngle: -6,
      capeWind: 80,
      capeWave: 2.0,
    });
    // 11: DOWN
    poses.push({ name: 'down_0', isDown: true });
    return poses;
  }

  function getBossPoses() {
    const poses = [];
    // 0..2: IDLE (3f)
    for (let i = 0; i < 3; i++) {
      const b = Math.sin((i / 3) * Math.PI * 2);
      poses.push({
        name: `idle_${i}`,
        torsoLean: 3 + b * 2,
        pelvisY: b * 2.5,
        backHip: 104,
        backKnee: 114,
        frontHip: 74,
        frontKnee: 84,
        backShoulder: 48 + b * 5,
        backElbow: 20 + b * 5,
        frontShoulder: 58 - b * 5,
        frontElbow: 18 - b * 6,
        weaponAngle: -28 - b * 6,
        capeWind: 120 + b * 10,
        capeWave: i * 1.9,
        wingFlap: -14 + b * 18,
      });
    }
    // 3..6: WALK (4f)
    const wc = [
      { pelvisY: -2, lean: 8, fHip: 54, fKnee: 68, bHip: 124, bKnee: 142, fSh: 104, fEl: 66, bSh: 48, bEl: 16, wAng: -16, cw: 136, wf: -26 },
      { pelvisY: 4, lean: 11, fHip: 84, fKnee: 102, bHip: 96, bKnee: 148, fSh: 76, fEl: 36, bSh: 82, bEl: 48, wAng: -26, cw: 146, wf: 16 },
      { pelvisY: -2, lean: 8, fHip: 124, fKnee: 142, bHip: 54, bKnee: 68, fSh: 42, fEl: 10, bSh: 108, bEl: 72, wAng: -36, cw: 138, wf: -22 },
      { pelvisY: 4, lean: 11, fHip: 96, fKnee: 148, bHip: 84, bKnee: 102, fSh: 80, fEl: 42, bSh: 74, bEl: 36, wAng: -22, cw: 148, wf: 18 },
    ];
    wc.forEach((w, idx) =>
      poses.push({
        name: `walk_${idx}`,
        torsoLean: w.lean,
        pelvisY: w.pelvisY,
        frontHip: w.fHip,
        frontKnee: w.fKnee,
        backHip: w.bHip,
        backKnee: w.bKnee,
        frontShoulder: w.fSh,
        frontElbow: w.fEl,
        backShoulder: w.bSh,
        backElbow: w.bEl,
        weaponAngle: w.wAng,
        capeWind: w.cw,
        capeWave: idx * 1.5,
        wingFlap: w.wf,
      })
    );
    // 7..10: ATTACK (4f — High coil -> Overhead apex -> Explosive full cleave + giant arc -> Ground follow-through)
    poses.push({
      name: 'attack_0',
      torsoLean: -16,
      pelvisY: 2,
      frontHip: 62,
      frontKnee: 84,
      backHip: 118,
      backKnee: 130,
      backShoulder: -110,
      backElbow: -124,
      frontShoulder: -128,
      frontElbow: -142,
      weaponAngle: -154,
      capeWind: 104,
      capeWave: 0.6,
      wingFlap: -38,
      isCharge: true,
    });
    poses.push({
      name: 'attack_1',
      torsoLean: -4,
      pelvisY: -4,
      frontHip: 56,
      frontKnee: 74,
      backHip: 124,
      backKnee: 138,
      backShoulder: -70,
      backElbow: -82,
      frontShoulder: -68,
      frontElbow: -72,
      weaponAngle: -78,
      capeWind: 134,
      capeWave: 1.5,
      wingFlap: -18,
      slash: { start: -150, end: -45, r: 78, alpha: 0.55 },
    });
    poses.push({
      name: 'attack_2',
      torsoLean: 24,
      pelvisY: 5,
      frontHip: 44,
      frontKnee: 74,
      backHip: 136,
      backKnee: 150,
      backShoulder: 124,
      backElbow: 90,
      frontShoulder: 16,
      frontElbow: 10,
      weaponAngle: 20,
      capeWind: 166,
      capeWave: 2.6,
      wingFlap: 26,
      slash: { start: -125, end: 48, r: 86, alpha: 0.92 },
    });
    poses.push({
      name: 'attack_3',
      torsoLean: 16,
      pelvisY: 4,
      frontHip: 52,
      frontKnee: 82,
      backHip: 128,
      backKnee: 142,
      backShoulder: 106,
      backElbow: 74,
      frontShoulder: 54,
      frontElbow: 48,
      weaponAngle: 27,
      capeWind: 150,
      capeWave: 3.4,
      wingFlap: 8,
      slash: { start: -35, end: 68, r: 76, alpha: 0.4 },
    });
    // 11: MAGIC
    poses.push({
      name: 'magic_0',
      isMagic: true,
      torsoLean: -10,
      pelvisY: -5,
      frontHip: 72,
      frontKnee: 86,
      backHip: 108,
      backKnee: 122,
      backShoulder: -116,
      backElbow: -128,
      frontShoulder: -96,
      frontElbow: -102,
      weaponAngle: -96,
      capeWind: 152,
      capeWave: 3.0,
      wingFlap: -34,
    });
    // 12: GUARD / CHARGE WINDUP
    poses.push({
      name: 'guard_0',
      isGuard: true,
      torsoLean: 16,
      pelvisY: 6,
      frontHip: 50,
      frontKnee: 92,
      backHip: 130,
      backKnee: 146,
      backShoulder: 28,
      backElbow: -28,
      frontShoulder: 38,
      frontElbow: -24,
      weaponAngle: -64,
      capeWind: 146,
      capeWave: 1.4,
      wingFlap: -24,
    });
    // 13: HURT
    poses.push({
      name: 'hurt_0',
      torsoLean: -24,
      headPitch: -18,
      pelvisY: 3,
      frontHip: 68,
      frontKnee: 104,
      backHip: 126,
      backKnee: 146,
      backShoulder: -134,
      backElbow: -114,
      frontShoulder: -38,
      frontElbow: -14,
      weaponAngle: -8,
      capeWind: 82,
      capeWave: 2.0,
      wingFlap: 22,
    });
    // 14: DOWN
    poses.push({ name: 'down_0', isDown: true });
    return poses;
  }

  // ==================== HUMANOID CHARACTER DEFINITIONS ====================

  const HUMANOID_SPECS = {
    paladin: {
      hero: true,
      scale: 0.92,
      thighLen: 18,
      shinLen: 19,
      torsoLen: 26,
      upperArmLen: 15,
      forearmLen: 15,
      shoulderW: 12.5,
      pelvisW: 9.5,
      legR: [6.4, 5.2, 4.0],
      armR: [5.6, 4.6, 4.1],
      armorLight: '#fffefa',
      armorMid: '#afc6e1',
      armorDark: '#354169',
      backArmorLight: '#899ebc',
      backArmorMid: '#515b82',
      backArmorDark: '#21223b',
      trimColor: '#ffca54',
      clothColors: ['#ff5345', '#b21633', '#5b1126'],
      capeColors: ['#f14447', '#a31336', '#510d26'],
      headType: 'paladin_helm',
      weapon: 'paladin_sword',
      offhand: 'paladin_shield',
      heavyCuirass: true,
      slashOuter: 'rgba(255,214,92,0.82)',
      slashInner: '#fff9d6',
      magicColor: 'rgba(255,220,104,0.85)',
    },
    mercenary: {
      hero: true,
      scale: 0.95,
      thighLen: 18,
      shinLen: 18,
      torsoLen: 26,
      upperArmLen: 16,
      forearmLen: 15,
      shoulderW: 14.2,
      pelvisW: 10.5,
      legR: [7.0, 5.5, 4.0],
      armR: [6.6, 5.3, 4.5],
      armorLight: '#e3e4ed',
      armorMid: '#697388',
      armorDark: '#342c3b',
      backArmorLight: '#ad9c9c',
      backArmorMid: '#54404a',
      backArmorDark: '#2e1f2c',
      skinLight: '#eab892',
      skinMid: '#be825e',
      skinDark: '#72462e',
      bareArms: true,
      trimColor: '#e8523b',
      clothColors: ['#e16134', '#9a312a', '#510f23'],
      capeColors: ['#d74731', '#772234', '#390f20'],
      headType: 'mercenary_head',
      weapon: 'mercenary_axe',
      offhand: null,
      spikedPauldrons: true,
      heavyCuirass: true,
      slashOuter: 'rgba(255,82,42,0.84)',
      slashInner: '#ffe29c',
      magicColor: 'rgba(255,74,34,0.85)',
    },
    witchhunter: {
      hero: true,
      scale: 0.91,
      thighLen: 19,
      shinLen: 19,
      torsoLen: 25,
      upperArmLen: 15,
      forearmLen: 14,
      shoulderW: 10.8,
      pelvisW: 8.5,
      legR: [5.6, 4.5, 3.9],
      armR: [4.8, 4.0, 3.5],
      armorLight: '#babfe3',
      armorMid: '#534d7d',
      armorDark: '#22203e',
      backArmorLight: '#837fb5',
      backArmorMid: '#423557',
      backArmorDark: '#211835',
      trimColor: '#a3e6fc',
      clothColors: ['#66639b', '#382e55', '#171931'],
      capeColors: ['#7364a7', '#453569', '#1e1739'],
      headType: 'witchhunter_hat',
      weapon: 'witchhunter_rapier',
      offhand: 'witchhunter_crossbow',
      coatTail: true,
      slashOuter: 'rgba(110,232,255,0.84)',
      slashInner: '#ffffff',
      magicColor: 'rgba(110,224,255,0.85)',
    },
    cleric: {
      hero: true,
      scale: 0.91,
      thighLen: 18,
      shinLen: 19,
      torsoLen: 25,
      upperArmLen: 15,
      forearmLen: 14,
      shoulderW: 10.8,
      pelvisW: 9,
      legR: [5.6, 4.6, 3.9],
      armR: [4.9, 4.0, 3.5],
      armorLight: '#a38acb',
      armorMid: '#554177',
      armorDark: '#241a3f',
      backArmorLight: '#937bbb',
      backArmorMid: '#47355e',
      backArmorDark: '#1b142c',
      trimColor: '#ffcc63',
      clothColors: ['#8d60cc', '#453271', '#211437'],
      capeColors: ['#825bc0', '#483279', '#22173f'],
      headType: 'cleric_veil',
      weapon: 'cleric_mace',
      offhand: 'cleric_censer',
      robeSkirt: true,
      slashOuter: 'rgba(220,164,255,0.84)',
      slashInner: '#fff6c8',
      magicColor: 'rgba(216,152,255,0.88)',
    },
    skeleton: {
      regular: true,
      scale: 0.96,
      thighLen: 18,
      shinLen: 18,
      torsoLen: 24,
      upperArmLen: 15,
      forearmLen: 14,
      shoulderW: 10,
      pelvisW: 8,
      legR: [3.2, 2.8, 3.4],
      armR: [2.8, 2.4, 2.4],
      armorLight: '#ece2cc',
      armorMid: '#b5a88e',
      armorDark: '#63594a',
      backArmorLight: '#c4b89e',
      backArmorMid: '#8c7e68',
      backArmorDark: '#4a4134',
      trimColor: '#767d88',
      clothColors: ['#6e5642', '#443426', '#211811'],
      capeColors: null,
      headType: 'skeleton_skull',
      weapon: 'skeleton_sword',
      offhand: 'skeleton_shield',
      isSkeleton: true,
      slashOuter: 'rgba(225,214,196,0.75)',
      slashInner: '#ffffff',
      magicColor: 'rgba(180,220,255,0.7)',
    },
    cultist: {
      regular: true,
      scale: 0.96,
      thighLen: 17,
      shinLen: 18,
      torsoLen: 25,
      upperArmLen: 14,
      forearmLen: 14,
      shoulderW: 10,
      pelvisW: 9,
      legR: [5.0, 4.2, 3.6],
      armR: [4.8, 4.4, 3.6],
      armorLight: '#9a2638',
      armorMid: '#641624',
      armorDark: '#2e0810',
      backArmorLight: '#741c2a',
      backArmorMid: '#4a0f1a',
      backArmorDark: '#21050b',
      trimColor: '#d4a254',
      clothColors: ['#8c2032', '#52101c', '#24060c'],
      capeColors: ['#701828', '#420c16', '#1e050a'],
      headType: 'cultist_hood',
      weapon: 'cultist_dagger',
      offhand: 'cultist_orb',
      robeSkirt: true,
      slashOuter: 'rgba(255,58,82,0.82)',
      slashInner: '#ffd0d8',
      magicColor: 'rgba(255,46,72,0.9)',
    },
    wraith: {
      regular: true,
      scale: 1.0,
      thighLen: 16,
      shinLen: 18,
      torsoLen: 26,
      upperArmLen: 16,
      forearmLen: 15,
      shoulderW: 11,
      pelvisW: 9,
      legR: [4.5, 3.8, 3.2],
      armR: [4.8, 4.2, 3.4],
      armorLight: '#4e7880',
      armorMid: '#26424a',
      armorDark: '#101d22',
      backArmorLight: '#365860',
      backArmorMid: '#1a2e34',
      backArmorDark: '#0b1418',
      trimColor: '#66fff0',
      clothColors: ['#365e66', '#1c343b', '#0b161a'],
      capeColors: ['#2e525a', '#162b30', '#091215'],
      headType: 'wraith_hood',
      weapon: 'wraith_scythe',
      offhand: null,
      isFloatingWraith: true,
      slashOuter: 'rgba(64,248,232,0.84)',
      slashInner: '#e0fffc',
      magicColor: 'rgba(72,255,240,0.88)',
    },
    mirror_knight: {
      regular: true,
      scale: 1.04, thighLen: 19, shinLen: 19, torsoLen: 26, upperArmLen: 16, forearmLen: 15,
      shoulderW: 14, pelvisW: 10, legR: [6.6, 5.4, 4.8], armR: [6.2, 5.4, 4.5],
      armorLight: '#e7feff', armorMid: '#689fd0', armorDark: '#263158',
      backArmorLight: '#a6b8ce', backArmorMid: '#47689f', backArmorDark: '#231a3b',
      trimColor: '#ffcd71', clothColors: ['#549cd6', '#265595', '#112445'],
      capeColors: ['#9cd5ee', '#365398', '#161e50'],
      headType: 'mirror_helm', weapon: 'mirror_sabre', offhand: 'mirror_shield',
      slashOuter: 'rgba(56,224,255,0.87)', slashInner: '#edfaff', magicColor: 'rgba(103,245,255,0.8)',
    },
    shadow_thief: {
      regular: true,
      scale: 0.92, thighLen: 18, shinLen: 18, torsoLen: 23, upperArmLen: 14, forearmLen: 14,
      shoulderW: 10, pelvisW: 8, legR: [5.6, 4.8, 3.8], armR: [4.5, 3.8, 3.6], hunchBias: 12,
      armorLight: '#ae76d7', armorMid: '#543767', armorDark: '#271733',
      backArmorLight: '#79558a', backArmorMid: '#372045', backArmorDark: '#20162a',
      trimColor: '#eab552', clothColors: ['#9d467f', '#651d53', '#33133a'], capeColors: null,
      headType: 'thief_hood', weapon: 'thief_hook', offhand: null,
      slashOuter: 'rgba(241,158,88,0.85)', slashInner: '#fff5b4', magicColor: 'rgba(255,214,76,0.85)',
    },
    crimson_knight: {
      regular: true,
      scale: 1.07,
      thighLen: 19,
      shinLen: 19,
      torsoLen: 27,
      upperArmLen: 16,
      forearmLen: 15,
      shoulderW: 13,
      pelvisW: 10,
      legR: [6.6, 5.4, 4.6],
      armR: [6.0, 5.0, 4.4],
      armorLight: '#787c88',
      armorMid: '#3e404a',
      armorDark: '#1c1d24',
      backArmorLight: '#585c66',
      backArmorMid: '#2d2e36',
      backArmorDark: '#13141a',
      trimColor: '#d9263e',
      clothColors: ['#a61e32', '#64101e', '#2a060c'],
      capeColors: ['#8c1a2c', '#520d18', '#22050a'],
      headType: 'crimson_helm',
      weapon: 'crimson_halberd',
      offhand: 'crimson_shield',
      spikedPauldrons: true,
      slashOuter: 'rgba(255,48,74,0.86)',
      slashInner: '#ffe0e4',
      magicColor: 'rgba(255,44,72,0.85)',
    },
    ghoul: {
      regular: true,
      scale: 0.94,
      thighLen: 17,
      shinLen: 17,
      torsoLen: 24,
      upperArmLen: 18,
      forearmLen: 17,
      shoulderW: 10,
      pelvisW: 8,
      legR: [4.6, 3.8, 3.2],
      armR: [4.2, 3.5, 3.0],
      armorLight: '#c4ccbe',
      armorMid: '#8a9486',
      armorDark: '#485046',
      backArmorLight: '#9aa494',
      backArmorMid: '#687264',
      backArmorDark: '#363d34',
      trimColor: '#a8222a',
      clothColors: ['#4a3f38', '#2c2420', '#161210'],
      capeColors: null,
      headType: 'ghoul_head',
      weapon: 'ghoul_claws',
      offhand: 'ghoul_claws',
      isGhoul: true,
      hunchBias: 16,
      slashOuter: 'rgba(56,232,168,0.82)',
      slashInner: '#d4fff0',
      magicColor: 'rgba(64,230,160,0.8)',
    },
    // ==================== 5 BOSSES (192x192) ====================
    boss_malakor: {
      scale: 1.28,
      thighLen: 19,
      shinLen: 19,
      torsoLen: 27,
      upperArmLen: 17,
      forearmLen: 16,
      shoulderW: 15,
      pelvisW: 11,
      legR: [7.2, 5.8, 5.0],
      armR: [6.4, 5.4, 4.6],
      armorLight: '#8a909e',
      armorMid: '#434652',
      armorDark: '#1b1c24',
      backArmorLight: '#626674',
      backArmorMid: '#30323c',
      backArmorDark: '#14151c',
      trimColor: '#ff5c38',
      clothColors: ['#9c242e', '#561218', '#26060a'],
      capeColors: ['#7c1c24', '#440e14', '#1c0508'],
      headType: 'malakor_helm',
      weapon: 'malakor_greatsword',
      offhand: null,
      spikedPauldrons: true,
      emberChest: true,
      heavyCuirass: true,
      slashOuter: 'rgba(255,74,34,0.88)',
      slashInner: '#ffe8a8',
      magicColor: 'rgba(255,64,42,0.9)',
    },
    boss_ossian: {
      scale: 1.28,
      thighLen: 18,
      shinLen: 19,
      torsoLen: 28,
      upperArmLen: 16,
      forearmLen: 15,
      shoulderW: 13,
      pelvisW: 9.5,
      legR: [4.4, 3.8, 3.6],
      armR: [4.4, 3.8, 3.4],
      armorLight: '#6676a0',
      armorMid: '#303a5c',
      armorDark: '#14192e',
      backArmorLight: '#48547a',
      backArmorMid: '#222a46',
      backArmorDark: '#0e1222',
      trimColor: '#66f4ff',
      clothColors: ['#504278', '#2a2146', '#120d22'],
      capeColors: ['#3c507c', '#1e2a48', '#0d1222'],
      headType: 'ossian_crown',
      weapon: 'ossian_staff',
      offhand: 'ossian_orb',
      isFloatingWraith: true,
      robeSkirt: true,
      slashOuter: 'rgba(72,244,255,0.88)',
      slashInner: '#e8ffff',
      magicColor: 'rgba(84,244,255,0.92)',
    },
    boss_carmilla: {
      scale: 1.26,
      thighLen: 19,
      shinLen: 19,
      torsoLen: 26,
      upperArmLen: 15,
      forearmLen: 15,
      shoulderW: 11.5,
      pelvisW: 9.5,
      legR: [5.8, 4.8, 4.0],
      armR: [5.0, 4.2, 3.6],
      armorLight: '#d42848',
      armorMid: '#86122a',
      armorDark: '#3c0714',
      backArmorLight: '#a41e38',
      backArmorMid: '#600d20',
      backArmorDark: '#2a050e',
      trimColor: '#f4c85a',
      clothColors: ['#c22040', '#740f24', '#320610'],
      capeColors: ['#a21632', '#600a1c', '#28040c'],
      headType: 'carmilla_mitre',
      weapon: 'carmilla_rapier',
      offhand: 'carmilla_orb',
      wings: { feathered: false, colors: ['#9a1834', '#540c1e', '#22040d'], scale: 1.06 },
      robeSkirt: true,
      heavyCuirass: true,
      slashOuter: 'rgba(255,34,82,0.88)',
      slashInner: '#ffe0ec',
      magicColor: 'rgba(255,40,92,0.92)',
    },
    boss_ignis: {
      scale: 1.34,
      thighLen: 17,
      shinLen: 17,
      torsoLen: 27,
      upperArmLen: 17,
      forearmLen: 17,
      shoulderW: 17,
      pelvisW: 12.5,
      legR: [8.6, 7.4, 6.4],
      armR: [8.2, 7.0, 5.8],
      armorLight: '#848a96',
      armorMid: '#484b56',
      armorDark: '#1e1f26',
      backArmorLight: '#606470',
      backArmorMid: '#323540',
      backArmorDark: '#14151c',
      trimColor: '#ff9628',
      clothColors: ['#78381e', '#4c1e10', '#240c06'],
      capeColors: null,
      headType: 'ignis_helm',
      weapon: 'ignis_hammer',
      offhand: null,
      spikedPauldrons: true,
      furnaceChest: true,
      heavyCuirass: true,
      slashOuter: 'rgba(255,126,28,0.9)',
      slashInner: '#fff0a6',
      magicColor: 'rgba(255,118,24,0.94)',
    },
    boss_ashvael: {
      scale: 1.32,
      thighLen: 19,
      shinLen: 19,
      torsoLen: 27,
      upperArmLen: 16,
      forearmLen: 16,
      shoulderW: 14.5,
      pelvisW: 10.5,
      legR: [6.8, 5.5, 4.7],
      armR: [6.0, 5.0, 4.4],
      armorLight: '#6a6474',
      armorMid: '#302b3a',
      armorDark: '#14101c',
      backArmorLight: '#4e4858',
      backArmorMid: '#241f2c',
      backArmorDark: '#0e0b14',
      trimColor: '#ecc05c',
      clothColors: ['#ae2034', '#681020', '#2c060e'],
      capeColors: ['#98182c', '#580c18', '#24040a'],
      headType: 'ashvael_crown',
      weapon: 'ashvael_eclipse_sword',
      offhand: null,
      eclipseHalo: true,
      wings: { feathered: true, colors: ['#802230', '#3e1520', '#180910'], scale: 1.12 },
      spikedPauldrons: true,
      heavyCuirass: true,
      slashOuter: 'rgba(255,34,72,0.92)',
      slashInner: '#ffe8c2',
      magicColor: 'rgba(255,46,84,0.95)',
    },
  };

  // ==================== HEADS / HELMS / HATS / CROWNS ====================

  function bossEnamel(ctx, colors, y, h) {
    const g = ctx.createLinearGradient(-5, y, 6, y + h);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  const gilt = ['#fff7ac', '#efab43', '#853527', '#3c1a24'];
  const moonsteel = ['#f7ffec', '#a3abc8', '#5b526e', '#231b31'];

  function drawBossHelm(ctx, headType) {
    const iron = headType === 'malakor_helm';
    const widow = headType === 'carmilla_mitre';
    const trim = iron ? moonsteel : gilt;
    const glow = iron ? '#ff6018' : widow ? '#ff104a' : '#f13aff';
    const metal = bossEnamel(ctx, trim, -27, 28);
    const poly = (points, fill, stroke = INK, width = 1.6) => drawPoly(ctx, points, fill, stroke, width);
    if (iron) {
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, 1);
        poly([[2,-12],[16,-21],[19,-31],[25,-24],[22,-14],[10,-4]], metal);
        poly([[18,-30],[16,-19],[6,-11],[19,-17]], '#fff2bd', null);
        poly([[6,-16],[13,-20],[18,-12],[9,-6]], bossEnamel(ctx, gilt, -19, 13));
        ctx.restore();
      }
      poly([[-13,-10],[-5,-17],[6,-15],[13,-7],[11,9],[3,15],[-11,8]], bossEnamel(ctx, trim, -16, 28));
      poly([[-4,-1],[14,-6],[11,7],[4,11],[-5,5]], '#1e0d1c');
      poly([[-14,-9],[-2,-13],[2,-23],[7,-13],[13,-9],[-2,-1],[-13,1]], bossEnamel(ctx, gilt, -19, 25));
      poly([[-1,2],[13,-4],[9,2],[2,4]], '#ff641c', null);
      drawGlow(ctx, 6, 0, 9, glow, 0.76);
      poly([[2,1],[11,-2],[8,1],[3,2]], '#fffcc6', null);
      for (let x = 1; x <= 10; x += 4) poly([[x,5],[x+2,4],[x+2,12],[x,11]], '#dfc8a1', INK, 0.8);
      poly([[-13,1],[-8,-6],[-3,-2],[-3,12],[-12,9]], metal);
    } else {
      // The face stays in shadow under the brow. These fine lines must still
      // read in a 20-pixel head on the native 960-pixel playfield.
      poly([[-12,-11],[7,-12],[3,5],[-9,12],[-8,19],[-20,12],[-17,1]], widow ? '#700e31' : '#311835');
      poly([[-6,-5],[9,-9],[10,0],[12,2],[9,3],[8,9],[4,11],[-5,6]], bossEnamel(ctx, ['#d4858b','#ffefd0','#bf8286'], -7, 17));
      poly([[-6,-5],[3,1],[11,-4],[9,0],[5,3],[0,3]], '#43112c', null);
      poly([[1,0],[7,1],[4,2]], glow, null);
      poly([[4,6],[9,5],[8,7]], '#89122f', null);
      poly([[-12,-5],[-4,-8],[1,-4],[-4,1],[-7,12],[-10,1],[-14,7]], widow ? '#351525' : '#d0b4d4', INK, 1.2);
      if (widow) {
        poly([[-13,-6],[-10,-21],[0,-29],[11,-22],[12,-6]], bossEnamel(ctx, ['#ff8064','#b90e42','#480f2d'], -30, 27));
        poly([[-11,-19],[0,-28],[10,-21],[0,-23]], '#ffcb72', null);
        poly([[-6,-7],[-2,-20],[1,-16],[5,-21],[7,-7]], metal, INK, 1);
      } else {
        poly([[-13,-5],[-22,-25],[-10,-19],[-5,-24],[3,-33],[7,-19],[19,-25],[11,-7]], metal);
        poly([[-11,-10],[-17,-20],[-4,-14],[4,-28],[7,-13],[15,-20],[10,-9]], '#431440', null);
      }
      poly([[-17,-17],[-3,-10],[4,-15],[11,-11],[15,-17],[11,-5],[5,-6],[3,-3],[-9,-6]], bossEnamel(ctx, gilt, -16, 13));
      poly([[-2,-10],[3,-17],[8,-10],[3,-5]], glow, INK, 1.1);
      poly([[1,-11],[3,-15],[4,-11],[3,-9]], '#fffbc5', null);
      drawEllipseShaded(ctx, -6, 6, 2.2, 4.3, 0, gilt, 1.1);
    }
  }

  function drawBossRegalia(ctx, id, spec, sk, pose) {
    const widow = id === 'boss_carmilla';
    const iron = id === 'boss_malakor';
    const edge = iron ? moonsteel : gilt;
    const s = spec.scale;
    const wave = Math.sin(pose.capeWave || 0);
    const enamel = [iron ? '#afc6da' : '#ff9781', spec.armorLight, spec.armorMid, spec.armorDark];
    ctx.save();
    ctx.translate(sk.pelvis.x, sk.pelvis.y);
    ctx.scale(s,s);
    // Layered hip plates and split, windblown tabard
    const len = widow ? 31 : 24;
    drawPoly(ctx, [[-11,-2],[8,-2],[2,len],[-6,len-7],[-19+wave*4,len+1],[-14,10]],
      bossEnamel(ctx, spec.clothColors, -3, len), INK, 1.5);
    drawPoly(ctx, [[-7,2],[4,4],[0,len-3],[-2,len-11],[-15+wave*4,len-5]], spec.clothColors[0], null);
    drawPoly(ctx, [[2,0],[9,0],[4,len],[-2,len-7],[2,len-5]], bossEnamel(ctx, edge, 0, len), INK, 0.8);
    for (let i=2;i>=0;i--) {
      const y = 5 * i;
      drawPoly(ctx, [[-11,y-3],[2,y],[0,y+8],[-16,y+4]], bossEnamel(ctx,enamel,y-3,10), INK, 1.3);
      drawPoly(ctx, [[-13,y+1],[0,y+5],[0,y+7],[-15,y+3]], edge[1], null);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(sk.torsoEnd.x, sk.torsoEnd.y);
    ctx.rotate(Math.atan2(sk.torsoEnd.x-sk.pelvis.x, sk.pelvis.y-sk.torsoEnd.y));
    ctx.scale(s,s);
    drawPoly(ctx,[[-12,4],[-22,-16],[-5,-6],[10,-10],[14,3],[10,12],[-11,14]],
      bossEnamel(ctx, spec.capeColors,-12,26), INK, 1.5);
    for(let i=2;i>=0;i--) {
      const y=3+i*6;
      drawPoly(ctx,[[-10,y-2],[12,y-4],[10,y+6],[5,y+11],[-10,y+5]],bossEnamel(ctx,enamel,y-5,17),INK,1.6);
      drawPoly(ctx,[[-4,y+4],[5,y+7],[11,y+3],[5,y+10]],edge[1],null);
    }
    drawPoly(ctx, [[4,10],[10,2],[15,8],[10,16]], edge[0],INK,1);
    drawPoly(ctx, [[7,9],[10,5],[13,8],[10,13]], iron?'#ff5221':'#ec1740',null);
    drawPoly(ctx,[[-12,21],[2,25],[10,21],[11,28],[1,31],[-14,27]],bossEnamel(ctx,edge,20,11),INK,1.5);
    ctx.restore();
  }

  function drawBossPauldron(ctx, id, spec, sk) {
    const iron = id === 'boss_malakor';
    const widow = id === 'boss_carmilla';
    const edge = iron ? moonsteel : gilt;
    const gem = iron ? '#ff520e' : widow ? '#f8274c' : '#ef41ff';
    ctx.save();
    ctx.translate(sk.frontShJ.x,sk.frontShJ.y);
    const size=spec.scale*(widow ? 0.85 : 1);
    ctx.scale(size,size);
    const trim = bossEnamel(ctx,edge,-16,24);
    const enamel = bossEnamel(ctx,['#ffe1da',spec.armorLight,spec.armorMid,spec.armorDark],-13,23);
    drawPoly(ctx,[[-14,-1],[-24,-17],[-10,-12],[-10,-21],[2,-8],[6,1]],trim,INK,1.6);
    drawPoly(ctx,[[-17,4],[-14,-7],[-4,-13],[5,-10],[10,-3],[10,5],[2,11],[-9,7]],enamel,INK,1.9);
    drawPoly(ctx,[[-17,2],[-7,4],[3,7],[9,1],[9,6],[3,12],[-9,8],[-18,6]],trim,INK,1.1);
    drawPoly(ctx,[[-14,-4],[-5,-11],[3,-9],[-6,-7]],edge[0],null);
    drawPoly(ctx,[[-9,-2],[-2,-10],[5,-2],[0,7]],trim,INK,1.1);
    drawPoly(ctx,[[-6,-2],[-2,-7],[2,-2],[0,4]],gem,INK,0.8);
    drawGlow(ctx,-2,-2,8,gem,0.56);
    drawPoly(ctx,[[-4,-2],[-2,-6],[-1,-3],[-2,0]],'#fff9bb',null);
    ctx.restore();
  }

  // Heroes use flat shadow planes and sharp highlights to keep faces and
  // heraldry readable in a 128px frame, even over a lit background.
  function jewel(ctx, x, y, r, color, rim = '#f5c766') {
    drawPoly(ctx, [[x,y-r*1.35],[x+r,y],[x,y+r*1.35],[x-r,y]], color, rim, 1.2);
    drawPoly(ctx, [[x-r*0.65,y],[x,y-r],[x,y+0.3]], '#fffcf1', null);
  }

  function drawHeroFace(ctx, type) {
    const p = (pts, fill, edge = null, weight = 1.5) => drawPoly(ctx, pts, fill, edge, weight);
    if (type === 'paladin_helm') {
      // Fluted sallet, drawn over the trailing horsehair crest.
      p([[-11,6],[-10,-6],[-6,-12],[1,-14],[8,-11],[11,-4],[10,7],[3,10],[-3,7]], '#465071', INK, 2);
      p([[-10,-2],[-8,-8],[-4,-12],[3,-12],[8,-8],[9,-5],[-3,-5],[-7,2]], '#98b0d2');
      p([[-9,-4],[-6,-10],[0,-12],[3,-11],[-4,-8]], '#fffef4');
      p([[-2,-15],[4,-14],[9,-6],[5,-5]], '#ec9e38', '#4c2c26', 1);
      p([[-2,-15],[2,-14],[7,-6],[4,-7]], '#fff7b5');
      p([[-4,-6],[12,-4],[10,5],[6,8],[-3,5]], '#141126');
      p([[0,-3],[11,-2],[7,0],[3,0]], '#54ceff');
      p([[4,-2],[11,-2],[6,-0.5]], '#f6ffff');
      p([[-2,-8],[12,-5],[13,-3],[-3,-5]], '#ffd86a', '#6a371d', 0.8);
      p([[-3,-1],[7,2],[11,0],[10,7],[5,10],[-3,6]], '#bccce6', INK, 1.1);
      p([[7,2],[11,0],[10,7],[5,10]], '#627197');
      p([[-2,0],[7,2],[6,4],[-2,2]], '#f8ffff');
      for (let x=0; x<=4; x+=2) p([[x,2],[x+1,2.5],[x+1,7],[x,6]], '#273252');
      p([[-12,3],[-5,-4],[-4,4],[-10,5]], '#a3b3da');
      jewel(ctx,-5,-4,2.7,'#b01e34');
      return;
    }

    const merc = type === 'mercenary_head';
    const hunter = type === 'witchhunter_hat';
    if (merc) {
      p([[-10,5],[-10,-3],[-14,-5],[-9,-6],[-12,-13],[-5,-11],[-6,-15],[2,-13],[8,-12],[11,-6],[8,2],[2,8]],
        '#48212a', INK, 1.9);
      p([[-9,-11],[-4,-8],[4,-11],[0,-12],[-6,-10]], '#b46a3f');
      p([[-11,-5],[-8,-8],[-6,-5],[-2,-8],[-5,-1],[-9,1]], '#774136');
    } else if (hunter) {
      // Silver hair fans out under the brim.
      p([[-7,-7],[-13,-1],[-14,5],[-21,10],[-16,10],[-19,15],[-8,12],[-5,16],[4,6],[5,-4]], '#767aa9', INK, 1.7);
      p([[-10,-2],[-14,6],[-18,9],[-11,7],[-7,1],[-10,10],[-3,4],[-3,-4]], '#d6ecff');
      p([[-13,4],[-11,-1],[-7,-4],[-10,2]], '#fffdfa');
    } else {
      p([[-16,13],[-13,-5],[-8,-13],[1,-16],[9,-11],[12,-5],[9,6],[12,12],[0,9]], '#332855', INK, 2);
      p([[-14,9],[-10,-5],[-7,-11],[1,-14],[-5,-6],[-7,4]], '#6a5896');
      p([[-6,-5],[4,-10],[10,-4],[9,5],[4,10],[-4,9]], '#ffebca', INK, 1.1);
    }

    // Three-quarter profile, cast shadow under the brow and a single lit eye.
    const cheek = merc ? '#e69960' : '#ffcd9c';
    p([[-6,-5],[8,-6],[10,-2],[9,0],[11,2],[9,3],[8,7],[4,9],[-1,7],[-6,1]], merc ? '#96503f' : '#c57469', INK, 1.25);
    p([[0,-5],[9,-4],[9,0],[10,2],[8,3],[8,6],[5,8],[0,4]], cheek);
    p([[1,1],[7,2],[5,4],[2,4]], merc ? '#ffc88b' : '#ffead1');
    p([[1,-2],[4,-2],[8,-1],[7,1],[3,1]], INK);
    p([[2,-1.5],[5,-1],[5,0.6],[3,0.5]], '#fffdee');
    p([[5,-1],[6.6,-1],[6.6,1],[5,1]], merc ? '#431c10' : '#1a6175');
    p([[1,-4],[8,-2],[8,-0.7],[4,-1.7]], '#491524');
    p([[5,5],[9,4],[8,5.5],[6,6]], '#792133');

    if (merc) {
      p([[-9,-7],[-2,-9],[10,-8],[10,-4],[0,-5],[-10,-3]], '#bd192c', INK, 1.2);
      p([[-8,-6],[-1,-8],[9,-7],[-1,-6]], '#ff7445');
      p([[-5,-2],[-1,1],[0,5],[4,4],[9,6],[7,10],[1,11],[-5,8],[-7,1]], '#462129', INK, 1.1);
      p([[-3,4],[1,7],[7,7],[2,9]], '#824430');
      p([[-7,-2],[-4,-3],[-3,2],[-6,2]], '#f1a670', '#552b2b', 1);
      p([[0,0],[2,0],[0,4]], '#aa4338');
    } else if (hunter) {
      p([[-7,-5],[4,-6],[-1,0],[-4,7],[-7,10],[-5,3],[-10,6]], '#e3edff', '#394269', 0.9);
      p([[-9,3],[-4,7],[9,6],[6,11],[-3,13],[-10,9]], '#a11940', INK, 1.3);
      p([[-8,5],[0,8],[8,7],[-1,10]], '#ff5558');
      p([[-10,-6],[-7,-17],[-3,-19],[6,-17],[9,-6]], '#312b53', INK, 1.8);
      p([[-8,-12],[-7,-16],[-3,-18],[5,-16],[-2,-16]], '#9689c2');
      p([[-9,-10],[1,-10],[8,-9],[9,-6],[-10,-6]], '#a61945');
      p([[-20,-7],[-11,-6],[-4,-7],[8,-6],[20,-3],[9,-3],[-3,-4],[-17,-3]], '#3f3963', INK, 1.6);
      p([[-19,-7],[-13,-6],[-4,-7],[16,-4],[-6,-5],[-13,-5]], '#bcbdee');
      jewel(ctx,1,-8,2.5,'#20b4d1','#fff1a0');
    } else {
      p([[-5,-5],[2,-10],[9,-7],[10,-4],[5,-6],[1,-3],[-3,1],[-3,7],[-6,3]], '#4a2530');
      p([[-12,10],[-8,-6],[-3,-11],[2,-14],[9,-10],[12,-4],[4,-8],[-1,-4],[-6,8]], '#cc8733', INK, 1.1);
      p([[-10,6],[-7,-6],[1,-12],[10,-7],[2,-10],[-5,-4]], '#fff39b');
      p([[-10,6],[-6,-6],[1,-10],[6,-9],[-1,-7],[-4,3]], '#372757');
      jewel(ctx,1,-10,3.1,'#b548fa');
      jewel(ctx,-6,1,1.8,'#9c42de');
    }
  }

  // The sheet only has room for 128px including the cape, so the hem lifts
  // and fans out with the wind instead of disappearing below the floor.
  function drawHeroCape(ctx, spec, sk, pose, floor) {
    const s = spec.scale, x = sk.torsoEnd.x - 6*s, y = sk.torsoEnd.y + 2*s;
    const wind = (pose.capeWind || 125) * DEG, wave = pose.capeWave || 0;
    const length = spec.coatTail ? 42 : 47;
    const a = Math.max((3-x)/s+8, Math.min(-12, Math.cos(wind)*length + Math.sin(wave)*4));
    const b = Math.min((floor-y)/s-9, Math.sin(wind)*length + Math.cos(wave)*3);
    const dx = Math.sin(wind)*10, dy = -Math.cos(wind)*11;
    const fold = a*0.53 - 4 + 4*Math.sin(wave), swing = b*0.5 + 4*Math.cos(wave);
    const [light, mid, shade] = spec.capeColors;
    const p = (pts, color, stroke = null, w = 1.3) => drawPoly(ctx, pts, color, stroke, w);
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(s,s);
    // Lift the outer edge and layer folds behind the silhouette.
    const tail = Math.max((3-x)/s, a-dx);
    const low = Math.min((floor-y)/s-1, b+dy);
    p([[6,0],[fold+10,swing+6],[a+dx,low],[a+2,b+dy*0.65],[a-2,b],[tail,b-dy],
      [fold-8,swing-8],[-6,-4]], shade, INK, 2);
    p([[-6,-4],[fold-8,swing-8],[tail,b-dy],[a+2,b],[fold+2,swing+4],[4,6]], mid);
    p([[-5,-4],[fold-7,swing-8],[tail,b-dy],[fold-4,swing-3],[3,1]], light);
    p([[0,2],[fold-3,swing],[tail+4,b-dy+2],[fold-6,swing-2]], shade);
    p([[-1,6],[fold+4,swing+2],[a+dx-1,low-3],[a+2,b]], mid);
    if (!spec.bareArms) {
      p([[tail+2,b-dy-2],[a+3,b-2],[a+dx,low-6],[a+2,b+0.5],[tail+1,b-dy]], spec.trimColor);
      p([[tail+1,b-dy-1],[fold-7,swing-8],[-5,-4],[fold-6,swing-6]], spec.trimColor);
    }
    ctx.restore();
  }

  // The cuirass follows the spine. The tabard hangs from a separate pivot
  // at the belt so the running and airborne silhouettes stay open.
  function drawHeroCostume(ctx, spec, sk, wave) {
    const p = (pts, color, stroke = null, w = 1.25) => drawPoly(ctx, pts, color, stroke, w);
    const paladin = spec.headType === 'paladin_helm';
    const { x, y } = sk.torsoEnd;
    const trim = spec.trimColor;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(x-sk.pelvis.x, sk.pelvis.y-y));
    ctx.scale(spec.scale,spec.scale);
    if (paladin) {
      // Tapered silver breastplate with a gilded central ridge.
      p([[-11,0],[12,0],[14,10],[10,18],[1,22],[-10,17]], '#687caf', INK, 1.8);
      p([[1,2],[11,2],[13,9],[8,14],[0,12]], '#f2f7ff');
      p([[10,2],[13,8],[8,15],[7,17]], '#abbde0');
      for (let i=0;i<2;i++) {
        const dy = i*4;
        p([[-9,10+dy],[4,14+dy],[11,10+dy],[10,14+dy],[4,18+dy],[-9,14+dy]], '#9db3d2', '#222544', 1);
      }
      p([[2,2],[5,5],[11,3],[8,7],[5,17]], '#ffce58', '#60341b', 1);
    } else if (spec.bareArms) {
      // Quilted oxblood leather and a studded baldric over the far shoulder.
      p([[-11,2],[12,1],[15,9],[10,22],[-9,21]], '#582833', INK, 1.6);
      p([[1,3],[12,4],[13,8],[4,12],[0,10]], '#ae573a');
      p([[-8,19],[10,1],[14,4],[-4,23]], '#40202b', INK);
      for (let i=0;i<4;i++) {
        const u = 10-i*4, v = 5+i*4;
        p([[u,v-1],[u+1.6,v],[u,v+1.5],[u-1.5,v]], '#ffcf73');
      }
      p([[-10,-6],[6,-5],[13,-1],[9,6],[6,3],[-8,7]], '#a51431', INK);
      p([[-8,-3],[6,1],[12,-1],[8,3]], '#ff4b3e');
    } else if (spec.coatTail) {
      p([[-9,1],[9,1],[11,7],[7,20],[10,28],[-9,27]], '#2d2845', INK);
      p([[2,1],[9,6],[5,12],[0,8]], '#95213d');
      p([[12,0],[10,8],[4,17],[7,8],[5,6]], '#bfc8ef');
      for (let i=0; i<3; i++) {
        const t = 13+i*3;
        p([[-3,t],[4,t-1],[4,t+1],[-3,t+1]], '#c68d53');
      }
    } else {
      p([[-8,1],[9,1],[11,7],[7,18],[10,27],[-9,27]], '#3d3266', INK);
      p([[1,3],[9,0],[5,16],[-5,22]], '#f5e6db');
      p([[-8,3],[0,10],[8,4],[6,18],[2,22],[-4,17]], '#7a55b2', '#2c183b', 1.3);
      p([[-6,2],[2,9],[10,2],[7,9],[2,13]], '#ffc45f');
      jewel(ctx,3,13,3.8,'#9c2ae5');
    }
    ctx.restore();

    ctx.save();
    ctx.translate(sk.pelvis.x, sk.pelvis.y);
    ctx.scale(spec.scale,spec.scale);
    const flap = Math.sin(wave)*3;
    const [light, mid, shade] = spec.clothColors;
    const drop = spec.robeSkirt ? 20 : 14;
    p([[-9,0],[7,1],[8+flap,drop-2],[3+flap,drop+2],[-8+flap,drop-3]], mid, INK, 1.5);
    p([[-1,1],[5,3],[5+flap,drop-1],[1+flap,drop-5]], light);
    p([[0,2],[-4+flap,drop-1],[1+flap,drop-5]], shade);
    p([[-6+flap,drop-5],[3+flap,drop-1],[8+flap,drop-5],[8+flap,drop-2],[3+flap,drop+2],[-7+flap,drop-3]], trim);
    if (paladin || spec.robeSkirt) {
      p([[1,4],[4,4],[3+flap,drop-3]], '#ffdb73');
      p([[-1,6],[6,6],[5,8],[0,8]], '#ffdb73');
    }
    p([[-11,-4],[3,-2],[10,-4],[10,1],[3,4],[-11,2]], '#543131', INK, 1.6);
    p([[-9,-3],[2,-1],[1,0],[-9,-1]], '#ba7a51');
    jewel(ctx,4,0,3.5,spec.robeSkirt ? '#ad50f6' : spec.coatTail ? '#1596ba' : '#bd2134');
    ctx.restore();
  }

  function drawHeroShoulder(ctx, spec, sk) {
    const p = (pts, color, stroke = null, w = 1.3) => drawPoly(ctx, pts, color, stroke, w);
    const { armorDark: dark, armorMid: mid, armorLight: light, trimColor: trim } = spec;
    ctx.save();
    ctx.translate(sk.frontShJ.x,sk.frontShJ.y);
    ctx.scale(spec.scale,spec.scale);
    if (spec.bareArms) {
      // Stacked iron plates, leather binding and a pair of curved fangs.
      p([[-13,4],[-12,-4],[-5,-9],[3,-8],[9,-1],[7,6],[0,9]], '#6c4239', INK, 2);
      for (let i=0; i<2; i++) {
        const x = -12+i*6, y = -3-i*3;
        p([[x,y],[x-5,y-7],[x+6,y-2]], '#e7cc9b', INK);
      }
      p([[-13,1],[-10,-5],[-5,-7],[3,-6],[8,0],[2,5],[-3,4]], mid, INK);
      p([[-12,-1],[-6,-6],[2,-5],[-4,-3]], light);
      p([[-11,0],[-4,2],[6,1],[2,6]], dark);
      for (let i=-1; i<=1; i++) drawEllipseShaded(ctx,-3+i*7,4-i*i*1.5,1.8,1.8,0,['#fffbc2','#e69942','#814135'],0.7);
      p([[-9,6],[-1,8],[7,5],[3,10],[-2,11]], '#dd3530', INK, 1);
    } else if (spec.coatTail) {
      // Folded scarf and a wing-shaped shoulder clasp.
      p([[-14,7],[-11,-4],[-4,-8],[4,-6],[7,2],[0,10]], '#5c2346', INK, 1.8);
      p([[-13,5],[-8,-5],[0,-6],[-7,-2]], '#d23c55');
      p([[-14,-1],[-7,1],[0,-2],[6,2],[0,9],[-9,7],[-4,5],[-11,4]], '#7989b9', INK);
      p([[-12,-1],[-2,2],[-5,3]], '#f3fdff');
      p([[-9,4],[0,4],[-3,6]], '#d1e5ff');
      jewel(ctx,1,1,3.8,'#209db9','#e3f8ff');
    } else if (spec.robeSkirt) {
      p([[-14,5],[-9,-6],[-2,-9],[5,-4],[7,5],[-2,10]], '#342454', INK, 1.6);
      p([[-11,2],[-7,-5],[0,-7],[-6,-1]], '#9b83db');
      p([[-14,2],[-3,6],[7,2],[6,6],[-2,10],[-14,6]], trim, INK);
      p([[-13,2],[-2,6],[-7,6]], '#fffdd9');
      p([[-10,-2],[-2,-4],[6,-2],[-2,3]], trim);
      jewel(ctx,-2,-2,4.4,'#a141ec','#fff09e');
    } else {
      p([[-15,4],[-11,-5],[-6,-9],[3,-8],[9,-2],[8,5],[0,10]], dark, INK, 1.9);
      p([[-14,3],[-9,-6],[-5,-8],[3,-7],[7,-2],[-1,2]], mid);
      p([[-13,1],[-9,-5],[-5,-7],[2,-6],[-6,-3]], light);
      p([[-16,0],[-3,5],[8,0],[8,4],[0,9],[-16,4]], trim, '#2c1c28');
      p([[-14,1],[-1,6],[7,1],[-1,8]], '#fff7ba');
      p([[-11,-1],[0,-4],[7,-2],[1,1],[-2,5],[-4,1]], '#fff4ad', '#713a17', 1.1);
      jewel(ctx,-1,-2,3.6,'#d21937');
    }
    ctx.restore();
  }


  function drawHeroBoot(ctx, spec, ankle, colors, tilt) {
    const [light, mid, dark] = colors;
    ctx.save();
    ctx.translate(ankle.x,ankle.y);
    ctx.rotate(tilt*DEG);
    ctx.scale(spec.scale,spec.scale);
    drawPoly(ctx,[[-6,-6],[4,-6],[6,-2],[11,0],[11,4],[-5,4]],dark,INK,1.8);
    drawPoly(ctx,[[-5,-5],[3,-5],[5,-2],[10,0],[6,1],[-5,0]],mid,null);
    drawPoly(ctx,[[-5,-6],[4,-6],[5,-4],[-5,-4]],spec.trimColor,INK,0.8);
    drawPoly(ctx,[[5,-2],[10,0],[6,1],[3,0]],light,null);
    drawPoly(ctx,[[-3,-3],[0,-3],[1,-1],[-3,-1]],light,null);
    ctx.restore();
  }

  // Match a pose's reach to the available frame by foreshortening the
  // animated prop along its axis. Never move the hand or change the rig.
  function drawHeroWeapon(ctx, type, angle, hx, hy, s) {
    const p = (pts, color, edge = null, weight = 1.3) => drawPoly(ctx, pts, color, edge, weight);
    const axe = type === 'mercenary_axe', mace = type === 'cleric_mace';
    const rapier = type === 'witchhunter_rapier', bow = type === 'witchhunter_crossbow';
    const length = bow ? 26 : rapier ? 58 : 54;
    const sin = Math.sin(angle * DEG), cos = Math.cos(angle * DEG);
    const extent = (origin, dir) => dir > 0 ? (126-origin)/s : (origin-2)/s;
    const reach = Math.min(extent(hx,cos)/Math.abs(cos), extent(hy,sin)/Math.abs(sin));
    let depth = Math.min(1, reach/length);
    // Wide heads must clear the corners of a frame as well as its tip.
    const half = axe ? 20 : mace ? 14 : bow ? 12 : 4;
    const width = Math.min(1, Math.sqrt(depth)*1.08);
    if (axe || mace || bow) {
      const d = bow ? 15 : axe ? 47 : 48;
      depth = Math.max(0.25, Math.min(depth,
        (extent(hx,cos)-half*width*Math.abs(sin))/(d*Math.abs(cos)),
        (extent(hy,sin)-half*width*Math.abs(cos))/(d*Math.abs(sin))));
    }
    ctx.save();
    ctx.scale(depth,width);
    if (axe || mace || bow) {
      const len = bow ? 16 : mace ? 31 : 38;
      p([[-14,-2.8],[len,-3],[len,3],[-14,2.8]], '#693927', INK, 2);
      p([[-14,-2],[len,-2],[len,-0.3],[-14,0]], '#d99051');
      if (!bow) {
        for (const x of [-13,10,15,21]) p([[x,-3],[x+3,-3],[x+1,3],[x-2,3]], '#f3b65e', '#57303b', 0.9);
      }
    } else {
      p([[-14,-2],[4,-2],[4,2],[-14,2]], '#a22e3d', INK, 1.8);
      drawEllipseShaded(ctx,-13,0,3.6,3.6,0,['#fffcd6','#e8a940','#784435'],1.6);
    }

    if (axe) {
      for (const side of [-1,1]) {
        ctx.save();
        ctx.scale(1,side);
        p([[22,3],[29,11],[25,19],[34,18],[43,13],[47,6],[43,2]], '#566484', INK, 2.2);
        p([[26,17],[34,14],[41,10],[46,5],[43,12],[35,18],[25,20]], '#dfe8ff', INK, 1.1);
        p([[26,18],[38,13],[32,18]], '#fffced');
        p([[29,6],[35,12],[42,5],[34,8]], '#d8372a');
        ctx.restore();
      }
      p([[40,-5],[54,0],[40,5]], '#d1dae4', INK);
      p([[20,-5],[30,-5],[34,-8],[42,-4],[42,4],[34,8],[30,5],[20,5]], '#333549', INK, 1.8);
      p([[21,-4],[32,-4],[29,-1],[21,-2]], '#bac7d9');
      jewel(ctx,34,0,4.5,'#f33a20');
    } else if (mace) {
      // Gilded reliquary with a faceted amethyst.
      p([[21,-5],[33,-5],[33,5],[21,5],[25,0]], '#d17f38', INK);
      p([[22,-4],[33,-4],[29,-1]], '#fff9b5');
      ctx.translate(40,0);
      for (let i=0; i<8; i++) {
        p([[-5,-7],[0,-14],[5,-7]], i%2 ? '#f9df88' : '#fffdd9', '#422032', 1.2);
        ctx.rotate(Math.PI/4);
      }
      drawEllipseShaded(ctx,0,0,9.5,9.5,0,['#ffe49d','#cb7828','#7e3c2a'],1.6);
      drawEllipseShaded(ctx,0,0,7.3,7.3,0,['#f6c5ff','#9342e1','#3e245d'],1.2);
      p([[-6,0],[-2,-2],[0,-6],[2,-2],[6,0],[2,2],[0,6],[-2,2]], '#fff5e3');
    } else if (bow) {
      p([[10,-12],[17,-7],[19,0],[17,7],[10,12],[14,4],[14,-4]], '#86a6cd', INK);
      p([[2,-1],[21,-1],[20,-3],[26,0],[20,3],[21,1],[2,1]], '#8bfbff');
      jewel(ctx,13,0,2.5,'#24749b','#fff4be');
    } else {
      const wide = rapier ? 3 : 5;
      const base = rapier ? '#6cd5fb' : '#93a3d2';
      p([[3,-wide],[length-9,-wide*.6],[length,0],[length-9,wide*.6],[3,wide]], base, INK, 1.9);
      p([[5,-wide],[length-9,-wide*.6],[length,0],[4,0]], '#f6fffe');
      p([[6,0],[length-12,0],[15,1.5]], rapier ? '#5bb0e4' : '#fff083');
      p([[5,wide],[length-8,wide*.6],[length,0],[length-11,1.5]], '#d6e5ff');
      if (rapier) {
        p([[-11,2],[-6,7],[2,8],[7,3],[5,9],[-2,11],[-8,8]], '#b8e7fc', INK);
        p([[1,-10],[5,-10],[5,-4],[11,0],[6,4],[3,10],[-1,9],[1,0]], '#b7c9f0', INK);
        jewel(ctx,5,0,3.6,'#067cba','#e0feff');
      } else {
        p([[-1,-12],[4,-13],[8,-6],[14,0],[8,6],[4,13],[-1,12],[2,5],[1,0],[2,-5]], '#e5a337', INK, 1.7);
        p([[0,-11],[4,-11],[7,-5],[13,0],[6,-2]], '#fff8bf');
        jewel(ctx,6,0,4,'#c41839','#ffdf71');
      }
    }
    ctx.restore();

    // The gloved hand stays the same size through the swing.
    drawEllipseShaded(ctx,-3,0,5.6,5,0, axe || bow ?
      ['#cc8151','#723734','#2b1526'] : ['#e6edff','#697bb4','#30324a'], 1.5);
    p([[-6,-1],[0,-2],[-1,0],[-5,1]], axe || bow ? '#ffc97d' : '#f5f7ff');
    p([[-5,2],[0,1],[-2,4]], '#34213d');
  }

  function drawSolarShield(ctx) {
    const p = (pts, color, edge = null, w = 1.4) => drawPoly(ctx, pts, color, edge, w);
    p([[-14,-15],[0,-20],[14,-15],[13,4],[0,22],[-13,4]], '#db953d', INK, 2);
    p([[-12,-14],[0,-18],[12,-14],[11,3],[0,18],[-11,3]], '#445585', '#fff29b', 1.3);
    p([[-10,-12],[0,-16],[0,16],[-10,2]], '#9fb9e0');
    p([[-10,-11],[-1,-14],[-10,-6]], '#fffdfa');
    for (const dir of [-1,1]) {
      ctx.save();
      ctx.scale(dir,1);
      p([[0,-6],[10,-9],[8,-5],[3,-2],[10,-3],[8,0],[0,3]], '#ffc14d', '#703326', 1.2);
      p([[3,-6],[10,-9],[7,-6]], '#fff6c9');
      ctx.restore();
    }
    p([[0,-16],[4,-10],[2,-5],[3,7],[0,16],[-3,7],[-2,-5],[-4,-10]], '#ffdf79', '#74331d');
    jewel(ctx,0,-3,4.8,'#e6243e','#fff5ad');
  }

  function drawFallenHero(ctx, spec, frameW, frameH) {
    const s = spec.scale;
    const cx = frameW / 2, y = frameH - 15;
    const armor = [spec.armorLight, spec.armorMid, spec.armorDark];
    drawEllipseShaded(ctx,cx-7,y+7,41*s,6*s,0,spec.capeColors,1.8);
    const sk = {
      torsoEnd: { x: cx-18*s, y },
      frontShJ: { x: cx-13*s, y: y+1 },
      pelvis: { x: cx+8*s, y }
    };
    for (const front of [false,true]) {
      const knee = { x: cx+25*s, y: front ? y-8 : y };
      const ankle = { x: cx+(front ? 39 : 45)*s, y: y+8 };
      const colors = front ? armor : [spec.backArmorLight,spec.backArmorMid,spec.backArmorDark];
      drawTaperedLimb(ctx,sk.pelvis.x,y,knee.x,knee.y,6*s,5*s,colors,2);
      drawTaperedLimb(ctx,knee.x,knee.y,ankle.x,ankle.y,5*s,4*s,colors,2);
      if (front) drawBracer(ctx,spec,knee,ankle,4.5);
      drawHeroBoot(ctx,spec,ankle,colors,0);
    }
    drawTaperedLimb(ctx,sk.torsoEnd.x,y,sk.pelvis.x,y,10*s,8*s,armor,1.6);
    ctx.save();
    ctx.translate(0,y);
    ctx.scale(1,0.56);
    ctx.translate(0,-y);
    drawHeroCostume(ctx,spec,sk,0);
    ctx.restore();
    drawHead(ctx,spec.headType,cx-31*s,frameH-(spec.coatTail ? 20 : spec.robeSkirt ? 18 : 16),-82,s*0.92);
    drawTaperedLimb(ctx,cx-13*s,y,cx+1,y+3,5*s,4*s,armor,2);
    drawHeroShoulder(ctx,spec,sk);
    const lift = spec.bareArms ? 20 : spec.robeSkirt ? 14 : 10;
    drawWeapon(ctx,spec.weapon,cx-4*s,y+1,-Math.atan2(lift-8,34)/DEG,s*0.85);
    if (spec.offhand === 'paladin_shield') drawShield(ctx,spec.offhand,cx+12*s,y-1,83,s*0.8);
  }

  function drawHead(ctx, headType, hx, hy, pitchDeg, scale = 1) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(pitchDeg * DEG);
    ctx.scale(scale, scale);

    if (headType === 'paladin_helm' || headType === 'mercenary_head' ||
        headType === 'witchhunter_hat' || headType === 'cleric_veil') {
      drawHeroFace(ctx, headType);
    } else if (headType === 'mirror_helm') {
      const silver = bossEnamel(ctx,['#ffffff','#b6eafb','#628ec6','#25335a'],-16,29);
      drawPoly(ctx,[[-12,-5],[-9,-14],[1,-19],[10,-12],[14,2],[9,12],[0,15],[-10,6]],silver,INK,2.1);
      drawPoly(ctx,[[-7,-5],[4,-2],[13,-7],[14,1],[7,6],[-4,1]],INK);
      drawPoly(ctx,[[0,-2],[7,0],[13,-4],[8,2],[2,1]],'#68faff',null);
      drawGlow(ctx,6,0,9,'#35dfff',0.64);
      drawPoly(ctx,[[-13,-3],[-24,-20],[-13,-16],[-15,-27],[0,-9],[-4,4]],silver,INK,1.8);
      drawPoly(ctx,[[-18,-17],[-8,-11],[-13,-21],[-4,-10],[-8,-5]],'#ffffff',null);
      drawPoly(ctx,[[-4,-10],[1,-24],[6,-15],[7,-3],[0,-7]],bossEnamel(ctx,gilt,-22,16),INK,1.5);
      drawEllipseShaded(ctx,-7,-4,4,5,0,gilt,1.5);
      for(let i=1;i<4;i++)drawPoly(ctx,[[i*3,5],[i*3+1.6,4],[i*3,11]],'#172144',null);
    } else if (headType === 'thief_hood') {
      drawPoly(ctx,[[-16,6],[-14,-5],[-20,-8],[-10,-17],[1,-19],[11,-9],[15,4],[7,11],[-7,12]],
        bossEnamel(ctx,['#dba0ef','#735698','#2d2243','#170e23'],-17,28),INK,2.4);
      drawPoly(ctx,[[-5,-5],[6,-12],[12,-5],[13,8],[4,12],[-6,4]],'#20152b',INK,1.7);
      drawPoly(ctx,[[-13,-5],[-1,-16],[14,-8],[6,-9]],'#eda850',INK,1.2);
      drawPoly(ctx,[[-3,-4],[6,-1],[12,-6],[10,0],[5,2],[0,0]],'#ffd35c',null);
      drawGlow(ctx,5,-1,7,'#ff9f19',0.56);
      drawPoly(ctx,[[-12,3],[3,4],[14,0],[11,10],[0,15],[-9,11]],bossEnamel(ctx,['#fe8b68','#ba2a51','#410f31'],2,12),INK,1.9);
      drawPoly(ctx,[[-5,6],[9,3],[-3,9]],'#fc956a',null);
      drawEllipseShaded(ctx,-9,0,3,4,0,gilt,1.1);
    } else if (headType === 'skeleton_skull') {
      // Ivory skull with sunken eye sockets & grinning jaw
      drawEllipseShaded(ctx, 0, -3, 9.5, 10, 0, ['#f6eedc', '#cbbda0', '#70634e'], 2.2);
      drawPoly(ctx, [[-3, 3], [8.5, 3], [7.5, 10], [-2, 9.5]], '#dfd2b8', INK, 2.0);
      drawPoly(ctx,[[-10,0],[-14,-11],[-8,-16],[2,-18],[12,-11],[9,-8],[-2,-6],[-3,3]],
        bossEnamel(ctx,['#e0d2bd','#9a6847','#403141'],-18,18),INK,2);
      drawPoly(ctx,[[-12,-6],[5,-11],[10,-10],[9,-7],[-12,-3]],'#e6b365',INK,1.2);
      // Hollow sockets & nasal cavity
      ctx.fillStyle = '#12080f';
      ctx.beginPath();
      ctx.ellipse(2, -3, 2.5, 3, 0, 0, Math.PI * 2);
      ctx.ellipse(7.5, -3, 2.0, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      drawGlow(ctx,5,-2,6,'#ff5240',0.65);
      ctx.fillStyle='#ff9e62';
      ctx.fillRect(1,-3,2,2);
      ctx.fillRect(7,-3,2,2);
      // Teeth lines
      ctx.strokeStyle = '#12080f';
      ctx.lineWidth = 1.4;
      for (let tx = 0; tx <= 6; tx += 2) {
        ctx.beginPath();
        ctx.moveTo(tx, 4);
        ctx.lineTo(tx, 8.5);
        ctx.stroke();
      }
    } else if (headType === 'cultist_hood') {
      // Pointed crimson cultist hood with void black face & glowing red eyes
      drawPoly(ctx, [[-12, 8], [-11, -7], [-2, -16], [10, -7], [11, 8]], '#7c182a', INK, 2.4);
      drawPoly(ctx,[[-13,1],[-19,-10],[-17,-22],[-1,-19],[9,-11],[-3,-11]],
        bossEnamel(ctx,['#ff6468','#bb2140','#500d27'],-23,19),INK,2);
      drawPoly(ctx,[[-13,-16],[-6,-23],[0,-13],[-7,-6]],bossEnamel(ctx,gilt,-24,18),INK,1.5);
      drawPoly(ctx,[[-10,-15],[-6,-20],[-4,-13],[-7,-11]],'#cf1343',null);
      // Gold occult edge
      ctx.strokeStyle = '#e0ae52';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(9, -6);
      ctx.lineTo(9, 7);
      ctx.stroke();
      // Pitch-black shadow face
      drawEllipseShaded(ctx, 3, 0, 6.8, 8.2, 0, ['#1a0810', '#090306', '#040103'], 1.5);
      // Glowing crimson eyes
      drawGlow(ctx, 2, -2, 6, '#ff2642', 0.9);
      drawGlow(ctx, 7, -2, 6, '#ff2642', 0.9);
      ctx.fillStyle = '#ff96a4';
      ctx.fillRect(1, -3, 2.5, 1.8);
      ctx.fillRect(6, -3, 2.5, 1.8);
    } else if (headType === 'wraith_hood') {
      // Tattered spectral abyssal teal hood with glowing cyan eyes
      drawPoly(ctx, [[-13, 9], [-12, -8], [-4, -17], [10, -8], [11, 8]], '#26444c', INK, 2.4);
      drawPoly(ctx,[[-14,8],[-23,-14],[-10,-10],[-6,-26],[12,-9],[4,-6],[-6,-1]],
        bossEnamel(ctx,['#c2fbff','#5c94a6','#2b2753'],-26,29),INK,2);
      drawPoly(ctx,[[-14,-9],[-6,-1],[-8,-16],[5,-9],[-4,-6],[-8,4]],'#6dfce8',null);
      drawEllipseShaded(ctx, 3, 0, 7, 8.5, 0, ['#0d181c', '#050a0c', '#020406'], 1.5);
      drawGlow(ctx, 2, -2, 7, '#42fff0', 0.95);
      drawGlow(ctx, 7.5, -2, 7, '#42fff0', 0.95);
      ctx.fillStyle = '#e4fffc';
      ctx.fillRect(1, -3, 2.8, 2);
      ctx.fillRect(6.5, -3, 2.8, 2);
    } else if (headType === 'crimson_helm') {
      // Flowing crimson horsehair plume behind helm
      drawFlowingCape(ctx, -4, -12, 22, 10, 152, 0.8, ['#d4263e', '#8c1226', '#3c0610'], true);
      // Dark steel horned great helm
      drawEllipseShaded(ctx, 0, -2, 10.5, 11.5, 0, ['#7e8490', '#3d404a', '#191a20'], 2.4);
      // Curved steel horns
      drawPoly(ctx, [[-6, -9], [-13, -19], [-8, -22], [-2, -11]], '#d4c8b4', INK, 2.0);
      drawPoly(ctx, [[4, -9], [11, -19], [6, -22], [1, -11]], '#d4c8b4', INK, 2.0);
      drawPoly(ctx,[[-12,-10],[-5,-16],[1,-12],[8,-14],[14,-6],[3,1],[-7,-3]],
        bossEnamel(ctx,['#ff984d','#ec2938','#620e2d'],-16,20),INK,1.8);
      drawPoly(ctx,[[-6,-2],[1,2],[10,0],[7,11],[1,15],[-6,6]],bossEnamel(ctx,moonsteel,-3,18),INK,1.6);
      // Crimson visor cross
      ctx.fillStyle = '#12080f';
      ctx.fillRect(1, -3, 9, 2.4);
      ctx.fillRect(5, -3, 2.4, 9);
      drawGlow(ctx, 5, -2, 6, '#ff2644', 0.8);
    } else if (headType === 'ghoul_head') {
      // Cadaverous pale hunched ghoul head with pointed ears & fanged mouth
      drawEllipseShaded(ctx, 1, -2, 9.5, 10, 0, ['#d2dacb', '#939e8c', '#4a5248'], 2.2);
      drawPoly(ctx, [[-7, -4], [-13, -9], [-7, 0]], '#9aa494', INK, 1.8);
      drawPoly(ctx,[[-11,5],[-20,-12],[-10,-7],[-14,-19],[-2,-13],[3,-18],[8,-11],[4,-7],[-4,-5]],
        bossEnamel(ctx,['#e4cebd','#62846f','#23413c'],-19,24),INK,1.8);
      drawPoly(ctx,[[-4,-8],[10,-5],[11,-2],[2,-1]],'#1a2432',INK,1.3);
      // Glowing pale eyes
      drawGlow(ctx, 3, -4, 5.5, '#f2ff8c', 0.88);
      drawGlow(ctx, 8, -4, 5.5, '#f2ff8c', 0.88);
      ctx.fillStyle = '#ffffd6';
      ctx.fillRect(2, -5, 2.4, 2);
      ctx.fillRect(7, -5, 2.4, 2);
      // Bloody fanged gaping maw
      drawPoly(ctx, [[1, 2], [10.5, 1.5], [9.5, 8], [1.5, 7]], '#5c121e', INK, 1.8);
      ctx.fillStyle = '#f2e8d4';
      for (let tx = 2.5; tx <= 8.5; tx += 2.2) {
        ctx.fillRect(tx, 2, 1.2, 2.4);
        ctx.fillRect(tx, 5.2, 1.2, 2.0);
      }
    } else if (headType === 'malakor_helm') {
      drawBossHelm(ctx, headType);
    } else if (headType === 'ossian_crown') {
      // Crowned Skeletal Arch-Lich
      drawEllipseShaded(ctx, 0, -2, 10, 11, 0, ['#f4ecda', '#c2b498', '#685c48'], 2.4);
      // Jagged Gold & Bone Necromancer Crown
      drawPoly(
        ctx,
        [[-10, -9], [-12, -21], [-5, -14], [0, -25], [5, -14], [11, -21], [10, -9]],
        '#e8bd56',
        INK,
        2.2
      );
      // Glowing spectral cyan eye sockets
      ctx.fillStyle = '#0c1018';
      ctx.fillRect(1, -5, 4, 4);
      ctx.fillRect(6.5, -5, 3.5, 4);
      drawGlow(ctx, 3, -3, 7, '#4cf8ff', 0.95);
      drawGlow(ctx, 8, -3, 7, '#4cf8ff', 0.95);
      ctx.fillStyle = '#e8ffff';
      ctx.fillRect(2, -4, 2, 2);
      ctx.fillRect(7, -4, 2, 2);
    } else if (headType === 'carmilla_mitre') {
      drawBossHelm(ctx, headType);
    } else if (headType === 'ignis_helm') {
      // Heavy anvil-plate molten golem head with furnace grille
      drawPoly(ctx, [[-11, -11], [10, -11], [13, 0], [10, 10], [-11, 10]], '#484b56', INK, 2.8);
      // Smokestack / anvil horns
      drawPoly(ctx, [[-9, -10], [-14, -20], [-6, -20], [-4, -10]], '#5e6270', INK, 2.2);
      drawPoly(ctx, [[4, -10], [8, -20], [15, -20], [10, -10]], '#5e6270', INK, 2.2);
      // Blazing molten furnace visor
      drawGlow(ctx, 6, -1, 12, '#ff7e1a', 0.96);
      ctx.fillStyle = '#fff08a';
      ctx.fillRect(1, -4, 10, 4.5);
      // Iron grille bars
      ctx.fillStyle = '#1b1c22';
      ctx.fillRect(4, -4, 1.6, 5);
      ctx.fillRect(8, -4, 1.6, 5);
    } else if (headType === 'ashvael_crown') {
      drawBossHelm(ctx, headType);
    }
    ctx.restore();
  }

  // ==================== HUMANOID FULL-BODY RIG RENDERER ====================

  function computeHumanoidSkeleton(spec, pose, originX, originY) {
    const s = spec.scale;
    const hunch = spec.hunchBias || 0;
    const lean = (pose.torsoLean || 0) + hunch;
    const pelvis = { x: originX, y: originY + (pose.pelvisY || 0) * s };

    const torsoEnd = polar(pelvis.x, pelvis.y, -90 + lean, spec.torsoLen * s);
    const neck = polar(torsoEnd.x, torsoEnd.y, -90 + lean * 0.6, 5 * s);
    const head = polar(neck.x, neck.y, -90 + (pose.headPitch || 0) + lean * 0.3, 8 * s);

    // Back & front hip offsets
    const backHipJ = { x: pelvis.x - 3.2 * s, y: pelvis.y + 1.5 * s };
    const frontHipJ = { x: pelvis.x + 3.2 * s, y: pelvis.y + 1.5 * s };

    const backKneeJ = polar(backHipJ.x, backHipJ.y, pose.backHip, spec.thighLen * s);
    const backAnkleJ = polar(backKneeJ.x, backKneeJ.y, pose.backKnee, spec.shinLen * s);

    const frontKneeJ = polar(frontHipJ.x, frontHipJ.y, pose.frontHip, spec.thighLen * s);
    const frontAnkleJ = polar(frontKneeJ.x, frontKneeJ.y, pose.frontKnee, spec.shinLen * s);

    // Shoulders
    const backShJ = { x: torsoEnd.x + 3.5 * s, y: torsoEnd.y + 3 * s };
    const frontShJ = { x: torsoEnd.x - 3.5 * s, y: torsoEnd.y + 3 * s };

    const backElJ = polar(backShJ.x, backShJ.y, pose.backShoulder, spec.upperArmLen * s);
    const backHandJ = polar(backElJ.x, backElJ.y, pose.backElbow, spec.forearmLen * s);

    const frontElJ = polar(frontShJ.x, frontShJ.y, pose.frontShoulder, spec.upperArmLen * s);
    const frontHandJ = polar(frontElJ.x, frontElJ.y, pose.frontElbow, spec.forearmLen * s);

    // Compute lowest boot bottom Y so we can align soles cleanly to ground!
    const footPad = 4.2 * s;
    const lowestFootY = spec.isFloatingWraith
      ? pelvis.y + 34 * s
      : Math.max(backAnkleJ.y + footPad, frontAnkleJ.y + footPad);

    return {
      pelvis,
      torsoEnd,
      neck,
      head,
      backHipJ,
      backKneeJ,
      backAnkleJ,
      frontHipJ,
      frontKneeJ,
      frontAnkleJ,
      backShJ,
      backElJ,
      backHandJ,
      frontShJ,
      frontElJ,
      frontHandJ,
      lowestFootY,
    };
  }

  function drawBoot(ctx, ankle, footDirDeg, scale, colors) {
    ctx.save();
    ctx.translate(ankle.x, ankle.y);
    ctx.rotate(footDirDeg * DEG);
    const g = ctx.createLinearGradient(-4 * scale, -4 * scale, 10 * scale, 4 * scale);
    g.addColorStop(0, colors[0]);
    g.addColorStop(0.5, colors[1]);
    g.addColorStop(1, colors[2]);
    drawPoly(
      ctx,
      [
        [-5 * scale, -3.5 * scale],
        [4 * scale, -3.5 * scale],
        [10.5 * scale, 1.5 * scale],
        [9.5 * scale, 4.2 * scale],
        [-5.5 * scale, 4.2 * scale],
      ],
      g,
      INK,
      2.2
    );
    ctx.restore();
  }

  function drawGhoulClawHand(ctx, hand, angDeg, scale) {
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(angDeg * DEG);
    ctx.scale(scale, scale);
    drawEllipseShaded(ctx,1,0,6,7,0,['#deedcb','#779878','#35483c'],1.6);
    for (let i = -1; i <= 1; i++) {
      const y=i*5;
      drawPoly(ctx,[[2,y-2],[11,y-2],[20,y+2+i*2],[12,y+1],[4,y+3]],
        bossEnamel(ctx,['#fff4ce','#e69a60','#8f2432'],y-4,8),INK,1.2);
    }
    ctx.restore();
  }

  function drawHumanoidDownFrame(ctx, spec, frameW, frameH) {
    // Completely flat horizontal knocked-out supine pose lying along y = frameH - 2!
    const s = spec.scale;
    const groundY = frameH - 2;
    const bodyY = groundY - 9 * s;
    const cx = frameW * 0.5;

    // Pooled cape underneath
    if (spec.capeColors) {
      drawEllipseShaded(ctx, cx - 6 * s, groundY - 5 * s, 36 * s, 7 * s, 0, spec.capeColors, 2.2);
    }

    // Back leg sprawled
    drawTaperedLimb(
      ctx,
      cx + 8 * s,
      bodyY - 1 * s,
      cx + 28 * s,
      bodyY - 4 * s,
      spec.legR[0] * s,
      spec.legR[1] * s,
      [spec.backArmorLight, spec.backArmorMid, spec.backArmorDark],
      2.2
    );
    drawTaperedLimb(
      ctx,
      cx + 28 * s,
      bodyY - 4 * s,
      cx + 42 * s,
      groundY - 5 * s,
      spec.legR[1] * s,
      spec.legR[2] * s,
      [spec.backArmorLight, spec.backArmorMid, spec.backArmorDark],
      2.2
    );

    // Horizontal torso resting on floor
    drawTaperedLimb(
      ctx,
      cx - 18 * s,
      bodyY,
      cx + 10 * s,
      bodyY + 1 * s,
      spec.shoulderW * 0.9 * s,
      spec.pelvisW * 0.9 * s,
      [spec.armorLight, spec.armorMid, spec.armorDark],
      2.4
    );

    // Tabard / sash across prone torso
    drawPoly(
      ctx,
      [
        [cx - 12 * s, bodyY - 6 * s],
        [cx + 10 * s, bodyY - 5 * s],
        [cx + 12 * s, bodyY + 5 * s],
        [cx - 10 * s, bodyY + 6 * s],
      ],
      spec.clothColors[0],
      INK,
      1.8
    );

    // Front leg bent slightly on ground
    drawTaperedLimb(
      ctx,
      cx + 8 * s,
      bodyY + 2 * s,
      cx + 24 * s,
      bodyY - 7 * s,
      spec.legR[0] * s,
      spec.legR[1] * s,
      [spec.armorLight, spec.armorMid, spec.armorDark],
      2.3
    );
    drawTaperedLimb(
      ctx,
      cx + 24 * s,
      bodyY - 7 * s,
      cx + 38 * s,
      groundY - 4 * s,
      spec.legR[1] * s,
      spec.legR[2] * s,
      [spec.armorLight, spec.armorMid, spec.armorDark],
      2.3
    );

    // Head resting back on left side
    drawHead(ctx, spec.headType, cx - 28 * s, bodyY - 1 * s, -82, s);

    // Sprawl front arm + dropped weapon resting flat on floor
    drawTaperedLimb(
      ctx,
      cx - 12 * s,
      bodyY + 2 * s,
      cx - 2 * s,
      groundY - 6 * s,
      spec.armR[0] * s,
      spec.armR[1] * s,
      [spec.armorLight, spec.armorMid, spec.armorDark],
      2.2
    );
    if (spec.weapon && spec.weapon !== 'ghoul_claws') {
      drawWeapon(ctx, spec.weapon, cx - 4 * s, groundY - 5 * s, 4, s * 0.85);
    }
    if (spec.offhand === 'paladin_shield' || spec.offhand === 'skeleton_shield' || spec.offhand === 'crimson_shield' || spec.offhand === 'mirror_shield') {
      drawShield(ctx, spec.offhand, cx + 10 * s, groundY - 8 * s, 72, s * 0.85);
    }
  }

  // Articulated plate edges. The long axis follows the joint, including on
  // airborne strikes where the forearm swings above the shoulder.
  function drawBracer(ctx, spec, start, end, radius) {
    const s = spec.scale;
    const dx = end.x - start.x, dy = end.y - start.y;
    const length = Math.hypot(dx, dy) / s;
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    ctx.scale(s, s);
    const r = radius + 0.6;
    const h = length - 2;
    const metal = ctx.createLinearGradient(-r, 0, r, 0);
    metal.addColorStop(0, spec.armorDark);
    metal.addColorStop(0.44, spec.armorMid);
    metal.addColorStop(0.64, spec.armorLight);
    metal.addColorStop(1, spec.armorDark);
    drawPoly(ctx, [[-r,1],[0,-2],[r,1],[r-1,h],[-r+1,h]], metal, INK, 1.4);
    drawPoly(ctx, [[-r,1],[0,4],[r,1],[r,3],[0,6],[-r,3]], spec.trimColor, INK, 0.7);
    drawPoly(ctx, [[-r+1,h-2],[r-1,h-2],[r,h],[-r,h]], spec.trimColor, INK, 0.9);
    ctx.restore();
  }

  function drawMantle(ctx, id, sk, spec, pose) {
    const s = spec.scale;
    ctx.save();
    ctx.translate(sk.head.x, sk.head.y);
    ctx.scale(s, s);
    ctx.rotate((pose.headPitch || 0) * DEG);
    const drift = 4 * Math.sin(pose.capeWave || 0);
    if (id === 'paladin' || id === 'crimson_knight') {
      // Split horsehair crest resting on the ridge of the sallet.
      const red = id === 'paladin';
      drawPoly(ctx, [[3,-12],[-1,-19],[-10,-22],[-18,-20],[-25,-14+drift],[-33,-13+drift],
        [-26,-8+drift],[-31,-4+drift],[-18,-7+drift],[-12,-13],[-7,-14],[-2,-10]],
        red ? '#b11d39' : '#372942', INK, 1.8);
      drawPoly(ctx, [[0,-17],[-9,-21],[-17,-19],[-24,-13+drift],[-16,-16],[-10,-18]],
        red ? '#ff6553' : '#ac85ad', null);
      drawPoly(ctx, [[-1,-15],[-10,-16],[-19,-9+drift],[-14,-10+drift],[-9,-13]],
        red ? '#5d0d22' : '#160c24', null);
    } else if (id === 'cleric') {
      ctx.strokeStyle = '#ffe194';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-2, -3, 16, 0.25, 6.1);
      ctx.stroke();
      for (let i=0;i<4;i++) {
        drawPoly(ctx, [[-4,-19],[0,-25],[2,-19],[0,-16]], '#ffce6b', '#47223b', 0.9);
        ctx.rotate(Math.PI/2);
      }
    } else if (id === 'witchhunter') {
      drawPoly(ctx, [[-5,-8],[-9,-20],[-18,-25],[-27,-24+drift],[-21,-17],[-16,-16],[-18,-14]],
        '#4878a0', INK, 1.3);
      drawPoly(ctx, [[-5,-9],[-20,-21],[-14,-15]], '#acf4fb', null);
    } else if (id === 'mercenary') {
      drawPoly(ctx, [[-6,-6],[-16,-10],[-27,-4+drift],[-36,-7+drift],[-31,1+drift],
        [-20,2+drift],[-15,-2],[-4,-1]], '#c8332f', INK, 1.4);
      drawPoly(ctx, [[-9,-6],[-22,7-drift],[-19,9-drift],[-10,5],[-5,-2]], '#971425', INK, 1.4);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(sk.pelvis.x, sk.pelvis.y);
    ctx.scale(s, s);
    const wind = 2 * Math.sin(pose.capeWave || 0);
    // Hanging lames on the forward hip, pivoting at the belt.
    ctx.rotate((pose.frontHip - 90) * DEG * 0.46);
    for (let i=2; i>=0; i--) {
      const y = i*3;
      drawPoly(ctx, [[-10,1+y],[-2,1+y],[-4+wind,7+y],[-14+wind,5+y]],
        i===1 ? spec.armorMid : spec.armorDark, INK, 1);
      drawPoly(ctx, [[-14+wind,4+y],[-4+wind,6+y],[-4+wind,7+y],[-14+wind,5+y]], spec.trimColor, null);
    }
    ctx.restore();
  }

  function drawPauldron(ctx, sk, spec) {
    ctx.save();
    ctx.translate(sk.frontShJ.x, sk.frontShJ.y);
    ctx.scale(spec.scale, spec.scale);
    const metal = ctx.createLinearGradient(-10,-9,1,6);
    metal.addColorStop(0, spec.armorLight);
    metal.addColorStop(0.48, spec.armorMid);
    metal.addColorStop(1, spec.armorDark);
    drawPoly(ctx, [[-13,4],[-10,-5],[-4,-10],[4,-9],[9,-3],[7,4],[-1,9]],
      metal, INK, 1.8);
    drawPoly(ctx, [[-11,0],[-5,-8],[2,-8],[-4,-6]], '#fff3d6', null);
    drawPoly(ctx, [[-13,2],[-1,5],[7,1],[7,4],[-1,9],[-13,5]], spec.trimColor, INK, 1.1);
    drawPoly(ctx, [[-5,-2],[-1,-7],[3,-2],[-1,4]], spec.trimColor, INK, 1);
    drawPoly(ctx, [[-3,-2],[-1,-5],[1,-2],[-1,1]], spec.clothColors[0], null);
    ctx.restore();
  }

  function drawSquadAttire(ctx, id, spec, sk, pose) {
    const silver = id === 'mirror_knight', thief = id === 'shadow_thief';
    const priest = id === 'cultist', spirit = id === 'wraith';
    const trim = spirit ? '#70ffec' : silver ? '#8aefff' : spec.trimColor;
    const tint = [spec.armorLight, spec.armorMid, spec.armorDark];
    const wave = Math.sin(pose.capeWave || 0);
    const poly = (pts, fill, width = 1.7) => drawPoly(ctx, pts, fill, width ? INK : null, width);
    ctx.save();
    ctx.translate(sk.pelvis.x, sk.pelvis.y);
    ctx.scale(spec.scale, spec.scale);
    if (thief) {
      // Gold pouch with a tied neck, bouncing independently of the legs.
      ctx.rotate(0.12 * wave);
      poly([[-20,-10],[-9,-12],[-14,-6],[-6,5],[-9,15],[-20,17],[-27,9],[-24,0],[-18,-5]],
        bossEnamel(ctx,['#ffcb7b','#ac572d','#522235'],-7,23),2);
      poly([[-24,5],[-18,-2],[-11,6],[-17,13]],bossEnamel(ctx,gilt,0,14));
      poly([[-20,-6],[-12,-9],[-11,-6],[-19,-3]],'#ffdc78',1);
    } else if (priest || spirit) {
      const hem = spirit ? 29 : 33;
      const col = spirit ? ['#417b91','#1b3b51','#110f24'] : ['#de3552','#841337','#220e28'];
      poly([[-9,-2],[7,-3],[15,hem-7],[7,hem-12],[4,hem],[-4,hem-6],[-19,hem-1],[-16,12]],
        bossEnamel(ctx,col,-4,38));
      poly([[-3,0],[5,-2],[8,hem-17],[2,hem-7],[-4,hem-15]],bossEnamel(ctx,gilt,-5,36),1.4);
      poly([[-1,1],[3,0],[4,hem-15],[2,hem-11]],col[1],0);
      if (spirit) {
        for (let i=0;i<3;i++) {
          const px=-16-i*5, py=4+i*8;
          poly([[px,py],[px-16-wave*5,py-7],[px-9,py+3],[px-23,py+6]],'#72fff2',0);
          drawGlow(ctx,px-9,py,9,'#22edee',0.65);
        }
      }
    } else if (id === 'ghoul') {
      poly([[-10,-4],[6,-4],[11,8],[4,5],[2,17],[-5,8],[-16,13],[-12,4],[-18,1]],bossEnamel(ctx,['#ca7652','#812638','#3c1838'],-4,21));
    } else {
      poly([[-9,0],[8,-3],[5,23],[-2,16],[-10,20],[-5,5]],bossEnamel(ctx,spec.clothColors,0,22));
      poly([[-7,1],[7,-1],[4,19],[1,14],[4,3]],trim,0);
      for (let i=1;i>=0;i--) {
        const y=i*5;
        poly([[-10,-3+y],[0,y],[-2,7+y],[-15,5+y]],bossEnamel(ctx,tint,y-3,10));
      }
    }
    ctx.restore();

    ctx.save();
    ctx.translate(sk.torsoEnd.x,sk.torsoEnd.y);
    ctx.rotate(Math.atan2(sk.torsoEnd.x-sk.pelvis.x,sk.pelvis.y-sk.torsoEnd.y));
    ctx.scale(spec.scale,spec.scale);
    if (thief) {
      poly([[-1,0],[-20,-6],[-37,-3],[-52,-13+wave*7],[-47,-4],[-57,-1+wave*7],[-37,5],[-25,0],[-14,10]],
        bossEnamel(ctx,['#ff7a7c','#d13357','#640e3b'],-10,18));
      poly([[-16,-3],[-38,0],[-45,-5],[-33,-4]],'#ffcb82',0);
      poly([[-11,5],[-16,-6],[5,0],[15,-2],[12,9],[6,13]],bossEnamel(ctx,['#ff9c73','#cf2856','#580f33'],-1,15));
    } else if (id === 'ghoul') {
      for (let i=0;i<4;i++) {
        const y=i*5;
        poly([[-8,y],[-20+i*2,y-9],[-13,y+4],[1,y+7],[8,y+3]],bossEnamel(ctx,['#cef1c9','#7f9989','#3c4651'],y-5,13));
        poly([[-8,y+1],[-2,y+3],[8,y+2],[3,y+6]],'#7effb1',0);
      }
    } else {
      const mantle = priest ? ['#ffe294','#c33852','#560b30'] : spirit ? ['#9cfff9','#396589','#14132d'] : tint;
      poly([[-13,7],[-17,-13],[0,-1],[11,-8],[13,7],[4,15]],bossEnamel(ctx,mantle,-12,28),2);
      poly([[-13,-9],[-1,1],[9,-5],[5,4],[-2,6]],trim,0);
      poly([[2,8],[9,1],[14,8],[8,16]],bossEnamel(ctx,gilt,1,14),1.3);
      poly([[5,8],[9,4],[12,8],[8,12]],spirit||silver?'#67fffd':'#ff3957',0);
    }
    poly([[-13,19],[3,23],[11,19],[10,26],[2,30],[-12,25]],bossEnamel(ctx,['#aa7257','#6f4640','#2d1922'],16,12));
    poly([[0,24],[6,20],[11,24],[6,30]],bossEnamel(ctx,gilt,21,10),1.2);
    ctx.restore();
  }

  function renderHumanoidFrame(ctx, id, pose, frameW, frameH) {
    const boss = ['boss_malakor', 'boss_carmilla', 'boss_ashvael'].includes(id);
    const dressed = ['paladin', 'mercenary', 'witchhunter', 'cleric', 'crimson_knight'].includes(id);
    const spec = HUMANOID_SPECS[id];
    const s = spec.scale;

    if (pose.isDown) {
      if (spec.hero) drawFallenHero(ctx, spec, frameW, frameH);
      else drawHumanoidDownFrame(ctx, spec, frameW, frameH);
      return;
    }

    // First compute skeleton at nominal origin to solve exact ground-foot alignment!
    const nominalX = frameW * (boss || spec.regular ? 0.5 : 0.44);
    const nominalY = frameH * 0.58;
    const probe = computeHumanoidSkeleton(spec, pose, nominalX, nominalY);
    const targetBottomY = frameH - 2 + (pose.airborneOffset || 0) * s;
    const dy = targetBottomY - probe.lowestFootY;
    const sk = computeHumanoidSkeleton(spec, pose, nominalX, nominalY + dy);

    const frontArmColors = spec.bareArms
      ? [spec.skinLight, spec.skinMid, spec.skinDark]
      : [spec.armorLight, spec.armorMid, spec.armorDark];
    const backArmColors = spec.bareArms
      ? ['#c48e6a', '#946244', '#523220']
      : [spec.backArmorLight, spec.backArmorMid, spec.backArmorDark];
    const frontLegColors = [spec.armorLight, spec.armorMid, spec.armorDark];
    const backLegColors = [spec.backArmorLight, spec.backArmorMid, spec.backArmorDark];

    // 1. Eclipse Halo behind Ashvael!
    if (spec.eclipseHalo) {
      const hx = sk.head.x;
      const hy = sk.head.y - 12 * s;
      drawGlow(ctx, hx, hy, 34 * s, 'rgba(255,46,24,0.85)', 0.85);
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hy, 18 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#070206';
      ctx.fill();
      ctx.strokeStyle = '#ff6a28';
      ctx.lineWidth = 3.2 * s;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx, hy, 19.5 * s, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd670';
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Magic/Charge aura behind character
    if (pose.isMagic || pose.isCharge) {
      drawGlow(ctx, sk.torsoEnd.x, sk.torsoEnd.y + 8 * s, 36 * s, spec.magicColor, pose.isMagic ? 0.72 : 0.45);
    }

    // 3. Back Wing (Carmilla / Ashvael) — symmetrically anchored behind shoulders!
    if (spec.wings) {
      const wf = pose.wingFlap || 0;
      drawDemonWing(
        ctx,
        sk.torsoEnd.x + 1 * s,
        sk.torsoEnd.y + 5 * s,
        1,
        wf * 0.7 - 10,
        spec.wings.scale * 0.92,
        spec.wings.feathered,
        spec.wings.colors
      );
      drawDemonWing(
        ctx,
        sk.torsoEnd.x - 5 * s,
        sk.torsoEnd.y + 5 * s,
        -1,
        wf * 0.7 - 6,
        spec.wings.scale,
        spec.wings.feathered,
        spec.wings.colors
      );
    }

    // 4. Flowing Cape / Duster Coat back layer
    if (spec.hero) {
      drawHeroCape(ctx, spec, sk, pose, frameH - 2);
    } else if (spec.capeColors) {
      drawFlowingCape(
        ctx,
        sk.torsoEnd.x - 5 * s,
        sk.torsoEnd.y + 2 * s,
        (spec.coatTail ? 48 : 54) * s,
        (spec.coatTail ? 18 : 22) * s,
        pose.capeWind || 125,
        pose.capeWave || 0,
        spec.capeColors,
        !spec.robeSkirt
      );
    }

    // 5. Back Arm & Offhand (drawn behind torso unless guarding!)
    if (!pose.isGuard) {
      drawTaperedLimb(ctx, sk.backShJ.x, sk.backShJ.y, sk.backElJ.x, sk.backElJ.y, spec.armR[0] * s, spec.armR[1] * s, backArmColors, 2.2);
      drawTaperedLimb(ctx, sk.backElJ.x, sk.backElJ.y, sk.backHandJ.x, sk.backHandJ.y, spec.armR[1] * s, spec.armR[2] * s, backArmColors, 2.2);
      if (spec.offhand === 'witchhunter_crossbow') {
        drawWeapon(ctx, 'witchhunter_crossbow', sk.backHandJ.x, sk.backHandJ.y, pose.backElbow * 0.4, s);
      } else if (spec.offhand === 'cultist_orb' || spec.offhand === 'ossian_orb' || spec.offhand === 'carmilla_orb') {
        const orbCol = spec.offhand === 'ossian_orb' ? '#58f8ff' : '#ff2e4c';
        drawGlow(ctx, sk.backHandJ.x + 2 * s, sk.backHandJ.y, 14 * s, orbCol, 0.9);
        drawEllipseShaded(ctx, sk.backHandJ.x + 2 * s, sk.backHandJ.y, 4.5 * s, 4.5 * s, 0, ['#ffffff', orbCol, '#400816'], 1.4);
      } else if (spec.offhand === 'cleric_censer') {
        drawGlow(ctx, sk.backHandJ.x, sk.backHandJ.y + 6 * s, 12 * s, 'rgba(255,222,112,0.8)', 0.7);
        drawEllipseShaded(ctx, sk.backHandJ.x, sk.backHandJ.y + 6 * s, 4.5 * s, 5.5 * s, 0, ['#fff0a6', '#d8a840', '#664812'], 1.6);
      } else if (spec.offhand === 'ghoul_claws') {
        drawGhoulClawHand(ctx, sk.backHandJ, pose.backElbow, s);
      } else if (spec.offhand && spec.offhand.endsWith('_shield')) {
        const shieldY = sk.backHandJ.y + (spec.hero && pose.isSlide ? -3 : 2) * s;
        drawShield(ctx, spec.offhand, sk.backHandJ.x + 2 * s, shieldY, -8, s);
      } else if (spec.hero && spec.bareArms) {
        drawBracer(ctx, spec, sk.backElJ, sk.backHandJ, spec.armR[1]);
        drawEllipseShaded(ctx,sk.backHandJ.x,sk.backHandJ.y,5*s,5*s,0,['#c57846','#773222','#321624'],1.6);
      }
    }

    // 6. Back Leg (skip for floating wraith/lich)
    if (!spec.isFloatingWraith) {
      drawTaperedLimb(ctx, sk.backHipJ.x, sk.backHipJ.y, sk.backKneeJ.x, sk.backKneeJ.y, spec.legR[0] * s, spec.legR[1] * s, backLegColors, 2.3);
      drawTaperedLimb(ctx, sk.backKneeJ.x, sk.backKneeJ.y, sk.backAnkleJ.x, sk.backAnkleJ.y, spec.legR[1] * s, spec.legR[2] * s, backLegColors, 2.3);
      if (spec.hero) drawHeroBoot(ctx, spec, sk.backAnkleJ, backLegColors, 0);
      else drawBoot(ctx, sk.backAnkleJ, 0, s, backLegColors);
    }

    // 7. Floating Spectral Lower Robe (Wraith & Ossian)
    if (spec.isFloatingWraith) {
      drawFlowingCape(
        ctx,
        sk.pelvis.x,
        sk.pelvis.y - 4 * s,
        38 * s,
        24 * s,
        98 + Math.sin(pose.capeWave || 0) * 14,
        pose.capeWave || 0,
        spec.clothColors,
        true
      );
    }

    // 8. Front Leg (skip for floating wraith/lich)
    if (!spec.isFloatingWraith) {
      drawTaperedLimb(ctx, sk.frontHipJ.x, sk.frontHipJ.y, sk.frontKneeJ.x, sk.frontKneeJ.y, spec.legR[0] * s, spec.legR[1] * s, frontLegColors, 2.4);
      // Knee armor guard
      if (!spec.isSkeleton && !spec.isGhoul) {
        drawEllipseShaded(ctx, sk.frontKneeJ.x + 1 * s, sk.frontKneeJ.y, 4.2 * s, 4.6 * s, 0, ['#eef4fa', spec.armorMid, spec.armorDark], 1.8);
      }
      drawTaperedLimb(ctx, sk.frontKneeJ.x, sk.frontKneeJ.y, sk.frontAnkleJ.x, sk.frontAnkleJ.y, spec.legR[1] * s, spec.legR[2] * s, frontLegColors, 2.4);
      if (dressed || boss || id === 'mirror_knight' || id === 'shadow_thief') drawBracer(ctx, spec, sk.frontKneeJ, sk.frontAnkleJ, spec.legR[1]);
      if (spec.hero) drawHeroBoot(ctx, spec, sk.frontAnkleJ, frontLegColors, pose.isSlide ? -30 : 0);
      else drawBoot(ctx, sk.frontAnkleJ, pose.isSlide ? -30 : 0, s, frontLegColors);
    }

    // 9. Pelvis, Skirt / Tabard & Sculpted Torso Armor
    if (spec.robeSkirt && !spec.isFloatingWraith) {
      drawFlowingCape(ctx, sk.pelvis.x, sk.pelvis.y - 2 * s, 30 * s, 16 * s, 96, pose.capeWave || 0, spec.clothColors, false);
    }
    drawTaperedLimb(
      ctx,
      sk.torsoEnd.x,
      sk.torsoEnd.y,
      sk.pelvis.x,
      sk.pelvis.y,
      spec.shoulderW * s,
      spec.pelvisW * s,
      [spec.armorLight, spec.armorMid, spec.armorDark],
      2.6
    );

    // Sculpted Gothic Cuirass / Gorget Mantle for armored heroes & bosses
    if (spec.heavyCuirass && !spec.hero) {
      const mx = (sk.torsoEnd.x + sk.pelvis.x) * 0.5;
      const my = (sk.torsoEnd.y + sk.pelvis.y) * 0.5;
      drawPoly(
        ctx,
        [
          [sk.torsoEnd.x - (spec.shoulderW + 1) * s, sk.torsoEnd.y + 1 * s],
          [sk.torsoEnd.x + (spec.shoulderW + 2) * s, sk.torsoEnd.y + 1 * s],
          [mx + (spec.pelvisW + 2) * s, my + 4 * s],
          [sk.pelvis.x + 2 * s, sk.pelvis.y + 2 * s],
          [mx - spec.pelvisW * s, my + 3 * s],
        ],
        makePerpGrad(
          ctx,
          sk.torsoEnd.x - 10 * s,
          sk.torsoEnd.y,
          sk.torsoEnd.x + 12 * s,
          sk.pelvis.y,
          14 * s,
          spec.armorLight,
          spec.armorMid,
          spec.armorDark
        ),
        INK,
        2.2
      );
      // Gorget trim collar
      ctx.strokeStyle = spec.trimColor;
      ctx.lineWidth = 2.0 * s;
      ctx.beginPath();
      ctx.moveTo(sk.torsoEnd.x - 7 * s, sk.torsoEnd.y + 2 * s);
      ctx.quadraticCurveTo(sk.torsoEnd.x + 2 * s, sk.torsoEnd.y + 7 * s, sk.torsoEnd.x + 9 * s, sk.torsoEnd.y + 2 * s);
      ctx.stroke();
    }

    // Skeleton exposed ribcage lines
    if (spec.isSkeleton) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6 * s;
      for (let i = 0; i < 3; i++) {
        const t = 0.25 + i * 0.22;
        const rx = sk.torsoEnd.x + (sk.pelvis.x - sk.torsoEnd.x) * t;
        const ry = sk.torsoEnd.y + (sk.pelvis.y - sk.torsoEnd.y) * t;
        ctx.beginPath();
        ctx.moveTo(rx - 6 * s, ry);
        ctx.lineTo(rx + 6 * s, ry);
        ctx.stroke();
      }
    }

    // Ignis blazing molten furnace chest core!
    if (spec.furnaceChest) {
      const cx = (sk.torsoEnd.x + sk.pelvis.x) * 0.5 + 3 * s;
      const cy = (sk.torsoEnd.y + sk.pelvis.y) * 0.5;
      drawGlow(ctx, cx, cy, 18 * s, 'rgba(255,112,24,0.88)', 0.85);
      drawEllipseShaded(ctx, cx, cy, 7.5 * s, 9 * s, 0, ['#fff8b8', '#ff9224', '#a82008'], 2.0);
      ctx.strokeStyle = '#1b1c22';
      ctx.lineWidth = 2.0 * s;
      ctx.beginPath();
      ctx.moveTo(cx - 5 * s, cy - 3 * s);
      ctx.lineTo(cx + 5 * s, cy - 3 * s);
      ctx.moveTo(cx - 5 * s, cy + 3 * s);
      ctx.lineTo(cx + 5 * s, cy + 3 * s);
      ctx.stroke();
    }

    // Malakor glowing ember breastplate cracks
    if (spec.emberChest) {
      const cx = (sk.torsoEnd.x + sk.pelvis.x) * 0.5 + 2 * s;
      const cy = (sk.torsoEnd.y + sk.pelvis.y) * 0.5;
      drawGlow(ctx, cx, cy, 12 * s, 'rgba(255,68,28,0.65)', 0.65);
      ctx.strokeStyle = '#ff7238';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(cx - 4 * s, cy - 5 * s);
      ctx.lineTo(cx + 2 * s, cy);
      ctx.lineTo(cx - 2 * s, cy + 6 * s);
      ctx.stroke();
    }

    // Front Surcoat / Tabard & Belt
    if (!spec.isGhoul && !spec.furnaceChest && !spec.hero) {
      const tx = (sk.torsoEnd.x + sk.pelvis.x) * 0.5 + 2 * s;
      const ty = (sk.torsoEnd.y + sk.pelvis.y) * 0.5;
      drawPoly(
        ctx,
        [
          [tx - 5.5 * s, sk.torsoEnd.y + 4 * s],
          [tx + 6.5 * s, sk.torsoEnd.y + 4 * s],
          [sk.pelvis.x + 7 * s, sk.pelvis.y + 15 * s],
          [sk.pelvis.x - 3 * s, sk.pelvis.y + 13 * s],
        ],
        spec.clothColors[0],
        INK,
        1.8
      );
      // Gold/crimson trim line down tabard
      ctx.strokeStyle = spec.trimColor;
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(tx + 1 * s, sk.torsoEnd.y + 6 * s);
      ctx.lineTo(sk.pelvis.x + 2 * s, sk.pelvis.y + 11 * s);
      ctx.stroke();
    }
    // Leather/iron belt buckle
    drawTaperedLimb(ctx, sk.pelvis.x - 8 * s, sk.pelvis.y, sk.pelvis.x + 8 * s, sk.pelvis.y, 2.8 * s, 2.8 * s, ['#5c3c28', '#382216', '#1a0e08'], 1.8);
    drawPoly(
      ctx,
      [
        [sk.pelvis.x + 1 * s, sk.pelvis.y - 3 * s],
        [sk.pelvis.x + 6 * s, sk.pelvis.y - 3 * s],
        [sk.pelvis.x + 6 * s, sk.pelvis.y + 3 * s],
        [sk.pelvis.x + 1 * s, sk.pelvis.y + 3 * s],
      ],
      spec.trimColor,
      INK,
      1.5
    );

    if (spec.regular) drawSquadAttire(ctx, id, spec, sk, pose);
    if (boss) drawBossRegalia(ctx, id, spec, sk, pose);
    if (spec.hero) drawHeroCostume(ctx, spec, sk, pose.capeWave || 0);
    if (dressed) drawMantle(ctx, id, sk, spec, pose);
    // 10. Head / Helm / Hat / Crown
    drawHead(ctx, spec.headType, sk.head.x, sk.head.y, pose.headPitch || 0, s);

    // 11. Front Arm & Primary Weapon!
    drawTaperedLimb(ctx, sk.frontShJ.x, sk.frontShJ.y, sk.frontElJ.x, sk.frontElJ.y, spec.armR[0] * s, spec.armR[1] * s, frontArmColors, 2.3);
    // Pauldron on front shoulder!
    if (!spec.isGhoul) {
      drawEllipseShaded(ctx, sk.frontShJ.x, sk.frontShJ.y - 1 * s, 7.2 * s, 6.2 * s, -0.2, [spec.armorLight, spec.armorMid, spec.armorDark], 2.2);
      if (spec.spikedPauldrons) {
        drawPoly(
          ctx,
          [
            [sk.frontShJ.x - 5 * s, sk.frontShJ.y - 4 * s],
            [sk.frontShJ.x - 10 * s, sk.frontShJ.y - 11 * s],
            [sk.frontShJ.x - 1 * s, sk.frontShJ.y - 6 * s],
          ],
          '#d8e0ea',
          INK,
          1.8
        );
      }
      ctx.strokeStyle = spec.trimColor;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(sk.frontShJ.x, sk.frontShJ.y - 1 * s, 5.5 * s, -Math.PI * 0.85, Math.PI * 0.15);
      ctx.stroke();
    }
    drawTaperedLimb(ctx, sk.frontElJ.x, sk.frontElJ.y, sk.frontHandJ.x, sk.frontHandJ.y, spec.armR[1] * s, spec.armR[2] * s, frontArmColors, 2.3);

    if (dressed || boss || id === 'mirror_knight' || id === 'shadow_thief' || id === 'wraith' || id === 'cultist') {
      if (boss) drawBossPauldron(ctx, id, spec, sk);
      else if (spec.hero) drawHeroShoulder(ctx, spec, sk);
      else drawPauldron(ctx, sk, spec);
      drawBracer(ctx, spec, sk.frontElJ, sk.frontHandJ, spec.armR[1]);
    }
    // Primary weapon in front hand
    if (spec.weapon === 'ghoul_claws') {
      drawGhoulClawHand(ctx, sk.frontHandJ, pose.frontElbow, s);
    } else if (spec.weapon) {
      drawWeapon(ctx, spec.weapon, sk.frontHandJ.x, sk.frontHandJ.y, pose.weaponAngle ?? 0, s);
    }

    // 12. Guarding Offhand Shield / Barrier raised squarely IN FRONT!
    if (pose.isGuard) {
      if (spec.offhand && spec.offhand.endsWith('_shield')) {
        drawShield(ctx, spec.offhand, sk.torsoEnd.x + 17 * s, sk.torsoEnd.y + 10 * s, 4, s * 1.12);
      } else {
        // Subtle weapon brace glint for shieldless classes
        drawGlow(ctx, sk.frontHandJ.x + 6 * s, sk.frontHandJ.y - 4 * s, 14 * s, spec.magicColor, 0.5);
      }
    }

    // 13. Bright Dynamic Weapon Slash Arc on Peak Attack Frames! (centered cleanly within frame)
    if (pose.slash) {
      const slashR = Math.min(pose.slash.r * s, frameW * 0.42);
      const sx = Math.min(sk.torsoEnd.x + 12 * s, frameW - slashR - 4);
      const sy = Math.max(slashR + 4, Math.min(sk.torsoEnd.y + 12 * s, frameH - slashR - 4));
      drawSlashArc(
        ctx,
        sx,
        sy,
        slashR,
        pose.slash.start,
        pose.slash.end,
        spec.slashOuter,
        spec.slashInner,
        pose.slash.alpha ?? 0.86
      );
    }
  }

  // ==================== BEAST 1: HELLHOUND (QUADRUPED GALLOP + LEAPING BITE) ====================

  function renderHellhoundFrame(ctx, frameIdx, frameW, frameH) {
    const cx = frameW * 0.5;
    const groundY = frameH - 2;

    if (frameIdx === 11) {
      // DOWN: Collapsed flat on ground
      drawEllipseShaded(ctx, cx, groundY - 12, 42, 12, 0.05, ['#484a54', '#262830', '#101016'], 2.6);
      drawEllipseShaded(ctx, cx + 32, groundY - 10, 14, 10, 0.2, ['#3a3c44', '#1d1e26', '#0c0c10'], 2.4);
      drawTaperedLimb(ctx, cx - 22, groundY - 8, cx - 44, groundY - 4, 5, 3.5, ['#383a44', '#1e2028', '#0d0e12'], 2.0);
      drawTaperedLimb(ctx, cx + 16, groundY - 7, cx + 44, groundY - 4, 5, 3.5, ['#383a44', '#1e2028', '#0d0e12'], 2.0);
      return;
    }

    // Define quadruped rig state per frame
    const states = [
      // 0..1: idle (breathing, panting, flame mane flicker)
      { bx: cx, by: groundY - 40, pitch: 2, jaw: 10, fL1: 86, fK1: 96, fL2: 76, fK2: 88, bL1: 106, bK1: 92, bL2: 96, bK2: 84, tail: -142, fire: 0 },
      { bx: cx, by: groundY - 38, pitch: 4, jaw: 18, fL1: 84, fK1: 98, fL2: 74, fK2: 90, bL1: 108, bK1: 94, bL2: 98, bK2: 86, tail: -132, fire: 1 },
      // 2..5: walk/gallop (4f true 4-leg bounding gallop!)
      { bx: cx, by: groundY - 46, pitch: -10, jaw: 16, fL1: 36, fK1: 54, fL2: 56, fK2: 74, bL1: 146, bK1: 132, bL2: 128, bK2: 112, tail: -168, fire: 0.4 },
      { bx: cx, by: groundY - 36, pitch: 8, jaw: 12, fL1: 72, fK1: 112, fL2: 94, fK2: 130, bL1: 108, bK1: 78, bL2: 86, bK2: 64, tail: -156, fire: 1.2 },
      { bx: cx, by: groundY - 42, pitch: 12, jaw: 20, fL1: 124, fK1: 152, fL2: 106, fK2: 136, bL1: 58, bK1: 76, bL2: 76, bK2: 94, tail: -176, fire: 2.0 },
      { bx: cx, by: groundY - 48, pitch: -4, jaw: 14, fL1: 58, fK1: 86, fL2: 40, fK2: 64, bL1: 128, bK1: 146, bL2: 148, bK2: 162, tail: -162, fire: 2.8 },
      // 6..8: attack (3f coiled crouch -> leaping jaw-wide pounce bite -> landing snap)
      { bx: cx - 6, by: groundY - 30, pitch: 16, jaw: 22, fL1: 60, fK1: 118, fL2: 70, fK2: 124, bL1: 118, bK1: 72, bL2: 126, bK2: 78, tail: -120, fire: 1.5 },
      { bx: cx + 6, by: groundY - 56, pitch: -16, jaw: 46, fL1: 24, fK1: 42, fL2: 42, fK2: 64, bL1: 154, bK1: 148, bL2: 140, bK2: 134, tail: -172, fire: 2.6, biteSlash: true },
      { bx: cx + 4, by: groundY - 36, pitch: 10, jaw: 8, fL1: 64, fK1: 86, fL2: 80, fK2: 100, bL1: 124, bK1: 108, bL2: 112, bK2: 96, tail: -145, fire: 3.2 },
      // 9: guard / crouch windup
      { bx: cx - 4, by: groundY - 31, pitch: 14, jaw: 26, fL1: 62, fK1: 114, fL2: 74, fK2: 120, bL1: 118, bK1: 76, bL2: 126, bK2: 84, tail: -125, fire: 1.0 },
      // 10: hurt
      { bx: cx - 4, by: groundY - 44, pitch: -24, jaw: 34, fL1: 44, fK1: 92, fL2: 62, fK2: 108, bL1: 116, bK1: 126, bL2: 104, bK2: 114, tail: -102, fire: 2.0 },
    ];
    const st = states[frameIdx] || states[0];

    // Compute exact joints & ground alignment for grounded frames
    const rad = st.pitch * DEG;
    const chest = { x: st.bx + Math.cos(rad) * 18, y: st.by + Math.sin(rad) * 18 };
    const rump = { x: st.bx - Math.cos(rad) * 20, y: st.by - Math.sin(rad) * 20 };

    const legSolve = (hip, a1, a2) => {
      const k = polar(hip.x, hip.y, a1, 18);
      const p = polar(k.x, k.y, a2, 18);
      return { hip, k, p };
    };
    let fLeg1 = legSolve(chest, st.fL1, st.fK1);
    let fLeg2 = legSolve({ x: chest.x - 4, y: chest.y + 2 }, st.fL2, st.fK2);
    let bLeg1 = legSolve(rump, st.bL1, st.bK1);
    let bLeg2 = legSolve({ x: rump.x + 4, y: rump.y + 2 }, st.bL2, st.bK2);

    const lowestPaw = Math.max(fLeg1.p.y, fLeg2.p.y, bLeg1.p.y, bLeg2.p.y) + 4;
    const shiftY = frameIdx === 7 ? 0 : groundY - lowestPaw;
    ctx.save();
    ctx.translate(0, shiftY);

    // Blazing organic flame tail!
    const tailMid = polar(rump.x - 4, rump.y - 4, st.tail + 12, 13);
    const tailTip = polar(rump.x - 4, rump.y - 4, st.tail, 24);
    drawGlow(ctx, tailTip.x, tailTip.y, 18, 'rgba(255,96,24,0.75)', 0.72);
    drawTaperedLimb(ctx, rump.x - 4, rump.y - 3, tailMid.x, tailMid.y, 4.6, 3.0, ['#484a54', '#262830', '#121218'], 2.0);
    drawTaperedLimb(ctx, tailMid.x, tailMid.y, tailTip.x, tailTip.y, 3.0, 1.8, ['#6a3020', '#3a1a16', '#160a0c'], 1.8);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tailTip.x + 3, tailTip.y + 3);
    ctx.quadraticCurveTo(tailTip.x - 10, tailTip.y - 2, tailTip.x - 14, tailTip.y - 14 - Math.sin(st.fire * 2) * 3);
    ctx.quadraticCurveTo(tailTip.x - 2, tailTip.y - 12, tailTip.x + 2, tailTip.y - 18);
    ctx.quadraticCurveTo(tailTip.x + 9, tailTip.y - 6, tailTip.x + 3, tailTip.y + 3);
    ctx.closePath();
    const tfg = ctx.createLinearGradient(tailTip.x, tailTip.y - 18, tailTip.x, tailTip.y + 4);
    tfg.addColorStop(0, '#ff3410');
    tfg.addColorStop(0.55, '#ff9824');
    tfg.addColorStop(1, '#fff29c');
    ctx.fillStyle = tfg;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Far legs (back-side depth)
    const darkFur = ['#383a44', '#1d1f26', '#0c0d12'];
    const litFur = ['#585c68', '#2d2f3a', '#14151c'];
    [fLeg2, bLeg2].forEach((lg) => {
      drawTaperedLimb(ctx, lg.hip.x, lg.hip.y, lg.k.x, lg.k.y, 6.2, 4.4, darkFur, 2.2);
      drawTaperedLimb(ctx, lg.k.x, lg.k.y, lg.p.x, lg.p.y, 4.4, 3.4, darkFur, 2.2);
      drawEllipseShaded(ctx, lg.p.x + 3, lg.p.y + 1, 5.5, 3.2, 0, darkFur, 1.8);
    });

    // Blazing Organic Hellfire Mane along neck & spine!
    drawGlow(ctx, st.bx + 4, st.by - 18, 32, 'rgba(255,92,20,0.72)', 0.68);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(rump.x - 2, rump.y - 7);
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const fx = rump.x + (chest.x + 8 - rump.x) * t;
      const fy = rump.y + (chest.y - 8 - rump.y) * t - 8;
      const tongueH = 12 + Math.sin(t * Math.PI) * 10 + Math.sin(st.fire * 2.5 + i * 1.6) * 4;
      ctx.quadraticCurveTo(fx - 7, fy - tongueH * 0.7, fx - 5, fy - tongueH);
      ctx.quadraticCurveTo(fx + 2, fy - tongueH * 0.45, fx + 4, fy - 4);
    }
    ctx.lineTo(chest.x + 12, chest.y - 4);
    ctx.closePath();
    const fg = ctx.createLinearGradient(st.bx, st.by - 34, st.bx, st.by);
    fg.addColorStop(0, '#ff3a14');
    fg.addColorStop(0.55, '#ff9824');
    fg.addColorStop(1, '#fff29c');
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // Muscular obsidian wolf torso
    drawTaperedLimb(ctx, chest.x, chest.y, rump.x, rump.y, 13.5, 10.5, litFur, 2.6);

    // Black scales turn with the galloping spine.
    ctx.save();
    ctx.translate(st.bx,st.by);
    ctx.rotate(rad);
    for(let i=-2;i<=1;i++){
      const x=i*9;
      drawPoly(ctx,[[x+4,-10],[x-8,-17],[x-5,-4],[x+6,9],[x+8,-2]],
        bossEnamel(ctx,['#ffc870','#9e4044','#432039','#171421'],-14,22),INK,1.6);
      drawPoly(ctx,[[x-4,-10],[x+5,-6],[x+6,3]],'#ff5919',null);
    }
    ctx.restore();
    // Near legs (front-side brighter)
    [fLeg1, bLeg1].forEach((lg) => {
      drawTaperedLimb(ctx, lg.hip.x, lg.hip.y, lg.k.x, lg.k.y, 6.8, 4.8, litFur, 2.3);
      drawTaperedLimb(ctx, lg.k.x, lg.k.y, lg.p.x, lg.p.y, 4.8, 3.6, litFur, 2.3);
      drawEllipseShaded(ctx,lg.hip.x,lg.hip.y,9,11,-0.2,['#ab7771','#493049','#251830'],1.8);
      drawPoly(ctx,[[lg.hip.x-9,lg.hip.y-6],[lg.hip.x+3,lg.hip.y-10],[lg.hip.x+1,lg.hip.y-2],[lg.hip.x+5,lg.hip.y+2]],'#ed5422',INK,1.3);
      drawEllipseShaded(ctx, lg.p.x + 3.5, lg.p.y + 1, 6, 3.4, 0, litFur, 2.0);
      for (let i=0;i<2;i++){
        const x=lg.p.x+i*4, y=lg.p.y;
        drawPoly(ctx,[[x,y],[x+5,y-1],[x+8,y+5],[x+2,y+3]],'#ffdc96',INK,1);
      }
    });

    // Snarling Wolf Head + Articulated Fanged Jaw
    const headX = chest.x + 14;
    const headY = chest.y - 10;
    // Ears
    drawPoly(ctx, [[headX - 6, headY - 8], [headX - 11, headY - 21], [headX - 1, headY - 11]], '#2b2c36', INK, 2.0);
    drawPoly(ctx, [[headX + 1, headY - 8], [headX - 1, headY - 20], [headX + 7, headY - 10]], '#3c3e4a', INK, 2.0);
    // Cranium & upper snout
    drawEllipseShaded(ctx, headX, headY, 12, 10, 0, litFur, 2.4);
    drawPoly(ctx, [[headX + 6, headY - 5], [headX + 23, headY - 2], [headX + 21, headY + 4], [headX + 5, headY + 4]], '#3e404c', INK, 2.2);
    // Lower hinged jaw
    const jawTip = polar(headX + 6, headY + 4, st.jaw, 16);
    drawPoly(ctx, [[headX + 4, headY + 3], [jawTip.x, jawTip.y], [jawTip.x - 4, jawTip.y + 5], [headX + 2, headY + 8]], '#282a34', INK, 2.0);
    // Glowing fangs & red mouth interior
    ctx.fillStyle = '#a81828';
    ctx.beginPath();
    ctx.moveTo(headX + 7, headY + 2);
    ctx.lineTo(headX + 19, headY + 2);
    ctx.lineTo(jawTip.x - 2, jawTip.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff4dc';
    drawPoly(ctx, [[headX + 16, headY + 3], [headX + 18, headY + 8], [headX + 20, headY + 3]], '#fff4dc', INK, 1.0);
    drawPoly(ctx, [[jawTip.x - 4, jawTip.y], [jawTip.x - 2, jawTip.y - 5], [jawTip.x, jawTip.y]], '#fff4dc', INK, 1.0);

    ctx.save();
    ctx.translate(headX,headY);
    drawPoly(ctx,[[-13,9],[-22,1],[-13,-1],[-25,-16],[-13,-11],[-14,-24],[-5,-13],[5,-12],[13,-4],[5,2],[-4,0],[-3,10]],
      bossEnamel(ctx,['#faaa50','#9d3b41','#39213e','#17101f'],-19,30),INK,2);
    drawPoly(ctx,[[-15,-10],[-3,-7],[-7,-15],[11,-4],[-1,-5],[-8,-1]],'#ffb041',null);
    drawPoly(ctx,[[0,-8],[12,-5],[6,-1]],INK);
    ctx.restore();
    // Blazing crimson demonic eye
    drawGlow(ctx, headX + 6, headY - 3, 7, '#ff2626', 0.95);
    ctx.fillStyle = '#ffd69c';
    ctx.fillRect(headX + 4, headY - 4.5, 4.5, 2.4);

    // Fiery bite slash arc on leaping pounce frame!
    if (st.biteSlash) {
      drawSlashArc(ctx, headX + 12, headY + 2, 34, -70, 72, 'rgba(255,90,26,0.86)', '#fff2b0', 0.9);
    }

    ctx.restore();
  }

  // ==================== BEAST 2: GIANT BLOOD BAT (FULL WING FLAP + DIVE SWOOP) ====================

  function renderBloodBatFrame(ctx, frameIdx, frameW, frameH) {
    const cx = frameW * 0.5;
    const cy = frameH * 0.54;

    if (frameIdx === 11) {
      // DOWN: Crashed bat on ground with crumpled wings
      const gy = frameH - 2;
      drawEllipseShaded(ctx, cx, gy - 10, 38, 9, 0, ['#5a2834', '#341620', '#16080e'], 2.4);
      drawEllipseShaded(ctx, cx + 6, gy - 12, 13, 10, 0.2, ['#483e46', '#28222a', '#120e14'], 2.2);
      return;
    }

    // Full wing stroke angles! (backWing, frontWing, bodyYOff, pitchDeg, mouthOpen, foldedDive)
    const states = [
      // 0..1: idle hover
      { bw: -34, fw: -26, by: -4, pitch: 4, mouth: 10 },
      { bw: 18, fw: 24, by: 4, pitch: 6, mouth: 14 },
      // 2..5: walk/fly (4f dramatic full wing beat!)
      { bw: -56, fw: -48, by: -10, pitch: 8, mouth: 14 }, // high upstroke!
      { bw: -8, fw: -2, by: -2, pitch: 12, mouth: 12 },   // mid downstroke
      { bw: 48, fw: 54, by: 10, pitch: 4, mouth: 16 },    // deep downstroke below body!
      { bw: -16, fw: -10, by: 2, pitch: 6, mouth: 12 },   // mid recovery upstroke
      // 6..8: attack (3f wing-fold windup -> steep dive fangs-first swoop -> pull-up spread)
      { bw: -68, fw: -62, by: -14, pitch: -14, mouth: 24, fold: 0.65 },
      { bw: -52, fw: -42, by: 8, pitch: 32, mouth: 38, swoopSlash: true },
      { bw: 32, fw: 38, by: 2, pitch: -4, mouth: 18 },
      // 9: guard / telegraph wing fold
      { bw: -66, fw: -58, by: -12, pitch: -10, mouth: 22, fold: 0.62 },
      // 10: hurt
      { bw: 24, fw: -32, by: 0, pitch: -24, mouth: 32 },
    ];
    const st = states[frameIdx] || states[0];
    const bx = cx;
    const by = cy + st.by;

    function drawBatWing(ax, ay, dir, flapDeg, foldScale = 1, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ax, ay);
      ctx.scale(dir * foldScale, flapDeg <= -45 ? 0.72 : 1);
      ctx.rotate(flapDeg * DEG);

      // Articulated upper arm -> wing wrist claw -> 3 finger ribs
      const elbow = { x: 18, y: -12 };
      const wrist = { x: 40, y: -22 };
      const tip1 = { x: 64, y: -10 };
      const tip2 = { x: 54, y: 14 };
      const tip3 = { x: 32, y: 24 };

      // Leathery dark crimson-veined membrane
      const wg = ctx.createLinearGradient(0, -24, 58, 22);
      wg.addColorStop(0, '#723a44');
      wg.addColorStop(0.5, '#48222c');
      wg.addColorStop(1, '#220e16');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(elbow.x, elbow.y);
      ctx.lineTo(wrist.x, wrist.y);
      ctx.lineTo(tip1.x, tip1.y);
      ctx.quadraticCurveTo(50, 2, tip2.x, tip2.y);
      ctx.quadraticCurveTo(38, 12, tip3.x, tip3.y);
      ctx.quadraticCurveTo(14, 14, 0, 14);
      ctx.closePath();
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // The three bright chambers change shape along with the wing bones.
      drawPoly(ctx,[[39,-17],[61,-10],[52,-8],[51,6]],'#b31f46',null);
      drawPoly(ctx,[[37,-16],[48,8],[40,4],[34,16]],'#9c1843',null);
      drawPoly(ctx,[[34,-13],[28,11],[17,1]],'#631e45',null);
      // Crimson veins & wing finger bones
      ctx.strokeStyle = '#c82848';
      ctx.lineWidth = 1.8;
      [tip1, tip2, tip3].forEach((t) => {
        ctx.beginPath();
        ctx.moveTo(wrist.x, wrist.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
      });
      drawTaperedLimb(ctx, 0, 0, elbow.x, elbow.y, 4.2, 3.4, ['#584c56', '#322a34', '#161218'], 2.0);
      drawTaperedLimb(ctx, elbow.x, elbow.y, wrist.x, wrist.y, 3.4, 2.8, ['#584c56', '#322a34', '#161218'], 2.0);
      drawEllipseShaded(ctx,wrist.x,wrist.y,5,5,0,gilt,1.6);
      // Thumb claw at wrist
      drawPoly(ctx, [[wrist.x - 2, wrist.y], [wrist.x + 2, wrist.y - 10], [wrist.x + 6, wrist.y - 2]], '#dfd2bc', INK, 1.5);
      ctx.restore();
    }

    // Back wing
    drawBatWing(bx + 4, by - 6, 1, st.bw, st.fold || 1, 0.92);

    // Furry bat torso & clawed legs
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(st.pitch * DEG);
    drawEllipseShaded(ctx, 0, 4, 13, 18, 0.15, ['#5c505a', '#322a34', '#161218'], 2.4);
    // Clawed hind feet
    drawTaperedLimb(ctx, -6, 16, -12, 30, 3.8, 2.8, ['#463c46', '#262028', '#120e14'], 1.9);
    drawTaperedLimb(ctx, 6, 16, 12, 30, 3.8, 2.8, ['#463c46', '#262028', '#120e14'], 1.9);
    [-12, 12].forEach((fx) => {
      for (let c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.moveTo(fx, 30);
        ctx.lineTo(fx + c * 4 + 2, 37);
        ctx.strokeStyle = '#dfd2bc';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    });

    // Snarling fanged bat head & giant pointed ears
    drawPoly(ctx, [[-4, -14], [-13, -32], [2, -19]], '#483a44', INK, 2.0);
    drawPoly(ctx, [[5, -14], [14, -32], [11, -15]], '#5e4a56', INK, 2.0);
    drawEllipseShaded(ctx, 6, -11, 11, 10, 0, ['#645662', '#362c36', '#18121a'], 2.3);
    drawPoly(ctx,[[-7,-5],[-23,-24],[-8,-19],[-16,-34],[5,-22],[13,-32],[18,-21],[18,-14],[7,-8]],
      bossEnamel(ctx,['#e87579','#883257','#311633'],-29,23),INK,1.8);
    drawPoly(ctx,[[-10,-23],[0,-17],[1,-12]],'#ff5364',null);
    drawPoly(ctx,[[-4,3],[7,5],[15,0],[9,14],[2,18]],bossEnamel(ctx,gilt,1,15),INK,1.4);
    drawPoly(ctx,[[0,6],[7,8],[12,5],[5,15]],'#eb194a',null);
    // Glowing red vampire eyes
    drawGlow(ctx, 7, -14, 6, '#ff2644', 0.95);
    drawGlow(ctx, 13, -14, 6, '#ff2644', 0.95);
    ctx.fillStyle = '#ffe0d4';
    ctx.fillRect(6, -15, 2.4, 2);
    ctx.fillRect(12, -15, 2.4, 2);
    // Open fanged mouth
    const mH = 4 + st.mouth * 0.2;
    drawPoly(ctx, [[5, -8], [17, -8], [15, -8 + mH], [6, -8 + mH]], '#6c1020', INK, 1.6);
    ctx.fillStyle = '#fff4e0';
    drawPoly(ctx, [[8, -8], [9.5, -3], [11, -8]], '#fff4e0', INK, 0.8);
    drawPoly(ctx, [[13, -8], [14.5, -3], [16, -8]], '#fff4e0', INK, 0.8);
    ctx.restore();

    // Front wing
    drawBatWing(bx - 6, by - 4, -1, st.fw, st.fold || 1, 1);

    if (st.swoopSlash) {
      drawSlashArc(ctx, bx + 16, by + 4, 38, -60, 82, 'rgba(232,36,104,0.86)', '#ffd8ec', 0.9);
    }
  }

  // ==================== BEAST 3: MAGMA SPIDER (8 ARTICULATED LEGS + FANG REAR STRIKE) ====================

  function renderMagmaSpiderFrame(ctx, frameIdx, frameW, frameH) {
    const cx = frameW * 0.5;
    const groundY = frameH - 2;

    if (frameIdx === 11) {
      // DOWN: Flipped/crushed magma spider on ground
      drawEllipseShaded(ctx, cx - 8, groundY - 12, 28, 12, 0, ['#483630', '#261a18', '#100a0c'], 2.6);
      drawEllipseShaded(ctx, cx + 22, groundY - 8, 13, 8, 0, ['#3c2e2c', '#201818', '#0e0a0c'], 2.2);
      for (let i = 0; i < 4; i++) {
        drawTaperedLimb(ctx, cx - 18 + i * 14, groundY - 14, cx - 22 + i * 16, groundY - 30, 3.2, 2.0, ['#3e2e2a', '#201616', '#0e0a0c'], 1.8);
      }
      return;
    }

    // 8 articulated arachnid legs: 4 on far side, 4 on near side!
    const isWalk = frameIdx >= 2 && frameIdx <= 5;
    const walkPhase = isWalk ? (frameIdx - 2) * (Math.PI / 2) : frameIdx * 0.8;
    const isRear = frameIdx === 6 || frameIdx === 9;
    const isBite = frameIdx === 7;
    const isHurt = frameIdx === 10;

    const bodyBob = isWalk ? Math.sin(walkPhase * 2) * 3 : isRear ? -6 : isBite ? 4 : isHurt ? -5 : frameIdx * 1.5;
    const bodyPitch = isRear ? -18 : isBite ? 12 : isHurt ? -14 : 0;
    const bodyY = groundY - 34 + bodyBob;
    const cephaX = cx + 14;
    const abdoX = cx - 16;

    function drawSpiderLeg(ax, ay, kneeX, kneeY, footX, footY, darkSide) {
      const cols = darkSide ? ['#362826', '#1e1414', '#0c080a'] : ['#56423e', '#2c2020', '#120c0e'];
      drawTaperedLimb(ctx, ax, ay, kneeX, kneeY, 4.4, 3.4, cols, 2.0);
      drawTaperedLimb(ctx, kneeX, kneeY, footX, footY, 3.4, 1.8, cols, 2.0);
      if (!darkSide) {
        const side = footX > ax ? 1 : -1;
        drawPoly(ctx,[[kneeX-side*4,kneeY+5],[kneeX+side*3,kneeY-12],[kneeX+side*6,kneeY+2],[footX,footY]],
          bossEnamel(ctx,['#ffe4c1','#ba6751','#5e3044','#29213b'],kneeY-8,40),INK,1.5);
      }
      // Glowing molten joint ring at knee!
      drawEllipseShaded(ctx, kneeX, kneeY, 3.4, 3.4, 0, ['#fff096', '#ff8c20', '#a62608'], 1.2);
    }

    // Compute 4 far legs and 4 near legs with alternating arachnid gait!
    const legConfigs = [
      { idx: 0, offX: -12, spanX: -34, kneeRise: 26, front: false },
      { idx: 1, offX: -2, spanX: -16, kneeRise: 30, front: false },
      { idx: 2, offX: 8, spanX: 12, kneeRise: 28, front: true },
      { idx: 3, offX: 16, spanX: 34, kneeRise: 24, front: true },
    ];

    // 1. Far 4 legs
    legConfigs.forEach((lc) => {
      const phase = walkPhase + lc.idx * Math.PI * 0.5 + Math.PI;
      const lift = isWalk ? Math.max(0, Math.sin(phase)) * 12 : 0;
      const stepX = isWalk ? Math.cos(phase) * 9 : 0;
      const ax = cephaX - 10 + lc.offX;
      const ay = bodyY - 2;
      let fx = ax + lc.spanX + stepX;
      let fy = groundY - lift - 2;
      let kx = (ax + fx) * 0.5 + (lc.spanX > 0 ? 4 : -4);
      let ky = ay - lc.kneeRise - lift * 0.6;
      if (isRear && lc.front) {
        fy = bodyY - 18 - lc.idx * 4;
        fx = ax + lc.spanX + 8;
        ky = fy - 12;
      } else if (isBite && lc.front) {
        fx = ax + lc.spanX + 14;
        fy = groundY - 4;
      }
      drawSpiderLeg(ax, ay, kx, ky, fx, fy, true);
    });

    // 2. Volcanic Cracked Abdomen + Cephalothorax
    ctx.save();
    ctx.translate(cx, bodyY);
    ctx.rotate(bodyPitch * DEG);

    // Big rounded obsidian abdomen with blazing lava cracks!
    drawGlow(ctx, -18, -12, 36, 'rgba(255,112,24,0.72)', 0.74);
    drawEllipseShaded(ctx, -18, -12, 28, 24, -0.18, ['#6c5652', '#382628', '#160c10'], 2.8);
    for(let i=0;i<3;i++){
      const x=-38+i*13;
      drawPoly(ctx,[[x-6,-13],[x,-40+i*2],[x+13,-28],[x+10,-12],[x,-1]],
        bossEnamel(ctx,['#ffd684','#a5493b','#632434','#1a132e'],-40,40),INK,2);
      drawPoly(ctx,[[x,-33],[x+11,-24],[x+6,-22],[x+2,-17]],'#ff6c17',null);
    }
    // Glowing magma fissure veins on abdomen
    ctx.strokeStyle = '#ff9c28';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-38, -14);
    ctx.lineTo(-22, -18);
    ctx.lineTo(-8, -6);
    ctx.lineTo(4, -12);
    ctx.moveTo(-22, -18);
    ctx.lineTo(-16, -32);
    ctx.moveTo(-8, -6);
    ctx.lineTo(-24, 6);
    ctx.stroke();
    ctx.strokeStyle = '#fff4a8';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Cephalothorax (head-chest)
    drawEllipseShaded(ctx, 14, -2, 17, 13, 0.1, ['#705a56', '#3a2a2c', '#180f12'], 2.5);

    drawPoly(ctx,[[-1,0],[-8,-18],[6,-13],[6,-24],[15,-16],[29,-20],[31,-9],[26,-4],[11,-3],[4,8]],
      bossEnamel(ctx,['#ffdc80','#bf4b3b','#542336','#211326'],-25,27),INK,2);
    drawPoly(ctx,[[5,-11],[15,-8],[30,-17],[28,-7],[14,0]],INK,null);
    // 6 glowing orange arachnid eyes!
    const eyes = [
      [21, -7, 2.8],
      [26, -5, 2.4],
      [16, -8, 2.0],
      [24, -10, 1.8],
      [19, -3, 1.8],
      [28, -2, 1.6],
    ];
    eyes.forEach(([ex, ey, er]) => {
      drawGlow(ctx, ex, ey, er * 3.2, '#ff8a1a', 0.9);
      ctx.fillStyle = '#fff2a0';
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    });

    // Dripping fiery mandibles / fangs!
    const fangSpread = isBite ? 6 : isRear ? 4 : 0;
    drawPoly(ctx, [[24, 3], [36 + fangSpread, 8 - fangSpread], [30, 15], [22, 8]], '#ff7e22', INK, 2.0);
    drawPoly(ctx, [[22, 5], [32 + fangSpread, 14], [24, 17], [19, 9]], '#ff9e34', INK, 1.8);
    ctx.restore();

    // 3. Near 4 legs (brighter foreground)
    legConfigs.forEach((lc) => {
      const phase = walkPhase + lc.idx * Math.PI * 0.5;
      const lift = isWalk ? Math.max(0, Math.sin(phase)) * 14 : 0;
      const stepX = isWalk ? Math.cos(phase) * 10 : 0;
      const ax = cephaX - 8 + lc.offX;
      const ay = bodyY + 2;
      let fx = ax + lc.spanX + stepX;
      let fy = groundY - lift;
      let kx = (ax + fx) * 0.5 + (lc.spanX > 0 ? 6 : -6);
      let ky = ay - lc.kneeRise - lift * 0.7;
      if (isRear && lc.front) {
        fy = bodyY - 22 - lc.idx * 5;
        fx = ax + lc.spanX + 12;
        ky = fy - 14;
      } else if (isBite && lc.front) {
        fx = ax + lc.spanX + 16;
        fy = groundY - 2;
      }
      drawSpiderLeg(ax, ay, kx, ky, fx, fy, false);
    });

    if (isBite) {
      drawSlashArc(ctx, cephaX + 26, bodyY + 4, 30, -58, 62, 'rgba(255,148,36,0.88)', '#fff2b0', 0.92);
    }
  }

  // ==================== MASTER SHEET GENERATOR API ====================

  const SHEET_DEFINITIONS = [
    // Players (4) — 31 frames @ 128x128
    { id: 'paladin', kind: 'hero', frameW: 128, frameH: 128 },
    { id: 'mercenary', kind: 'hero', frameW: 128, frameH: 128 },
    { id: 'witchhunter', kind: 'hero', frameW: 128, frameH: 128 },
    { id: 'cleric', kind: 'hero', frameW: 128, frameH: 128 },
    // Regular Humanoid Enemies (4) — 12 frames @ 128x128
    // Leave transparent room on both sides for the full attack arc and a
    // small strip beneath the soles for the dropped gear on the down frame.
    { id: 'mirror_knight', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    { id: 'shadow_thief', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    { id: 'skeleton', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    { id: 'cultist', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    { id: 'wraith', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    { id: 'crimson_knight', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    // Beasts + Ghoul (4) — 12 frames @ 128x128
    { id: 'ghoul', kind: 'enemy', frameW: 240, frameH: 148, floorY: 128 },
    { id: 'hellhound', kind: 'hellhound', frameW: 176, frameH: 144, floorY: 128 },
    { id: 'blood_bat', kind: 'blood_bat', frameW: 176, frameH: 144, floorY: 128 },
    { id: 'magma_spider', kind: 'magma_spider', frameW: 176, frameH: 144, floorY: 128 },
    // Bosses (5) — 15 frames @ 192x192
    { id: 'boss_malakor', kind: 'boss', frameW: 384, frameH: 320, columns: 5, floorY: 288 },
    { id: 'boss_ossian', kind: 'boss', frameW: 192, frameH: 192 },
    { id: 'boss_carmilla', kind: 'boss', frameW: 384, frameH: 320, columns: 5, floorY: 288 },
    { id: 'boss_ignis', kind: 'boss', frameW: 192, frameH: 192 },
    { id: 'boss_ashvael', kind: 'boss', frameW: 384, frameH: 320, columns: 5, floorY: 288 },
  ];

  const heroPoses = getHeroPoses();
  const enemyPoses = getEnemyHumanoidPoses();
  const bossPoses = getBossPoses();

  // A braced mirror sentinel leads with the shield even on its walking frames.
  // The thief leans into its sprint with elbows tucked behind its center.
  function enemyPose(id, frame) {
    const pose = enemyPoses[frame];
    if (pose.isDown) return pose;
    if (id === 'mirror_knight' && frame <= 5) {
      return { ...pose, backShoulder: 24, backElbow: -6, frontShoulder: 94, frontElbow: 48, weaponAngle: -57 };
    }
    if (id === 'shadow_thief' && frame <= 5) {
      return { ...pose, torsoLean: frame < 2 ? 7 : 22, weaponAngle: -18, capeWind: 165,
        frontShoulder: pose.frontShoulder + 25, backShoulder: pose.backShoulder + 24 };
    }
    if (frame === 6) return { ...pose, weaponAngle: -163 };
    if (frame === 8) return { ...pose, weaponAngle: 32 };
    if (id === 'crimson_knight' && frame === 9) return { ...pose, weaponAngle: -45 };
    return pose;
  }

  function renderSingleSheet(def) {
    const ss = 2; // 2x supersampling for crisp dark-fantasy illustration anti-aliasing
    const frameCount =
      def.kind === 'hero' ? heroPoses.length : def.kind === 'boss' ? bossPoses.length : 12;

    const hiCanvas = document.createElement('canvas');
    hiCanvas.width = def.frameW * ss;
    hiCanvas.height = def.frameH * ss;
    const hctx = hiCanvas.getContext('2d');

    const outCanvas = document.createElement('canvas');
    // Leave room for full overhead strikes and unfolded wings without
    // exceeding a 4096px texture limit. Phaser reads panels in row order.
    const columns = def.columns || frameCount;
    outCanvas.width = def.frameW * columns;
    outCanvas.height = def.frameH * Math.ceil(frameCount / columns);
    const octx = outCanvas.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';

    for (let f = 0; f < frameCount; f++) {
      hctx.clearRect(0, 0, hiCanvas.width, hiCanvas.height);
      hctx.save();
      hctx.scale(ss, ss);

      if (def.kind === 'hero') {
        renderHumanoidFrame(hctx, def.id, heroPoses[f], def.frameW, def.frameH);
      } else if (def.kind === 'enemy') {
        renderHumanoidFrame(hctx, def.id, enemyPose(def.id, f), def.frameW, def.floorY);
      } else if (def.kind === 'boss') {
        // The last row of pixels below the floor accommodates the follow-through.
        renderHumanoidFrame(hctx, def.id, bossPoses[f], def.frameW, def.floorY ?? def.frameH);
      } else if (def.kind === 'hellhound') {
        renderHellhoundFrame(hctx, f, def.frameW, def.floorY);
      } else if (def.kind === 'blood_bat') {
        renderBloodBatFrame(hctx, f, def.frameW, def.floorY);
      } else if (def.kind === 'magma_spider') {
        renderMagmaSpiderFrame(hctx, f, def.frameW, def.floorY);
      }

      hctx.restore();
      octx.drawImage(hiCanvas, 0, 0, hiCanvas.width, hiCanvas.height, (f % columns) * def.frameW, Math.floor(f / columns) * def.frameH, def.frameW, def.frameH);
    }

    return {
      id: def.id,
      kind: def.kind,
      floorY: def.floorY ?? def.frameH,
      columns,
      frameW: def.frameW,
      frameH: def.frameH,
      frameCount,
      dataUrl: outCanvas.toDataURL('image/png'),
      canvas: outCanvas,
    };
  }

  function checkEnemyFrames({ canvas, id, frameW, frameH, frameCount }) {
    // A clipped weapon or wing here also risks bleeding into its neighbour at runtime.
    const ctx = canvas.getContext('2d');
    for (let frame = 0; frame < frameCount; frame++) {
      const pixels = ctx.getImageData(frame * frameW, 0, frameW, frameH).data;
      let visible = false;
      for (let index = 3; index < pixels.length; index += 4) {
        if (pixels[index] < 30) continue; // Ignore faint glows and anti-aliasing.
        const x = (index >> 2) % frameW;
        const y = Math.floor(index / (4 * frameW));
        if (!x || !y || x === frameW - 1 || y === frameH - 1) {
          throw new Error(`${id} frame ${frame} touches the frame edge at ${x}, ${y}`);
        }
        visible = true;
      }
      if (!visible) throw new Error(`${id} frame ${frame} is blank`);
    }
  }

  function renderPreviewContactSheet(results, enemiesOnly) {
    // Keep enemy-only reviews at native resolution so thin outlines remain visible.
    const cols = 10;
    const cellW = enemiesOnly ? 244 : 136;
    const cellH = enemiesOnly ? 188 : 148;
    const pad = 12;
    const rows = results.length;
    const c = document.createElement('canvas');
    c.width = pad * 2 + cols * cellW;
    c.height = pad * 2 + rows * cellH;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#140c18';
    ctx.fillRect(0, 0, c.width, c.height);

    results.forEach((r, rowIdx) => {
      const y0 = pad + rowIdx * cellH;
      // Row header bar
      ctx.fillStyle = '#221328';
      ctx.fillRect(pad, y0, cols * cellW, 20);
      ctx.fillStyle = '#ffe4a8';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`${r.id} (${r.frameW}x${r.frameH} x ${r.frameCount}f)`, pad + 8, y0 + 14);

      // Select representative frames for visual audit (idle, walk1, walk3, run/walk4, atk0, atk1, atk2, guard, hurt, down)
      const picks =
        r.kind === 'hero'
          ? [0, 4, 7, 10, 14, 15, 18, 22, 23, 24]
          : r.kind === 'boss'
            ? [0, 3, 5, 7, 8, 9, 11, 12, 13, 14]
            : [0, 2, 3, 4, 5, 6, 7, 9, 10, 11];
      const labels =
        r.kind === 'hero'
          ? ['idle0', 'walk0', 'walk3', 'run0', 'atk1_0', 'atk1_1', 'atk2_1', 'guard', 'hurt', 'down']
          : r.kind === 'boss'
            ? ['idle0', 'walk0', 'walk2', 'atk0', 'atk1', 'atk2', 'magic', 'guard', 'hurt', 'down']
            : ['idle0', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'guard', 'hurt', 'down'];

      picks.forEach((fIdx, colIdx) => {
        const x0 = pad + colIdx * cellW;
        const fy = y0 + 22;
        ctx.fillStyle = colIdx % 2 === 0 ? '#1b1122' : '#1f1428';
        ctx.fillRect(x0 + 2, fy, cellW - 4, cellH - 24);
        const floor = fy + cellH - (enemiesOnly ? 48 : 30);
        ctx.strokeStyle = 'rgba(255,212,102,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0 + 6, floor);
        ctx.lineTo(x0 + cellW - 6, floor);
        ctx.stroke();

        const drawSize = enemiesOnly ? r.frameW : cellH - 30;
        ctx.drawImage(
          r.canvas,
          (fIdx % r.columns) * r.frameW,
          Math.floor(fIdx / r.columns) * r.frameH,
          r.frameW,
          r.frameH,
          x0 + (cellW - drawSize) * 0.5,
          floor + 2 - drawSize * r.floorY / r.frameW,
          drawSize,
          drawSize * r.frameH/r.frameW
        );
        ctx.fillStyle = '#bfb0c8';
        ctx.font = '10px monospace';
        ctx.fillText(labels[colIdx], x0 + 6, fy + 11);
      });
    });

    return c.toDataURL('image/png');
  }

  window.__generateAllSpriteSheets = function (includePreview, enemiesOnly = false) {
    const results = SHEET_DEFINITIONS
      .filter(def => !enemiesOnly || (def.kind !== 'hero' && def.kind !== 'boss'))
      .map((def) => renderSingleSheet(def));
    if (enemiesOnly) results.forEach(checkEnemyFrames);
    const previewDataUrl = includePreview ? renderPreviewContactSheet(results, enemiesOnly) : null;
    return {
      sheets: results.map(({ id, kind, frameW, frameH, frameCount, columns, dataUrl }) => ({
        id,
        kind,
        frameW,
        frameH,
        frameCount,
        columns,
        dataUrl,
      })),
      previewDataUrl,
    };
  };
})();
