"use strict";

// All scenery is local. Paint the static landscape only on layout or theme
// changes. The few moving elements are composited separately by CSS.
(() => {
  const canvas = document.getElementById("landscape");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dark = ["#081327", "#173454", "#466581", "#b48b92", "#273f5b", "#11223a"];
  const day = ["#80bade", "#bddfe9", "#fff2d6", "#ffb581", "#7dabb0", "#173e54"];

  let previous;
  function paint() {
    const night = document.body.classList.contains("dark");
    const mode = document.body.dataset.mode;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(2, devicePixelRatio || 1, Math.sqrt(12000000 / (w * h)));
    const scene = [w, h, scale, night, mode].join("/");
    if (previous === scene) return;
    previous = scene;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const lake = h * .705;
    const unit = Math.min(w / 1000, h / 750);
    let seed = 238;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    function gradient(y1, y2, stops) {
      const g = ctx.createLinearGradient(0, y1, 0, y2);
      for (const [t, color] of stops) g.addColorStop(t, color);
      return g;
    }
    function box(x, y, width, height, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    }
    function polygon(points, color) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    const colors = night ? dark : day;
    const top = !night && mode === "short" ? "#7ecbc6" : !night && mode === "long" ? "#a8addc" : colors[0];
    box(0, 0, w, h, gradient(0, lake, [[0, top], [.38, colors[1]], [.77, colors[2]], [1, colors[3]]]));
    if (night) {
      for (let i = 0; i < w * .22; i++) {
        const x = w * rand(), y = h * .5 * rand(), r = .5 + rand();
        ctx.globalAlpha = (.23 + rand() * .65) * (1 - y / h);
        box(x, y, r, r, "#fffde8");
        if (i % 9 === 0) {
          box(x - 2, y, r + 4, .7, "#fffde8");
          box(x, y - 2, .7, r + 4, "#fffde8");
        }
      }
      ctx.globalAlpha = 1;
      seed = 238; // Keep the same terrain when switching themes.
    }
    // Draw banks of high cirrus at the edges of the valley.
    for (let i = 0; i < 13; i++) {
      const x = (i % 2 ? .85 : .04) * w + (rand() - .5) * w * .37;
      const y = (.15 + rand() * .33) * h;
      ctx.fillStyle = night ? "#99bcde0c" : "#fff9ed38";
      ctx.beginPath();
      for (let j = 0; j < 10; j++) {
        const a = x + j * 18 * unit, b = y - rand() * 3 * unit;
        ctx.moveTo(a, b);
        ctx.ellipse(a, b, (24 + rand() * 60) * unit, (1 + rand() * 8) * unit, -.045, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    // Subdivide ridgelines without changing their silhouettes between paints.
    function rough(a, b, variance, output) {
      if (b[0] - a[0] < 3) { output.push(a); return; }
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (rand() - .5) * variance];
      rough(a, mid, variance * .59, output);
      rough(mid, b, variance * .59, output);
    }
    function ridge(profile, color, scatter = 0) {
      const points = [];
      for (let i = 1; i < profile.length; i++) rough(profile[i-1], profile[i], 12 * unit, points);
      points.push(profile.at(-1));
      polygon([[0, lake], ...points, [w, lake]], color);
      if (scatter) {
        for (const [x,y] of points) pine(x, y + 3, (3 + rand() * scatter) * unit, color);
      }
    }
    function pine(x, y, height, color) {
      const r = height * .17;
      const points = [[x, y - height]];
      for (const side of [1, -1]) {
        const half = [];
        for (let i = 1; i <= 8; i++) {
          const b = y - height + i * height * .112;
          const radius = side * (i / 8 + .15) * r * (.67 + rand() * .33);
          half.push([x + radius * .6, b - height * .044], [x + radius, b], [x + radius * .45, b - height * .014]);
        }
        half.push([x + side * r * .09, y - height * .13], [x + side * r * .09, y]);
        points.push(...(side > 0 ? half : half.reverse()));
      }
      polygon(points, color);
    }
    const profile = points => points.map(([x,y]) => [x*w, y*h]);
    ridge(profile([[0,.43],[.07,.46],[.17,.365],[.24,.46],[.32,.415],[.49,.59],[.64,.49],[.735,.405],[.78,.45],[.88,.323],[.92,.39],[1,.45]]),
      gradient(.34*h,lake,[[0,night?"#3a5478":"#a0a7bd"],[1,night?"#8b8398":"#ffcdad"]]));
    for (const [x,y,k] of [[.17,.365,1],[.88,.323,-1],[.735,.405,-1]]) {
      const face = coords => coords.map(([u,v])=>[x*w+u*k*w,y*h+v*h]);
      polygon(face([[0,0],[.014,.013],[.028,.041],[.05,.056],[.08,.122],[.04,.083],[.029,.081],[.017,.055],[.014,.064]]),
        night?"#7991ae":"#ffdfc8");
      polygon(face([[0,0],[-.035,.042],[-.067,.075],[-.022,.052],[-.019,.059],[-.01,.038],[.001,.053]]),
        night?"#647ea0":"#ddc2bb");
    }
    ridge(profile([[0,.395],[.06,.455],[.112,.438],[.19,.518],[.278,.486],[.45,.605],[.51,.613],[.665,.54],[.72,.56],[.794,.478],[.88,.535],[1,.398]]),
      gradient(.42*h,lake,[[0,night?"#243f61":"#708fa8"],[1,night?"#677594":"#e6b8a0"]]));
    ridge(profile([[0,.465],[.12,.569],[.185,.558],[.28,.626],[.36,.615],[.52,.67],[.65,.615],[.76,.578],[.805,.535],[.89,.575],[1,.5]]),
      gradient(h*.49,lake,[[0,night?"#132e50":"#436e87"],[1,night?"#4b5e7e":"#a4a8ad"]]), 7);
    const deep = night ? "#112641" : "#275068";
    ridge(profile([[0,.54],[.09,.609],[.153,.616],[.215,.666],[.33,.688],[.51,.701],[.65,.681],[.73,.684],[.87,.606],[.92,.603],[1,.508]]),
      gradient(h*.55,lake,[[0,deep],[1,night?"#243e5b":"#5d8290"]]), 16);

    box(0, lake, w, h-lake, gradient(lake,h,[[0,colors[3]],[.22,colors[4]],[1,colors[5]]]));
    const reflections = ctx.createLinearGradient(0,lake,w,lake);
    for (const [t,a] of [[0,.92],[.2,.43],[.47,0],[.53,0],[.8,.43],[1,.92]]) {
      reflections.addColorStop(t, night ? 'rgba(16,34,64,'+a+')' : 'rgba(44,93,115,'+a+')');
    }
    box(0,lake,w,h-lake,reflections);
    for (let i=0;i<w*1.45;i++) {
      const depth=rand()**2, x=rand()*w;
      const light=Math.abs(x/w-.5)<(.018+.14*depth)*rand();
      box(x,lake+depth*h*.26, (.003+rand()*.028)*w, .5+depth*1.2,
        light ? (night?"#bde4ff80":"#ffe5afbf") : (rand()>.5?"#fff6e333":"#173b551c"));
    }
    for (const side of [1,-1]) {
      ctx.save();
      if (side < 0) {ctx.translate(w,0);ctx.scale(-1,1);}
      const cape = [[0,.585],[.07,.65],[.142,.697],[.19,.702],[.235,.729],[.295,.743],[0,.743]];
      const island = night ? "#0c2038" : "#1b4154";
      polygon(profile(cape),island);
      for(let i=0;i<5;i++) {
        const [x,y]=cape[i], [nx,ny]=cape[i+1];
        for(let j=0;j<17;j++) {
          const t=rand();
          pine((x+(nx-x)*t)*w,(y+(ny-y)*t)*h+2,(1.8+rand()*38*(1-i/5))*unit,island);
        }
      }
      const bank = night ? "#081527" : "#102d40";
      polygon(profile([[0,.72],[.075,.79],[.10,.817],[.19,.846],[.25,.9],[.36,.92],[.4,.945],[1,.972],[1,1],[0,1]]),bank);
      for(let i=0;i<65;i++) {
        const x=rand()*.24;
        pine(x*w,(.775+x*.54)*h, unit*(14+rand()*112)*(1-x*3.4),bank);
      }
      for (const [x,y,size] of [[.018,.82,265],[.069,.816,182],[.121,.85,130],[.182,.88,86]]) {
        pine(x*w,y*h,size*unit*(side===1?1:.85),bank);
      }
      ctx.restore();
    }
    box(0,.83*h,w,.17*h,gradient(.83*h,h,[[0,"#07162500"],[1,night?"#071625":"#102d40"]]));
  }

  let scheduled;
  function redraw() {
    cancelAnimationFrame(scheduled);
    scheduled = requestAnimationFrame(paint);
  }
  new ResizeObserver(redraw).observe(canvas);
  new MutationObserver(redraw).observe(document.body, {attributes:true, attributeFilter:["class","data-mode"]});
  paint();
})();
