/* Wattu — the proposed panels in augmented reality.
 *
 * « Voir chez moi (AR) » on the roof map opens a sheet with two models made
 * from the same geometry as the 3D view (View3D.geometry in app.js):
 *   - real: the panels on their frames at true size, the outline of the roof
 *     and an arrow to the north, for someone standing on the roof. A phone
 *     does not tell AR where north is: matching the outline to the roof's
 *     edges is what sets the direction.
 *   - table: the whole house, TABLE_M wide, for a table or the floor.
 *
 * Three routes, whichever the device has:
 *   - iPhone, iPad (Safari): a USDZ file made here, opened by AR Quick Look
 *   - Android (Chrome + ARCore), Quest browser: a WebXR session
 *   - otherwise: a QR code to open the page on a phone, or a word on which
 *     browser is needed
 * No picture leaves the device: neither route gives the page the camera.
 *
 * Loaded before app.js; it reads app.js globals (LANG, View3D, UI, State,
 * Roof, Analytics) at call time only. three.js and the QR library load when
 * the sheet opens. Elements are built with createElement / textContent.
 */

const AR_I18N = {
  fr: {
    btn: "Voir chez moi (AR)", title: "Vos panneaux en réalité augmentée", close: "Fermer",
    loading: "Préparation du modèle…",
    intro: "Placez l'installation proposée devant vous avec la caméra de votre téléphone.",
    real: "Taille réelle", realSub: "Placez-vous au milieu de votre toit, posez le modèle, puis tournez-le jusqu'à ce que le contour orange suive les bords. La flèche montre le nord.",
    table: "Maquette", tableSub: "Votre maison en miniature, sur une table ou au sol.",
    safety: "Sur le toit, restez loin des bords et arrêtez-vous de marcher pour regarder l'écran.",
    caption: "Illustration, pas un plan de pose : les obstacles du toit et sa hauteur ne sont pas connus.",
    desktop: "La réalité augmentée s'ouvre sur un téléphone. Scannez ce code pour y retrouver votre simulation.",
    redraw: "Un toit dessiné à la main n'est pas dans le lien : redessinez-le sur le téléphone.",
    qrAlt: "Code QR vers cette simulation",
    ios: "Ce navigateur n'ouvre pas la réalité augmentée : ouvrez cette page dans Safari.",
    android: "La réalité augmentée demande Chrome et un téléphone compatible ARCore (« Services Google Play pour la RA »). La vue 3D marche partout.",
    error: "La réalité augmentée n'a pas pu démarrer. La vue 3D et les chiffres restent valables.",
    scan: "Bougez lentement le téléphone vers le sol jusqu'à voir un cercle.",
    tap: "Touchez l'écran pour poser les panneaux sur le cercle.",
    placed: "Touchez ailleurs pour déplacer.",
    rotate: "Tourner", exit: "Quitter",
  },
  ar: {
    btn: "شوفها عندك (AR)", title: "البلاكات ديالك بالواقع المعزز", close: "سد",
    loading: "كنوجدو النموذج…",
    intro: "حط التركيب المقترح قدامك بالكاميرا ديال التيليفون.",
    real: "القياس الحقيقي", realSub: "وقف فوسط السطح ديالك، حط النموذج، ومن بعد دوّرو حتى يجي الخط البرتقالي مع الجناب. السهم كيوري الشمال.",
    table: "مجسم صغير", tableSub: "الدار ديالك مصغرة، فوق طبلة ولا فالأرض.",
    safety: "فوق السطح، بعد على الجناب ووقف من المشي ملي تكون كتشوف فالتيليفون.",
    caption: "صورة توضيحية، ماشي خطة ديال التركيب: الحواجز اللي فالسطح والعلو ديالو ما معروفينش.",
    desktop: "الواقع المعزز كيتحل فالتيليفون. سكاني هاد الكود باش تلقى المحاكاة ديالك تما.",
    redraw: "السطح اللي رسمتي بيدك ما كاينش فالرابط: عاود رسمو فالتيليفون.",
    qrAlt: "كود QR ديال هاد المحاكاة",
    ios: "هاد المتصفح ما كيحلش الواقع المعزز: حل هاد الصفحة فـ Safari.",
    android: "الواقع المعزز خاصو Chrome وتيليفون متوافق مع ARCore. العرض ب 3D خدام فكلشي.",
    error: "الواقع المعزز ما بغاش يبدا. العرض ب 3D والأرقام مازال صالحين.",
    scan: "حرك التيليفون بشوية جهة الأرض حتى تبان ليك دائرة.",
    tap: "قيس الشاشة باش تحط البلاكات فوق الدائرة.",
    placed: "قيس بلاصة أخرى باش تحولهم.",
    rotate: "دوّر", exit: "خرج",
  },
  en: {
    btn: "See it at my place (AR)", title: "Your panels in augmented reality", close: "Close",
    loading: "Preparing the model…",
    intro: "Place the proposed system in front of you with your phone's camera.",
    real: "Real size", realSub: "Stand in the middle of your roof, place the model, then turn it until the orange outline follows the edges. The arrow points north.",
    table: "Tabletop model", tableSub: "Your house in miniature, on a table or the floor.",
    safety: "On the roof, keep away from the edges and stand still while you look at the screen.",
    caption: "An illustration, not an installation plan: roof obstacles and the roof's height are not known.",
    desktop: "Augmented reality opens on a phone. Scan this code to find your simulation there.",
    redraw: "A roof drawn by hand is not in the link: draw it again on the phone.",
    qrAlt: "QR code to this simulation",
    ios: "This browser does not open augmented reality: open this page in Safari.",
    android: "Augmented reality needs Chrome and a phone that supports ARCore (“Google Play Services for AR”). The 3D view works everywhere.",
    error: "Augmented reality could not start. The 3D view and the figures still hold.",
    scan: "Move the phone slowly toward the ground until you see a circle.",
    tap: "Tap the screen to put the panels on the circle.",
    placed: "Tap elsewhere to move them.",
    rotate: "Turn", exit: "Exit",
  },
};
// Tamazight: the button only, in the words of the 3D button; the sheet is in
// French until a native speaker writes it (as for copro.js), since it holds
// a safety notice.
AR_I18N.zgh = { ...AR_I18N.fr, btn: "ⵥⵕ ⵙ AR" };

// ── Model ──────────────────────────────────────────
// Boxes collected per material, in the roof's local metres (x east, y north,
// z up), written as three.js y-up meshes. South then faces the viewer.
const ArModel = {
  TABLE_M: 0.5,          // longest side of the miniature
  CELL_LINES_MAX: 120,   // above this many panels, plain glass (file size)

  build(T, g, kind) {
    const table = kind === "table";
    const parts = { frame: [], glass: [], lines: [], rack: [], roof: [], mark: [], shadow: [] };
    const base = table ? g.roofH : 0;
    for (const p of g.panels) this.panel(parts, p, g, base, g.panels.length <= this.CELL_LINES_MAX);
    if (table) {
      this.prism(T, parts.roof, g.roofPts, 0, g.roofH);
      for (const s of g.shadows) this.prism(T, parts.shadow, s, g.roofH + 0.02, g.roofH + 0.05);
    } else {
      this.outline(parts.mark, g.roofPts);
    }

    const LOOK = {
      frame: { color: "#C4CBD3", roughness: 0.45, metalness: 0.3 },
      glass: { color: "#14295C", roughness: 0.2, metalness: 0.1 },
      lines: { color: "#8FA3C8", roughness: 0.5, metalness: 0 },
      rack: { color: "#8A939E", roughness: 0.6, metalness: 0.3 },
      roof: { color: "#D9C8A9", roughness: 0.95, metalness: 0 },
      mark: { color: "#FF6B35", roughness: 0.8, metalness: 0 },
      shadow: { color: "#0A1628", roughness: 1, metalness: 0, transparent: true, opacity: 0.42 },
    };
    // Turning and placing happen around the middle of the roof.
    const xs = g.roofPts.map(p => p[0]), ys = g.roofPts.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const group = new T.Group();
    group.name = "Wattu";
    for (const [name, quads] of Object.entries(parts)) {
      if (!quads.length) continue;
      const mesh = new T.Mesh(this.geometry(T, quads, cx, cy), new T.MeshStandardMaterial(LOOK[name]));
      mesh.name = name;
      group.add(mesh);
    }
    if (table) group.scale.setScalar(this.TABLE_M / Math.max(x1 - x0, y1 - y0, g.roofH));
    const wrap = new T.Group();   // USDZExporter writes the children of what it is given
    wrap.add(group);
    wrap.updateMatrixWorld(true);   // the exporter reads matrices as they are: without this, no scale
    return wrap;
  },

  // Triangles and flat quads (counter-clockwise from outside) to one geometry.
  geometry(T, faces, cx, cy) {
    const pos = [], nor = [], idx = [];
    for (const f of faces) {
      const [a, b, c] = f;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(...n) || 1;
      const i = pos.length / 3;
      for (const [x, y, z] of f) {
        pos.push(x - cx, z, cy - y);
        nor.push(n[0] / len, n[2] / len, -n[1] / len);
      }
      idx.push(i, i + 1, i + 2);
      if (f.length === 4) idx.push(i, i + 2, i + 3);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute("normal", new T.BufferAttribute(new Float32Array(nor), 3));
    geo.setIndex(idx);
    return geo;
  },

  // A box in the frame (o; a, b, c unit vectors, right-handed), from
  // (a0, b0, c0) to (a1, b1, c1).
  box(out, { o, a, b, c }, [a0, a1], [b0, b1], [c0, c1]) {
    const p = (i, j, k) => [0, 1, 2].map(d => o[d] + a[d] * i + b[d] * j + c[d] * k);
    const lo = [p(a0, b0, c0), p(a1, b0, c0), p(a1, b1, c0), p(a0, b1, c0)];
    const hi = [p(a0, b0, c1), p(a1, b0, c1), p(a1, b1, c1), p(a0, b1, c1)];
    out.push(hi, [...lo].reverse());
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      out.push([lo[i], lo[j], hi[j], hi[i]]);
    }
  },

  // One panel: frame, glass, cell lines, two legs in front, two behind.
  // Corners A, B: the low front edge (toward the sun); D: behind A.
  panel(parts, [A, B, , D], g, base, lines) {
    const W = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const depth = Math.hypot(D[0] - A[0], D[1] - A[1]);
    const L = Math.hypot(depth, g.rise);
    const a = [(B[0] - A[0]) / W, (B[1] - A[1]) / W, 0];
    const back = [(D[0] - A[0]) / depth, (D[1] - A[1]) / depth, 0];
    const b = [back[0] * depth / L, back[1] * depth / L, g.rise / L];
    const c = [-back[0] * g.rise / L, -back[1] * g.rise / L, depth / L];   // up from the glass
    const plate = { o: [A[0], A[1], base + g.front], a, b, c };
    this.box(parts.frame, plate, [0, W], [0, L], [-0.035, 0]);
    this.box(parts.glass, plate, [0.012, W - 0.012], [0.012, L - 0.012], [0, 0.003]);
    if (lines) {
      const strip = (u, v) => this.box(parts.lines, plate, u, v, [0.003, 0.006]);
      for (let i = 1; i < 6; i++) strip([W * i / 6 - 0.002, W * i / 6 + 0.002], [0.02, L - 0.02]);
      for (let i = 1; i < 12; i++) {
        const w = i === 6 ? 0.008 : 0.002;   // half-cut module: a wider gap in the middle
        strip([0.02, W - 0.02], [L * i / 12 - w, L * i / 12 + w]);
      }
    }
    const post = { o: [A[0], A[1], base], a, b: back, c: [0, 0, 1] };
    for (const s of [0.12, 0.88]) {
      const y = depth * s, top = g.front + g.rise * s - 0.035;
      this.box(parts.rack, post, [0, W], [y - 0.02, y + 0.02], [top - 0.04, top]);   // rail
      for (const x of [0.15 * W, 0.85 * W]) this.box(parts.rack, post, [x - 0.02, x + 0.02], [y - 0.02, y + 0.02], [0, top - 0.04]);
    }
  },

  // The roof polygon from z0 to z1 (any simple polygon, either winding).
  prism(T, out, pts, z0, z1) {
    const v = pts.map(p => new T.Vector2(p[0], p[1]));
    const ccw = T.ShapeUtils.area(v) < 0 ? [...v].reverse() : v;
    const at = (q, z) => [q.x, q.y, z];
    for (const [i, j, k] of T.ShapeUtils.triangulateShape(ccw, [])) {
      out.push([at(ccw[i], z1), at(ccw[j], z1), at(ccw[k], z1)]);
      out.push([at(ccw[k], z0), at(ccw[j], z0), at(ccw[i], z0)]);
    }
    ccw.forEach((p, i) => {
      const q = ccw[(i + 1) % ccw.length];
      out.push([at(p, z0), at(q, z0), at(q, z1), at(p, z1)]);
    });
  },

  // The roof's edges as an orange line on the ground, and an arrow pointing
  // north in the middle of it.
  outline(out, pts) {
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.01) return;
      const a = [(q[0] - p[0]) / len, (q[1] - p[1]) / len, 0];
      this.box(out, { o: [p[0], p[1], 0], a, b: [-a[1], a[0], 0], c: [0, 0, 1] }, [-0.03, len + 0.03], [-0.03, 0.03], [0, 0.02]);
    });
    const xs = pts.map(p => p[0]), top = Math.max(...pts.map(p => p[1])) + 0.3;
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const flat = [[x - 0.3, top], [x + 0.3, top], [x, top + 0.8]];
    out.push(flat.map(p => [...p, 0.02]), [...flat].reverse().map(p => [...p, 0]));
    flat.forEach((p, i) => { const q = flat[(i + 1) % 3]; out.push([[...p, 0], [...q, 0], [...q, 0.02], [...p, 0.02]]); });
  },
};

// ── Sheet and AR sessions ──────────────────────────
const AR = {
  T: AR_I18N.fr,
  els: {},
  urls: [],
  _libs: {},
  _turn: 0,   // drops the result of a sheet closed or reopened meanwhile

  init() {
    this.T = AR_I18N[LANG] || AR_I18N.fr;
    const btn = document.getElementById("ar-btn");
    btn.textContent = this.T.btn;
    btn.addEventListener("click", () => {
      Analytics.once("param_change:ar_open", "param_change", { field: "ar_open" });
      this.open();
    });
    const d = this.el("dialog", { className: "ar-sheet", id: "ar-sheet" });
    d.setAttribute("aria-labelledby", "ar-title");
    const x = this.el("button", { type: "button", className: "ar-close", textContent: "×" });
    x.setAttribute("aria-label", this.T.close);
    x.addEventListener("click", () => d.close());
    const body = this.el("div", { className: "ar-body" });
    body.setAttribute("aria-live", "polite");
    d.append(x, this.el("h3", { id: "ar-title", textContent: this.T.title }), body);
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });   // backdrop
    d.addEventListener("close", () => { this._turn++; });
    document.body.appendChild(d);
    this.els = { btn, sheet: d, body };
  },

  el(tag, props = {}, ...children) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
  },
  para(text, className = "") { return this.el("p", { textContent: text, className }); },

  // A vendored library, once, checked against its hash.
  load({ url, sri }, name) {
    if (!this._libs[name]) {
      this._libs[name] = new Promise((resolve, reject) => {
        const js = document.createElement("script");
        js.src = url;
        js.integrity = sri;
        js.onload = () => window[name] ? resolve(window[name]) : reject(new Error(name + " missing"));
        js.onerror = () => { this._libs[name] = null; js.remove(); reject(new Error(name + " load failed")); };
        document.head.appendChild(js);
      });
    }
    return this._libs[name];
  },

  // "quicklook", "webxr", or why not: "ios", "android", "desktop".
  async route() {
    if (document.createElement("a").relList.supports("ar")) return "quicklook";
    if (navigator.xr && await navigator.xr.isSessionSupported("immersive-ar").catch(() => false)) return "webxr";
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return "ios";
    return matchMedia("(pointer: coarse)").matches ? "android" : "desktop";
  },

  async open() {
    const g = View3D.geometry();
    if (!g) return;
    const { sheet, body } = this.els, turn = ++this._turn;
    body.replaceChildren(this.para(this.T.loading));
    if (!sheet.open) sheet.showModal();
    let content;
    try {
      const route = await this.route();
      if (route === "desktop") content = await this.qrCode();
      else if (route === "ios" || route === "android") content = [this.para(this.T[route])];
      else content = await this.choices(route, g);
    } catch (e) {
      console.warn("[ar]", e);
      content = [this.para(this.T.error)];
    }
    if (turn === this._turn) body.replaceChildren(...content);
  },

  // The two models as buttons. Everything is ready before they show: Safari
  // and WebXR both want the tap itself to start AR, not a load after it.
  async choices(route, g) {
    const T = await this.load(CONFIG.THREE_AR, "THREE_AR");
    this.urls.forEach(u => URL.revokeObjectURL(u));
    this.urls = [];
    const list = this.el("div", { className: "ar-choices" });
    for (const kind of ["real", "table"]) {
      const words = [this.el("strong", { textContent: this.T[kind] }), this.el("span", { textContent: this.T[kind + "Sub"] })];
      let item;
      if (route === "quicklook") {
        // Safari opens Quick Look for rel="ar" only when the link's first
        // child is an image.
        item = this.el("a", { rel: "ar", href: await this.usdz(T, g, kind) }, this.icon(kind), ...words);
      } else {
        item = this.el("button", { type: "button" }, this.icon(kind), ...words);
        item.addEventListener("click", () => this.startXR(T, g, kind));
      }
      item.className = "ar-choice";
      item.dataset.kind = kind;
      item.addEventListener("click", () => Analytics.once("param_change:ar_" + kind, "param_change", { field: "ar_" + kind }));
      list.append(item);
    }
    return [this.para(this.T.intro), list, this.para(this.T.safety, "ar-safety"), this.para(this.T.caption, "ar-caption")];
  },

  icon(kind) {
    const house = '<path d="M5 20V10l7-5 7 5v10z"/>', panel = '<path d="M7 6h14l-4 12H3zM12 6 8.5 18M17 6l-4.5 12M5 12h14"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#001F4D" stroke-width="1.6" stroke-linejoin="round">${kind === "real" ? panel : house}</svg>`;
    return this.el("img", { alt: "", width: 36, height: 36, src: "data:image/svg+xml," + encodeURIComponent(svg) });
  },

  // A USDZ file for AR Quick Look, as a blob: address. At real size,
  // pinching must not change the scale.
  async usdz(T, g, kind) {
    const data = await new T.USDZExporter().parseAsync(ArModel.build(T, g, kind), { quickLookCompatible: true });
    const url = URL.createObjectURL(new Blob([data], { type: "model/vnd.usdz+zip" }));
    this.urls.push(url);
    return kind === "real" ? url + "#allowsContentScaling=0" : url;
  },

  async qrCode() {
    const qrcode = await this.load(CONFIG.QRCODE_JS, "qrcode");
    const qr = qrcode(0, "M");
    qr.addData(location.href);
    qr.make();
    const n = qr.getModuleCount(), NS = "http://www.w3.org/2000/svg", Q = 4;   // 4 modules of quiet zone
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + Q} ${r + Q}h1v1h-1z`;
    const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", `0 0 ${n + 2 * Q} ${n + 2 * Q}`);
    svg.setAttribute("class", "ar-qr");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", this.T.qrAlt);
    svg.setAttribute("shape-rendering", "crispEdges");
    path.setAttribute("d", d);
    svg.append(path);
    const out = [this.para(this.T.desktop), svg];
    if (State.roof && State.roof.src !== "osm") out.push(this.para(this.T.redraw, "ar-caption"));
    return out;
  },

  // WebXR: find the ground, tap to place, slide to turn.
  async startXR(T, g, kind) {
    if (this._session) return;
    this._session = true;
    const { sheet, body } = this.els;
    const hint = this.para(this.T.scan, "ar-hint");
    const turn = this.el("input", { type: "range", min: -180, max: 180, step: 1, value: 0 });
    const turnRow = this.el("label", { className: "ar-turn", hidden: true }, this.el("span", { textContent: this.T.rotate }), turn);
    const exit = this.el("button", { type: "button", className: "ar-exit", textContent: this.T.exit });
    const panel = this.el("div", { className: "ar-panel" }, hint, turnRow);
    const root = this.el("div", { className: "ar-overlay" }, exit, panel);
    // A tap on the controls must not also move the panels.
    for (const e of [exit, panel]) e.addEventListener("beforexrselect", (ev) => ev.preventDefault());
    document.body.append(root);

    let session = null, renderer = null, model = null;
    const cleanUp = () => {
      root.remove();
      if (renderer) { renderer.setAnimationLoop(null); renderer.dispose(); }
      if (model) model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      this._session = null;
    };
    try {
      session = await navigator.xr.requestSession("immersive-ar", {
        requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay"], domOverlay: { root },
      });
      session.addEventListener("end", cleanUp);
      sheet.close();
      exit.addEventListener("click", () => session.end());

      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType("local");
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(60, 1, 0.05, 200);
      const sun = new T.DirectionalLight("#FFF4E0", 2.2);
      sun.position.set(1, 3, 2);
      scene.add(new T.HemisphereLight("#FFFFFF", "#B8A88C", 1.8), sun);
      const reticle = new T.Mesh(new T.RingGeometry(0.09, 0.12, 40), new T.MeshBasicMaterial({ color: "#FF6B35" }));
      reticle.geometry.rotateX(-Math.PI / 2);
      reticle.matrixAutoUpdate = false;
      reticle.visible = false;
      model = ArModel.build(T, g, kind);
      model.visible = false;
      scene.add(reticle, model);

      await renderer.xr.setSession(session);
      const hits = await session.requestHitTestSource({ space: await session.requestReferenceSpace("viewer") });
      let facing = 0;   // the model's front toward the visitor when placed
      const applyTurn = () => { model.rotation.y = facing + Number(turn.value) * Math.PI / 180; };
      turn.addEventListener("input", applyTurn);
      session.addEventListener("select", () => {
        if (!reticle.visible) return;
        const first = !model.visible;
        model.position.setFromMatrixPosition(reticle.matrix);
        if (first) {
          const m = renderer.xr.getCamera().matrixWorld.elements;
          facing = Math.atan2(m[12] - model.position.x, m[14] - model.position.z);
          applyTurn();   // later taps move it and keep the direction found
        }
        model.visible = true;
        turnRow.hidden = false;
        hint.textContent = this.T.placed;
      });
      renderer.setAnimationLoop((_, frame) => {
        if (!frame) return;
        const hit = frame.getHitTestResults(hits)[0];
        const pose = hit && hit.getPose(renderer.xr.getReferenceSpace());
        // Level surfaces only: the hit's Y axis is the surface's normal.
        reticle.visible = !!pose && pose.transform.matrix[5] > 0.9;
        if (reticle.visible) reticle.matrix.fromArray(pose.transform.matrix);
        if (!model.visible) hint.textContent = reticle.visible ? this.T.tap : this.T.scan;
        renderer.render(scene, camera);
      });
    } catch (e) {
      console.warn("[ar]", e);
      if (session) await session.end().catch(() => {});
      if (this._session) cleanUp();
      if (!sheet.open) sheet.showModal();
      body.replaceChildren(this.para(this.T.error));
    }
  },
};
