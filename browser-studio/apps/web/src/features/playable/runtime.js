/* Shared offline runtime for all previews and downloads. User text stays data. */
(() => {
  'use strict';
  const settings = JSON.parse(document.getElementById('design').textContent);
  const {title, line, template: kind, color, difficulty, seconds, style, players, mode} = settings;
  const canvas = document.querySelector('canvas');
  const {ctx, text, box, circle, clear, add, go, play} = createEngine(canvas);
  const hero = new Image(), art = new Image();
  if (settings.icon) hero.src = settings.icon;
  if (settings.backdrop) art.src = settings.backdrop;
  const ink = '#10141b', paper = '#fffaf1';
  const accent = (parseInt(color.slice(1,3),16)*299+parseInt(color.slice(3,5),16)*587+parseInt(color.slice(5),16)*114) > 142000 ? ink : paper;
  const fg = style === 'print' ? ink : paper;
  const radius = style === 'blocks' ? 3 : 22;
  const font = style === 'blocks' ? 'monospace' : 'system-ui, sans-serif';
  const label = (value,y,size = 28,tone = fg,x = 360,maxWidth = 610) =>
    text(value,x,y,{color:tone, font:'bold '+size+'px '+font,maxWidth});
  const rand = max => Math.floor(Math.random()*max);
  let t = 0, remaining, score, player = 1, first, finished, won;
  let played = false;
  function token(x,y,size,shape = '✦',icon = true) {
    if (style === 'glow') {
      ctx.shadowBlur = 40;
      ctx.shadowColor = color;
    }
    box(x-size/2,y-size/2,size,size,Math.min(radius,size/2),color);
    ctx.shadowBlur = 0;
    if (icon && hero.naturalWidth) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(hero,x-size/2,y-size/2,size,size);
      ctx.restore();
    } else label(shape,y,Math.floor(size*0.65),accent,x,size-10);
  }
  function button(title,y,primary = true) {
    box(105,y-50,510,100,radius,primary ? color : '#303445');
    label(title,y,34,primary ? accent : paper,360,470);
  }
  function background() {
    clear(style === 'print' ? paper : '#111321');
    if (art.naturalWidth) {
      ctx.globalAlpha = .4;
      ctx.drawImage(art,0,0,720,1280);
      ctx.globalAlpha = 1;
    }
    if (style !== 'print') {
      for (let i=0; i<64; i++) circle(10+(i*733)%710,(i*131+t*9)%1280,1+i%4,color+'33');
    }
    label(title,152,58);
    const midpoint = line.length > 43 ? Math.ceil(line.length/2) : 0;
    const split = midpoint && line.lastIndexOf(' ',midpoint+5);
    if (split > 0) {
      label(line.slice(0,split),222,26);
      label(line.slice(split+1),255,26);
    } else label(line,229,26);
  }

  // Apps share the drawing surface with games so recording and export match.
  const rows = settings.items.split('\n').map(s => s.trim()).filter(Boolean);
  const checked = new Set();
  let current = 0, flipped = false, chosen = -1;
  const itemHeight = Math.min(90,600 / Math.max(1,rows.length));
  add('app',{
    update(dt,p) {
      t += dt;
      if (!p) return;
      if (kind === 'list') {
        if (p.inside(60,410,600,rows.length*itemHeight)) {
          const i = Math.floor((p.y-410)/itemHeight);
          if (checked.has(i)) checked.delete(i);
          else checked.add(i);
        }
        if (p.inside(105,1040,510,100)) checked.clear();
      } else if (kind === 'draw') {
        if (p.inside(105,880,510,100)) chosen = rand(rows.length);
      } else if (p.inside(60,460,600,330)) flipped = !flipped;
      else if (p.inside(105,880,510,100)) {
        current = (current+1)%rows.length;
        flipped = false;
      }
    },
    draw() {
      background();
      token(360,337,102,kind === 'cards' ? '?' : kind === 'list' ? '✓' : '✦');
      if (kind === 'list') {
        rows.forEach((row,i) => {
          const y = 410+i*itemHeight, on = checked.has(i);
          box(60,y,600,itemHeight-6,14,on ? color : '#292f41');
          label((on?'✓  ':'○  ')+row,y+(itemHeight-6)/2,26,on ? accent : paper,360,548);
        });
        button('Reset   '+checked.size+' / '+rows.length,1090);
      } else {
        box(60,460,600,330,radius,'#292f41');
        const card = rows[current].split('|');
        label(kind === 'draw' ? (rows[chosen] ?? 'Ready?') : card[flipped?1:0].trim(),620,44,paper,360,535);
        if (kind === 'cards') label((current+1)+' / '+rows.length+'    ·    Tap to turn',725,25,paper);
        button(kind === 'draw' ? 'Pick one' : 'Next card',930);
      }
    },
  });

  const board = (i,n) => [60+i%n*(600/n),420+Math.floor(i/n)*(600/n)];
  const tileAt = (p,n) => p?.inside(60,420,600,600) ? Math.floor((p.x-60)/(600/n))+n*Math.floor((p.y-420)/(600/n)) : -1;
  const rounds = {
    // A fast moving target or a shooting gallery with decoys.
    orbit() {
      let x = 360, y = 720, wait = 0;
      const size = 150-difficulty*15;
      const move = () => { x = 120+rand(480); y = 480+rand(470); wait = 0; };
      const goal = difficulty*2+3;
      return {
        update(dt,p) {
          wait += dt;
          if (p?.inside(x-size/2,y-size/2,size,size)) { score++; move(); }
          else if (kind === 'chase' && p?.inside(720-x-size/2,1440-y-size/2,size,size)) { score = Math.max(0,score-1); move(); }
          if (wait > 2.5-difficulty*.41) move();
          if (score >= goal) finish(true);
        },
        draw() {
          label('Collect '+goal,1088);
          if (kind === 'chase') {
            box(720-x-size/2,1440-y-size/2,size,size,14,'#30283f');
            label('−1',1440-y,36,paper,720-x);
          }
          token(x,y,size);
        },
      };
    },
    // Catch falling pieces, or distribute limited shields across the board.
    lanes() {
      const n = 3, defending = kind === 'guard', shields = new Set();
      let lane = 1, falling = rand(n), y = 410, lives = 3;
      const goal = difficulty*2+2;
      return {
        update(dt,p) {
          if (p?.inside(60,390,600,660)) {
            lane = Math.floor((p.x-60)/200);
            if (defending) {
              if (shields.has(lane)) shields.delete(lane);
              else if (shields.size < 2) shields.add(lane);
            }
          }
          y += dt*(300+difficulty*100);
          if (y>=940) {
            if (defending ? shields.delete(falling) : lane === falling) score++;
            else lives--;
            falling = rand(n);
            y = 410;
            if (score >= goal || !lives) finish(lives > 0);
          }
        },
        draw() {
          for (let i=0;i<n;i++) {
            box(62+i*200,390,196,660,radius,'#222639bb');
            if (defending ? shields.has(i) : i === lane) token(160+200*i,978,110,defending?'▰':'▲');
          }
          token(160+200*falling,y,78,defending?'▼':'✦',false);
          label(lives+' lives   ·   Goal '+goal+(defending?'   ·   Two shields':''),1100);
        },
      };
    },
    pairs() {
      const count = [4,6,8,16][difficulty-1];
      const n = Math.ceil(Math.sqrt(count));
      const faces = Array.from({length:count},(_,i) => '◎✦△■♣✿✚◆'[i% (count/2)]);
      for (let i=count-1;i>0;i--) {
        const j = rand(i+1);
        [faces[i],faces[j]] = [faces[j],faces[i]];
      }
      let open = [], until = 0;
      const matched = new Set();
      return {
        update(dt,p) {
          if (until && t>=until) { open = []; until = 0; }
          const i = tileAt(p,n);
          if (until || i < 0 || i>=count || matched.has(i) || open.includes(i)) return;
          open.push(i);
          if (open.length === 2) {
            if (faces[open[0]] === faces[i]) {
              open.forEach(j => matched.add(j)); open = []; score++;
              if (matched.size === count) finish(true);
            } else until = t+.7;
          }
        },
        draw() {
          faces.forEach((face,i) => {
            const [x,y] = board(i,n), size = 600/n;
            const shown = open.includes(i)||matched.has(i);
            if (shown) {
              box(x+5,y+5,size-10,size-10,radius,matched.has(i)?'#3e6a73':'#343c67');
              label(face,y+size/2,58,paper,x+size/2);
            } else token(x+size/2,y+size/2,size-10,'?');
          });
        },
      };
    },
    maze() {
      const n = 3+difficulty;
      const exit = n*n-1;
      let position = 0;
      const wall = i => Math.floor(i/n)%2 === 1 && Math.floor(i/n)<n-1 && i%n !== (Math.floor(i/n)%4 === 1 ? n-1 : 0);
      const keys = new Set(kind === 'trail' ? [n-1,2*n] : []);
      return {
        update(dt,p) {
          const i = tileAt(p,n);
          if (i<0 || wall(i) || Math.abs(i%n-position%n)+Math.abs(Math.floor(i/n)-Math.floor(position/n))!==1) return;
          position = i;
          score++;
          keys.delete(i);
          if (i===exit && !keys.size) finish(true);
        },
        draw() {
          for(let i=0;i<n*n;i++) {
            const [x,y] = board(i,n), size = 600/n;
            if (i===position) token(x+size/2,y+size/2,size-10,'▴');
            else {
              box(x+5,y+5,size-10,size-10,12,wall(i)?'#151520':'#384055');
              if (keys.has(i)||i===exit) label(keys.has(i)?'⚿':'⚑',y+size/2,54,paper,x+size/2);
            }
          }
          if (keys.size) label(keys.size+' keys left',1090);
        },
      };
    },
    clean() {
      const n = 3+difficulty;
      const clean = new Set();
      return {
        update(dt,p) {
          const i = tileAt(p,n);
          if (i>=0) clean.add(i);
          score = clean.size;
          if (score === n*n) finish(true);
        },
        draw() {
          token(360,720,600,'☀');
          for (let i=0;i<n*n;i++) {
            const [x,y] = board(i,n), size = 600/n;
            if (!clean.has(i)) {
              box(x,y,size,size,6,'#424c64');
              label('☁',y+size/2,48,paper,x+size/2);
            }
          }
        },
      };
    },
  };
  let round;
  rounds.guard = rounds.lanes;
  rounds.chase = rounds.orbit;
  rounds.trail = rounds.maze;
  add('intro',{
    update(dt,p) {
      t += dt;
      if (p?.inside(105,860,510,100)) go('play');
    },
    draw() {
      background();
      for (let i=0;i<5;i++) {
        const angle = t*.5+i*Math.PI*2/5;
        circle(360+202*Math.cos(angle),570+202*Math.sin(angle),9+i*1.6,color);
      }
      token(360,570,235);
      button(players === 2 ? 'Start player '+player : 'Start',910);
      label(seconds+' seconds',1030,26);
    },
  });
  add('play',{
    enter() {
      remaining = seconds;
      score = 0;
      played = false;
      round = rounds[kind]();
    },
    update(dt,p) {
      t += dt;
      remaining = Math.max(0,remaining-dt);
      if (p) played = true;
      if (remaining <= 0) finish(false);
      else round.update(dt,p);
    },
    draw() {
      background();
      box(65,300,590,8,4,'#666677');
      box(65,300,Math.max(8,590*remaining/seconds),8,4,color);
      label((kind === 'maze'||kind === 'trail'?'Moves ':'Score ')+score+'     ·     '+Math.ceil(remaining)+'s',355,32);
      round.draw();
    },
  });
  function finish(win) {
    finished = t;
    won = win;
    if (typeof previewMessage === 'function') previewMessage('score',{score,won});
    go('end');
  }
  const points = () => (won?1000:0)+(kind === 'maze'||kind === 'trail' ? (won?100-score:0) : score)+Math.floor(remaining);
  add('end',{
    update(dt,p) {
      t += dt;
      if (!p || t-finished<.5) return;
      if (mode === 'ads' && played && p.inside(105,790,510,100)) triggerCta(settings);
      if (p.inside(105,945,510,100)) {
        if (players === 2 && player === 1) { first = points(); player = 2; }
        else player = 1;
        go('intro');
      }
    },
    draw() {
      background();
      if (kind === 'clean' && won) token(360,470,335,'☀');
      else token(360,475,187,won?'✓':'↻');
      label(won?'You did it!':'Round over',675,48);
      label(players === 2 && player===2 ? (first===points()?'Tie':('Player '+(first>points()?1:2)+' wins')) : 'Score '+score,738);
      if (mode === 'ads' && played) button(settings.action,840);
      button(players===2 && player===1?'Pass to player 2':'Play again',995,false);
    },
  });
  go(mode === 'apps' ? 'app' : 'intro');
  let viewable = true;
  const resume = () => play(!document.hidden && viewable);
  document.addEventListener('visibilitychange',resume);
  if (settings.network === 'mraid' && typeof mraid !== 'undefined') {
    viewable = false;
    const ready = () => {
      mraid.addEventListener('viewableChange',on => { viewable = on; resume(); });
      viewable = mraid.isViewable();
      resume();
    };
    if (mraid.getState() === 'loading') mraid.addEventListener('ready',ready);
    else ready();
  } else resume();
  if (typeof previewTools === 'function') previewTools(canvas);
})();
