/* Reimagination Studio, the page. No libraries. Without this script, the page tells the same, one thing after the other. */
;(() => {
  'use strict'

  const $ = (s, el = document) => el.querySelector(s)
  const $$ = (s, el = document) => [...el.querySelectorAll(s)]
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const tall = matchMedia('(max-width: 900px)')
  const TAU = Math.PI * 2

  /* ─── Tabs: arrow keys move, one panel shows ─── */
  function tabs(list, onChange) {
    const all = $$('[role=tab]', list)
    function select(tab, focus) {
      for (const t of all) {
        const on = t === tab
        t.setAttribute('aria-selected', on)
        t.tabIndex = on ? 0 : -1
        $('#' + t.getAttribute('aria-controls')).hidden = !on
      }
      if (focus) tab.focus()
      onChange?.(all.indexOf(tab))
    }
    all.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab))
      tab.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
        const to = step ? all[(i + step + all.length) % all.length] : e.key === 'Home' ? all[0] : e.key === 'End' ? all.at(-1) : null
        if (!to) return
        e.preventDefault()
        select(to, true)
      })
    })
    return (i) => select(all[i])
  }

  /* ─── The bar at the top takes the color of what is behind it ─── */
  const nav = $('.nav')
  const nights = $$('.night').filter((el) => el.closest('main') || el.tagName === 'FOOTER')
  function bar() {
    const dark = nights.some((el) => {
      const r = el.getBoundingClientRect()
      return r.top <= 40 && r.bottom > 40
    })
    nav.classList.toggle('stuck', scrollY > 24)
    nav.classList.toggle('day', !dark)
  }
  addEventListener('scroll', bar, { passive: true })
  addEventListener('resize', bar)
  bar()

  /* ─── The river: tangled on the way in, straight on the way out ─── */
  function river(canvas, anchors, glow) {
    const ctx = canvas.getContext('2d')
    let w = 0, h = 0, ways = [], sparks = [], seen = false, frame = 0, last = 0, next = 0
    const rand = ((s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646)(20261231)
    const ease = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    /** A point on the curve from a to b that leaves and arrives along the river. */
    function bend(a, b, t, down) {
      const u = 1 - t, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k0 = u * u * u, k3 = t * t * t
      const mid = down ? (a.y + b.y) / 2 : (a.x + b.x) / 2
      return down
        ? { x: a.x * (k0 + k1) + b.x * (k2 + k3), y: a.y * k0 + mid * (k1 + k2) + b.y * k3 }
        : { x: a.x * k0 + mid * (k1 + k2) + b.x * k3, y: a.y * (k0 + k1) + b.y * (k2 + k3) }
    }
    function measure() {
      const box = canvas.getBoundingClientRect()
      const dpr = Math.min(2, devicePixelRatio || 1)
      w = box.width
      h = box.height
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const { from, core, lanes, down } = anchors(box)
      const long = down ? core[0].y : core[0].x, wide = down ? w : h
      ways = []
      from.forEach((a, n) => {
        const f1 = 1.5 + rand() * 1.5, f2 = 1.1 + rand() * 1.3, p1 = rand() * TAU, p2 = rand() * TAU
        for (let i = 0; i < 9; i++) {
          const d = (i - 4) / 4
          ways.push({
            side: 'in', n,
            at(t, time) {
              const p = bend({ x: a.x, y: a.y }, core[0], t, down)
              const k = ease(0.04, 0.34, t) * (1 - ease(0.66, 0.97, t))
              const along = (Math.sin(TAU * (f1 + d * 0.1) * t + p1 + time * 0.15) + 0.5 * Math.sin(TAU * (f1 * 1.83 + d * 0.07) * t + p2 - time * 0.1)) * long * 0.125
              const across = (Math.sin(TAU * (f2 - d * 0.11) * t + p2 - time * 0.11) + 0.55 * Math.sin(TAU * (f2 * 2.41 - d * 0.09) * t + p1 + time * 0.13)) * wide * 0.215 + d * wide * 0.035
              p.x += k * (down ? across : along)
              p.y += k * (down ? along : across)
              return p
            },
            tone: ['#ffb35c', '#ff8d5c', '#ffa28c', '#ffc886'][n % 4], alpha: 0.2 + (1 - Math.abs(d)) * 0.32,
          })
        }
      })
      lanes.forEach((stops, n) => {
        const all = [core[1], ...stops]
        for (let i = 0; i < 7; i++) {
          const d = (i - 3) * 3.1
          ways.push({
            side: 'out', n,
            at(t) {
              const s = Math.min(all.length - 1.0001, t * (all.length - 1)), j = Math.floor(s)
              const p = bend(all[j], all[j + 1], s - j, down)
              const spread = ease(0, 0.22, t) * (1 - ease(0.8, 1, t)) * d
              if (down) p.x += spread
              else p.y += spread
              return p
            },
            tone: ['#5ec8ff', '#b99bff', '#45d3bf'][n % 3], alpha: 0.5 - Math.abs(i - 3) * 0.09,
          })
        }
      })
    }
    function spark(way, t = 0) {
      sparks.push({ way, t, v: (way.side === 'in' ? 0.17 : 0.3) * (0.85 + rand() * 0.4) })
    }
    const pick = (side) => {
      const some = ways.filter((x) => x.side === side)
      return some[Math.floor(rand() * some.length)]
    }
    function draw(now) {
      const time = now / 1000, dt = Math.min(0.05, last ? time - last : 0)
      last = time
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineWidth = 1
      for (const way of ways) {
        ctx.beginPath()
        const n = way.side === 'in' ? 84 : 48
        for (let i = 0; i <= n; i++) {
          const p = way.at(i / n, time)
          if (i) ctx.lineTo(p.x, p.y)
          else ctx.moveTo(p.x, p.y)
        }
        ctx.strokeStyle = way.tone
        ctx.globalAlpha = way.alpha
        ctx.stroke()
      }
      if (time > next && sparks.length < 9) {
        spark(pick('in'))
        next = time + 0.75
      }
      let heat = 0
      sparks = sparks.filter((s) => {
        s.t += s.v * dt
        for (let i = 7; i >= 0; i--) {
          const t = s.t - i * 0.011
          if (t < 0 || t > 1) continue
          const p = s.way.at(t, time), r = i ? 5.5 - i * 0.5 : 13
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
          g.addColorStop(0, i ? s.way.tone : '#fff')
          g.addColorStop(0.3, s.way.tone)
          g.addColorStop(1, 'transparent')
          ctx.globalAlpha = i ? 0.34 : 0.95
          ctx.fillStyle = g
          ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2)
        }
        if (s.way.side === 'in') heat = Math.max(heat, ease(0.9, 1, s.t))
        if (s.t < 1) return true
        if (s.way.side === 'in') setTimeout(() => spark(pick('out')), 120)
        return false
      })
      ctx.globalAlpha = 1
      glow?.style.setProperty('--glow', heat.toFixed(2))
      frame = seen && !still.matches && !document.hidden ? requestAnimationFrame(draw) : 0
    }
    const wake = () => {
      if (!frame) {
        last = 0
        frame = requestAnimationFrame(draw)
      }
    }
    new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      if (seen) wake()
    }).observe(canvas)
    document.addEventListener('visibilitychange', wake)
    new ResizeObserver(() => {
      measure()
      wake()
    }).observe(canvas)
    document.fonts?.ready.then(() => {
      measure()
      wake()
    })
  }

  const box = $('.river')
  if (box) {
    river(
      $('canvas', box),
      (origin) => {
        const down = tall.matches
        const at = (el, side) => {
          const r = el.getBoundingClientRect()
          return {
            x: r.left - origin.left + (side === 'right' ? r.width : side === 'left' ? 0 : r.width / 2),
            y: r.top - origin.top + (side === 'bottom' ? r.height : side === 'top' ? 0 : r.height / 2),
          }
        }
        const [s1, t1, you, s2, t2] = $$('.bead', box).map((b) => at(b))
        const end = at($('.result', box), down ? 'top' : 'left')
        const near = (p, d) => (down ? { x: p.x + d, y: p.y } : { x: p.x, y: p.y + d })
        return {
          down,
          from: $$('.paper', box).map((p) => at(p, down ? 'bottom' : 'right')),
          core: [at($('.core', box), down ? 'top' : 'left'), at($('.core', box), down ? 'bottom' : 'right')],
          lanes: [[s1, t1, near(end, -24)], [you, end], [s2, t2, near(end, 24)]],
        }
      },
      $('.core', box),
    )
  }
  const last = $('section.go > canvas')
  if (last) {
    river(last, (o) => {
      const w = o.width, h = o.height, m = h * 0.4
      return {
        down: false,
        from: [0.1, 0.32, 0.56, 0.8].map((v) => ({ x: -20, y: h * v })),
        core: [{ x: w * 0.5, y: m }, { x: w * 0.5, y: m }],
        lanes: [0.2, 0.4, 0.6].map((v) => [{ x: w * 0.74, y: h * v }, { x: w + 20, y: h * v }]),
      }
    })
  }

  /* ─── One process: nine steps travel from scene to scene ─── */
  const change = $('.change')
  if (change) {
    const board = $('.board', change), wires = $('.wires', board), button = $('.playpause', change)
    const nodes = new Map($$('.node', board).map((n) => [n.dataset.node, n]))
    const scenes = { 1: $('.s1', board), 2: $('.s2', board), 3: $('.s2', board), 4: $('.s4', board), 5: $('.s5', board) }
    const HOLD = 7000
    let step = 1, playing = false, asked = false, inView = false, timer = 0, drawing = 0

    /* from, to, kind, words on it, how far it bows out */
    const old = [
      ['n1', 'n2', 'old'], ['n2', 'n3', 'old'], ['n3', 'n4', 'old'], ['n4', 'n3', 'old', 'taken: look again', -44], ['n4', 'n7', 'old', 'free'],
      ['n4', 'n5', 'old', 'over £35'], ['n5', 'n7', 'old', 'approved'], ['n4', 'n6', 'old', 'nothing fits'], ['n6', 'n3', 'old'], ['n6', 'n7', 'old', 'chosen'],
      ['n7', 'n8', 'old'], ['n8', 'n9', 'old'], ['n9', 'n1', 'old', 'next order'],
    ]
    /* On a phone these would run through everything between their ends. */
    const long = ['n2-n6', 'p3-n7', 'n9-n1']
    const edges = {
      1: [], 2: old, 3: old, 5: [],
      4: [
        ['n1', 'n2', 'new'], ['n2', 'n3', 'new'], ['n3', 'p1', 'new'], ['p1', 'n7', 'yes'], ['n7', 'n8', 'new'], ['n8', 'n9', 'new'], ['n9', 'p2', 'new'],
        ['n2', 'n6', 'new', 'not routine'], ['n6', 'n5', 'new'], ['n5', 'p3', 'new'], ['p3', 'n7', 'yes', 'decided'],
      ],
    }

    const rect = (el, home) => {
      const r = el.getBoundingClientRect()
      return { x: r.left - home.left, y: r.top - home.top, w: r.width, h: r.height, cx: r.left - home.left + r.width / 2, cy: r.top - home.top + r.height / 2 }
    }

    function wire(a, b, bow) {
      const dx = b.cx - a.cx, dy = b.cy - a.cy
      const flat = Math.abs(dy) < Math.min(a.h, b.h) * 0.6
      let p, q
      if (flat && !bow) {
        const s = Math.sign(dx)
        p = { x: a.cx + (s * a.w) / 2, y: a.cy }
        q = { x: b.cx - s * (b.w / 2 + 5), y: b.cy }
        return { d: `M${p.x} ${p.y}L${q.x} ${q.y}`, mx: (p.x + q.x) / 2, my: p.y - 9 }
      }
      if (flat) {
        const up = Math.sign(bow)
        p = { x: a.cx - 14, y: a.cy + (up * a.h) / 2 }
        q = { x: b.cx + 14, y: b.cy + up * (b.h / 2 + 5) }
        return { d: `M${p.x} ${p.y}C${p.x} ${p.y + bow} ${q.x} ${q.y + bow} ${q.x} ${q.y}`, mx: (p.x + q.x) / 2, my: p.y + bow * 0.76 + 4 }
      }
      const s = Math.sign(dy)
      p = { x: a.cx + Math.sign(dx) * Math.min(a.w * 0.22, Math.abs(dx) / 4), y: a.cy + (s * a.h) / 2 }
      q = { x: b.cx - Math.sign(dx) * Math.min(b.w * 0.22, Math.abs(dx) / 4), y: b.cy - s * (b.h / 2 + 5) }
      const m = (p.y + q.y) / 2 + (bow || 0)
      return { d: `M${p.x} ${p.y}C${p.x} ${m} ${q.x} ${m} ${q.x} ${q.y}`, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 + (bow || 0) * 0.7 + 4 }
    }

    /** The way back to the first step: to the left, then up. */
    function back(a, b) {
      const r = 22, x = b.cx
      return { d: `M${a.x} ${a.cy}H${x + r}Q${x} ${a.cy} ${x} ${a.cy - r}V${b.cy + b.h / 2 + 5}`, mx: x, my: (a.cy + b.cy) / 2 + 4 }
    }

    /** Down the left side, past what stands between. */
    function past(a, b) {
      const x = a.x - 9, r = 8
      return { d: `M${a.x} ${a.cy}Q${x} ${a.cy} ${x} ${a.cy + r}V${b.cy - r}Q${x} ${b.cy} ${b.x - 1} ${b.cy}` }
    }

    const NS = 'http://www.w3.org/2000/svg'
    const make = (tag, attrs, words) => {
      const el = document.createElementNS(NS, tag)
      for (const k in attrs) el.setAttribute(k, attrs[k])
      if (words) el.textContent = words
      return el
    }
    function connect(animate) {
      const home = board.getBoundingClientRect(), scene = scenes[step]
      const spot = (id) => $(`[data-slot=${id}]`, scene)
      const parts = [make('defs', {})]
      for (const [k, c] of [['old', '#e59a55'], ['new', '#5ec8ff'], ['yes', '#b996ff']]) {
        const m = make('marker', { id: 'w-' + k, viewBox: '0 0 8 8', refX: 6, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' })
        m.append(make('path', { d: 'M0 .6 7 4 0 7.4z', fill: c, stroke: 'none', style: 'opacity:1' }))
        parts[0].append(m)
      }
      const said = []
      edges[step].forEach(([from, to, kind, words, bow], i) => {
        const a = rect(spot(from), home), b = rect(spot(to), home)
        if (tall.matches && long.includes(`${from}-${to}`)) return
        const w = from === 'n9' && to === 'n1' ? back(a, b) : tall.matches && from + to === 'n4n7' ? past(a, b) : wire(a, b, bow)
        const path = make('path', { d: w.d, class: kind, 'marker-end': `url(#w-${kind})` })
        parts.push(path)
        if (words && !tall.matches) said.push(make('text', { x: w.mx, y: w.my }, words))
        if (animate) {
          const far = 1400
          path.animate([{ strokeDasharray: `0 ${far}` }, { strokeDasharray: `${far} 0` }], { duration: 900, delay: i * 45, fill: 'backwards', easing: 'ease-out' })
        }
      })
      if (animate) for (const s of said) s.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 700, fill: 'backwards' })
      wires.replaceChildren(...parts, ...said)
    }

    function place(animate) {
      const home = board.getBoundingClientRect()
      let i = 0
      for (const [id, node] of nodes) {
        const slot = $(`[data-slot=${id}]`, scenes[step])
        const r = rect(slot, home)
        node.style.transitionDelay = animate ? `${i++ * 28}ms` : '0ms'
        if (!animate) node.style.transitionDuration = '0ms'
        node.style.width = r.w + 'px'
        node.style.height = r.h + 'px'
        node.style.transform = `translate(${r.x}px, ${r.y}px)`
        if (!animate) requestAnimationFrame(() => (node.style.transitionDuration = ''))
      }
    }

    function show(n, animate = true) {
      const same = scenes[step] === scenes[n] && edges[step] === edges[n]
      step = n
      board.dataset.step = n
      const stage = $('.stage', change)
      stage.style.setProperty('--heat', [0, 0.2, 0.26, 0.36, 0.06, 0.03][n])
      stage.style.setProperty('--chill', [0, 0.08, 0.05, 0.04, 0.3, 0.42][n])
      clearTimeout(drawing)
      if (!same) {
        wires.replaceChildren()
        place(animate)
      }
      if (still.matches || !animate) connect(false)
      else if (!same) drawing = setTimeout(() => connect(true), 720)
      wait()
    }

    const go = tabs($('.steps', change), (i) => show(i + 1))

    function wait() {
      clearTimeout(timer)
      change.classList.remove('playing')
      if (!playing || !inView) return
      change.style.setProperty('--hold', HOLD + 'ms')
      void change.offsetWidth
      change.classList.add('playing')
      timer = setTimeout(() => go(step % 5), HOLD)
    }
    function play(on) {
      playing = on
      button.setAttribute('aria-label', on ? 'Pause' : 'Play')
      $('use', button).setAttribute('href', on ? '#i-pause' : '#i-play')
      wait()
    }
    button.addEventListener('click', () => {
      asked = true
      play(!playing)
    })
    /* Whoever takes the lead keeps it. */
    $('.steps', change).addEventListener('pointerdown', () => ((asked = true), play(false)))
    $('.steps', change).addEventListener('keydown', () => ((asked = true), play(false)))
    new IntersectionObserver(
      ([e]) => {
        inView = e.isIntersecting
        /* On a phone, the words and the picture don't fit the screen together: there, people go on themselves. */
        if (inView && !asked && !still.matches && !tall.matches && !playing) play(true)
        else wait()
      },
      { threshold: 0.45 },
    ).observe(board)
    if (still.matches || tall.matches) play(false)
    const settle = () => {
      place(false)
      connect(false)
    }
    /* Only a new width moves things. On a phone, each step has its own height. */
    let width = 0
    new ResizeObserver(() => {
      if (board.clientWidth === width) return
      width = board.clientWidth
      settle()
    }).observe(board)
    document.fonts?.ready.then(settle)
  }

  /* ─── The other tabs ─── */
  for (const list of $$('.have, .industries, .code-head')) tabs(list)

  /* ─── What is in a skill: one layer steps out ─── */
  const layers = $$('.layers button')
  const sheets = $$('.sheet')
  function open(i) {
    layers.forEach((b, n) => b.setAttribute('aria-expanded', n === i))
    sheets.forEach((s) => s.classList.toggle('on', Number(s.dataset.layer) === i + 1))
  }
  layers.forEach((b, i) => b.addEventListener('click', () => open(b.getAttribute('aria-expanded') === 'true' ? -1 : i)))
  if (layers.length) open(0)

  /* ─── Copy ─── */
  const copy = $('.copy')
  copy?.addEventListener('click', async () => {
    const say = (words, icon) => {
      $('span', copy).textContent = words
      $('use', copy).setAttribute('href', icon)
    }
    try {
      await navigator.clipboard.writeText($('.code [role=tabpanel]:not([hidden]) code').textContent)
      say('Copied', '#i-check')
    } catch {
      say('Select it instead', '#i-alert')
    }
    setTimeout(() => say('Copy', '#i-copy'), 2000)
  })
})()
