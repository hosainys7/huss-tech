document.documentElement.classList.add("js");

(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(pointer: fine)").matches;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function smooth(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
  /* smootherstep : départ et arrivée encore plus doux, et la
     valeur atteint exactement 0 puis 1 — le mouvement se
     termine, il ne s'arrête pas juste avant la fin */
  function smoother(v) {
    v = clamp(v, 0, 1);
    return v * v * v * (v * (v * 6 - 15) + 10);
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  /* amortissement indépendant du framerate : même douceur partout */
  function damp(current, target, tau, dt) {
    return current + (target - current) * (1 - Math.exp(-dt / tau));
  }


  /* ---------- navigation : « Services » est un sous-menu interne ----------
     Bureau : il descend au survol, et un clic le garde ouvert
     (un second clic le referme). Mobile : on appuie sur
     « Services » et les trois services descendent dans le menu. */
  var burger = document.getElementById("burger");
  var mobileMenu = document.getElementById("mobileMenu");
  var mobileServicesToggle = document.getElementById("mobileServicesToggle");
  var mobileServicesSub = document.getElementById("mobileServicesSub");
  function setMobileSub(open) {
    mobileServicesSub.classList.toggle("open", open);
    mobileServicesToggle.setAttribute("aria-expanded", String(open));
  }
  function closeMenu() {
    mobileMenu.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Ouvrir le menu");
    setMobileSub(false);
  }
  burger.addEventListener("click", function () {
    var open = mobileMenu.classList.toggle("open");
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
    if (!open) setMobileSub(false);
  });
  mobileServicesToggle.addEventListener("click", function () {
    setMobileSub(!mobileServicesSub.classList.contains("open"));
  });
  Array.prototype.forEach.call(mobileMenu.querySelectorAll("a"), function (a) {
    a.addEventListener("click", closeMenu);
  });

  var servicesItem = document.getElementById("servicesItem");
  var servicesToggle = document.getElementById("servicesToggle");
  var servicesPinned = false;
  function setServicesSub(open) {
    servicesItem.classList.toggle("open", open);
    servicesToggle.setAttribute("aria-expanded", String(open));
  }
  function closeServicesSub() {
    servicesPinned = false;
    setServicesSub(false);
  }
  if (finePointer) {
    servicesItem.addEventListener("mouseenter", function () {
      setServicesSub(true);
    });
    servicesItem.addEventListener("mouseleave", function () {
      if (!servicesPinned) setServicesSub(false);
    });
  }
  servicesToggle.addEventListener("click", function () {
    if (servicesPinned) {
      closeServicesSub();
    } else {
      servicesPinned = true;
      setServicesSub(true);
    }
  });
  servicesItem.addEventListener("focusin", function () {
    setServicesSub(true);
  });
  servicesItem.addEventListener("focusout", function (e) {
    if (!servicesPinned && !servicesItem.contains(e.relatedTarget)) {
      setServicesSub(false);
    }
  });
  Array.prototype.forEach.call(servicesItem.querySelectorAll(".submenu a"), function (a) {
    a.addEventListener("click", closeServicesSub);
  });
  document.addEventListener("click", function (e) {
    if (!servicesItem.contains(e.target)) closeServicesSub();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeMenu();
      closeServicesSub();
    }
  });

  /* ---------- LE TEXTE SE RETOURNE (référence : le camion) ----------
     Chaque mot des titres et chaque bloc bascule en 3D, piloté
     par le scroll amorti : edge-on et étiré en entrant par le
     bas, dédoublé doré/bordeaux au milieu du retournement,
     net et plat au centre, puis basculé dans l'autre sens en
     sortant par le haut. Cascade d'un élément à l'autre, comme
     les colonnes de services de la référence. La vitesse du
     scroll incline aussi le texte posé : il vit pendant qu'on
     défile, puis se repose. Position déterministe : scroll
     rapide ou lent, arrêté n'importe où, le texte est juste. */
  var flipItems = [];
  var flipStart = performance.now();

  /* les titres sont découpés en mots, chacun dans un masque :
     le mot se retourne dans sa ligne, comme la référence */
  function splitWords(node, counter) {
    Array.prototype.slice.call(node.childNodes).forEach(function (child) {
      if (child.nodeType === 3) {
        var frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(" "));
          } else {
            var mask = document.createElement("span");
            mask.className = "w-mask";
            var w = document.createElement("span");
            w.className = "w";
            w.textContent = part;
            mask.appendChild(w);
            frag.appendChild(mask);
            flipItems.push({
              el: w, shift: Math.min(counter.n, 6) * 16,
              refract: true, intro: 0
            });
            counter.n++;
          }
        });
        node.replaceChild(frag, child);
      } else if (child.nodeType === 1) {
        splitWords(child, counter);
      }
    });
  }
  if (!reduced) {
    Array.prototype.forEach.call(document.querySelectorAll("h1, h2"),
      function (h) { splitWords(h, { n: 0 }); });
    /* les blocs : cascade dans chaque groupe, un par un */
    var groupCount = new Map();
    Array.prototype.forEach.call(document.querySelectorAll(
      ".kicker, .lead, .service-sub, p.body, .chips, .formules, .formule-note, .cta-row, .scroll-hint," +
      ".service-list li, .principles li, .steps li, .detail-block," +
      ".info-list li, .faq details, .detail-link"),
      function (el) {
        var parent = el.parentElement;
        var n = groupCount.get(parent) || 0;
        groupCount.set(parent, n + 1);
        el.setAttribute("data-flip", "");
        flipItems.push({
          el: el, shift: Math.min(n, 6) * 16,
          refract: true,
          intro: 0
        });
      });
    /* ordre du document, pour la cascade d'ouverture du héro */
    flipItems.sort(function (a, b) {
      var pos = a.el.compareDocumentPosition(b.el);
      return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
  }

  /* géométrie du texte, mesurée hors transform (resize, polices,
     FAQ) : ensuite le scroll seul pilote les retournements */
  function measureFlips() {
    if (!flipItems.length) return;
    flipItems.forEach(function (it) {
      it.el.style.transform = "";
      it.el.style.opacity = "";
      it._key = null;
    });
    var y = window.scrollY;
    var introN = 0;
    var docH = document.documentElement.scrollHeight;
    flipItems.forEach(function (it) {
      var r = it.el.getBoundingClientRect();
      it.top = r.top + y;
      it.h = Math.max(1, r.height);
      it.w = Math.max(1, r.width);
      /* les éléments de la toute fin ne peuvent pas défiler
         plus haut : ils se posent quand on arrive en bas */
      it.atEnd = it.top > docH - window.innerHeight * 1.2;
      if (!it.introSet) {
        it.introSet = true;
        /* seuls les éléments du premier écran jouent l'ouverture */
        it.intro = it.top < window.innerHeight * 1.05
          ? Math.min(introN++, 9) * 70 : -1;
      }
    });
  }

  var textScroll = window.scrollY, textVel = 0, prevScroll = window.scrollY;
  function updateText(dt, scroll, H) {
    if (!flipItems.length) return;
    /* amortissement long et soyeux : le texte suit le doigt avec
       un retard doux, comme porté — le retournement se déplie
       graduellement, sans jamais claquer, et se pose exactement
       à sa place quand le scroll s'arrête */
    textScroll = dt > 0 ? damp(textScroll, scroll, 155, dt) : scroll;
    if (Math.abs(scroll - textScroll) < 0.05) textScroll = scroll;
    var instVel = dt > 0 ? (scroll - prevScroll) / dt : 0;
    prevScroll = scroll;
    textVel = dt > 0 ? damp(textVel, clamp(instVel, -6, 6), 200, dt) : 0;
    if (Math.abs(textVel) < 0.004) textVel = 0;
    var tilt = clamp(textVel * 1.15, -3.5, 3.5); /* inclinaison de vitesse */
    var now = performance.now();

    for (var i = 0; i < flipItems.length; i++) {
      var it = flipItems[i];
      var topV = it.top - textScroll;
      var bottomV = topV + it.h;
      /* un seul effet pour tout le monde : même angle, même
         course, même opacité, même réfraction — mot, titre ou
         grand bloc, rien n'est plus fort ni plus léger */
      var hf = 1;
      if (topV > H * 1.35 || bottomV < -H * 0.45) {
        if (it._key !== "off") {
          it._key = "off";
          it.el.style.opacity = "";
          it.el.style.transform =
            "perspective(760px) rotateX(" +
            (topV > 0 ? -44 : 38).toFixed(1) + "deg)";
        }
        continue;
      }
      /* longue course d'entrée : le retournement se déplie sur
         la moitié basse de l'écran, bien visible, en cascade
         d'un élément à l'autre — le décalage retarde chaque
         élément suivant, dans l'ordre de lecture — et se
         termine exactement, posé net au centre de l'écran,
         là où on le lit : s'arrêter de défiler au milieu ne
         laisse jamais un texte à moitié retourné */
      var enterStart = H * 1.16 - it.shift;
      var enterEnd = H * 0.58 - it.shift * 0.1;
      var pIn = smoother((enterStart - topV) / (enterStart - enterEnd));
      if (it.intro >= 0) {
        /* premier écran : l'ouverture se joue, puis le texte est
           posé net tout en haut, même près du bord bas ; le
           plancher s'efface dès que le scroll prend le relais */
        var introP = smoother((now - flipStart - it.intro) / 1150);
        var floor = introP * smoother(1 - scroll / (H * 0.4));
        pIn = Math.max(pIn * introP, floor);
      }
      if (it.atEnd && typeof maxScroll === "number") {
        /* la toute fin du site : le texte se pose complètement
           quand on arrive en bas, jusqu'au dernier élément */
        pIn = Math.max(pIn,
          smoother((scroll - (maxScroll - H * 0.5)) / (H * 0.5)));
      }
      /* sortie tardive : le texte reste lisible jusqu'au bord
         haut, puis bascule dans l'autre sens en repartant */
      var exitStart = H * 0.16 - it.shift * 0.2;
      var exitEnd = -H * 0.32;
      var pOut = smoother((exitStart - bottomV) / (exitStart - exitEnd));
      var settle = pIn * (1 - pOut);
      var angle = -44 * (1 - pIn) + 38 * pOut + tilt * settle;
      var smear = Math.pow(Math.max(Math.sin(Math.PI * pIn) * (1 - pOut),
                           Math.sin(Math.PI * pOut)), 1.25);
      var ty = (1 - pIn) * 38 - pOut * 34;
      var tz = -72 * (1 - pIn) - 60 * pOut;
      /* hors écran, l'opacité reste pleine : c'est le
         retournement edge-on, sous le bord, qui cache
         l'élément — l'opacité ne joue que dans l'écran */
      var op = (topV > H || bottomV < 0) ? 1
        : clamp(pIn * 1.45, 0, 1) * (1 - pOut * 0.9);
      var key = angle.toFixed(1) + "|" + ty.toFixed(0) + "|" +
        op.toFixed(2) + "|" + smear.toFixed(2);
      if (it._key === key) continue;
      it._key = key;
      /* étirement et cisaillement bornés en pixels : un bloc
         large ne déborde jamais de l'écran en se retournant */
      var stretch = 0.045 * smear;
      var skew = 3.2 * smear;
      it.el.style.transform =
        "perspective(760px) translate3d(0," + ty.toFixed(1) + "px," +
        tz.toFixed(1) + "px) rotateX(" + angle.toFixed(2) + "deg) " +
        "skewX(" + (-skew * (pOut > 0.001 ? -1 : 1)).toFixed(2) +
        "deg) scaleX(" + (1 + stretch).toFixed(3) + ")";
      it.el.style.opacity = op.toFixed(3);
      if (it.refract) {
        /* la réfraction : le texte se dédouble en doré et en
           bordeaux au milieu du retournement, puis se referme —
           quantifiée par pas de 2px pour rester fluide */
        var split = Math.round((smear * 4 +
          Math.abs(tilt) * settle * 0.6) / 2) * 2;
        if (it._split !== split) {
          it._split = split;
          it.el.style.textShadow = split > 0
            ? split + "px 0 rgba(0,0,0,.55), " +
              (-split) + "px 0 rgba(224,69,95,.55), " +
              "0 2px 18px rgba(255,255,255,.85)"
            : "";
        }
      }
    }
  }
  measureFlips();

  /* ---------- lien actif dans la navigation ---------- */
  var navKeyEls = Array.prototype.slice.call(document.querySelectorAll("[data-navkey]"));
  var NAV_OF = {
    accueil: "accueil", services: "services", systemes: "services",
    sites: "services", automatisation: "services", maintenance: "services",
    probleme: "services", apropos: "apropos", methode: "methode",
    contact: "contact", faq: "contact", finale: "contact"
  };
  if ("IntersectionObserver" in window) {
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var key = NAV_OF[entry.target.id];
          navKeyEls.forEach(function (el) {
            el.classList.toggle("active", el.getAttribute("data-navkey") === key);
          });
          document.querySelectorAll("[data-rail]").forEach(function (el) {
            el.classList.toggle("active", el.getAttribute("data-rail") === entry.target.id);
          });
        }
      });
    }, { rootMargin: "-42% 0px -52% 0px" });
    Array.prototype.forEach.call(document.querySelectorAll("main section[id]"), function (s) {
      navIO.observe(s);
    });
  }

  /* ---------- mots fantômes : le nom du chapitre dérive derrière,
     comme sur le site de référence ---------- */
  var GHOSTS = {
    accueil: "HUSS-TECH", services: "SERVICES", systemes: "SYSTEMS",
    sites: "WEB", automatisation: "AUTOMATION", maintenance: "SUIVI",
    probleme: "HARMONY", apropos: "HUSS-TECH", methode: "MÉTHODE",
    contact: "CONTACT", faq: "FAQ", finale: "HARMONY"
  };
  var ghostEls = [];
  Array.prototype.forEach.call(document.querySelectorAll("main section[id]"), function (sec) {
    var word = GHOSTS[sec.id];
    if (!word) return;
    var g = document.createElement("span");
    g.className = "ghost";
    g.setAttribute("aria-hidden", "true");
    g.textContent = word;
    sec.appendChild(g);
    ghostEls.push({ el: g, sec: sec });
  });

  /* ---------- ancres : voyage cinématique long et doux,
     annulable au moindre geste — le scroll libre reste natif ---------- */
  var anchorAnim = null, anchorStart = 0;
  function cancelAnchor() {
    /* grâce de 300 ms : le geste du clic lui-même n'annule pas le voyage */
    if (anchorAnim && performance.now() - anchorStart > 300) {
      cancelAnimationFrame(anchorAnim); anchorAnim = null;
    }
  }
  window.addEventListener("wheel", cancelAnchor, { passive: true });
  window.addEventListener("touchstart", cancelAnchor, { passive: true });
  Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href").slice(1);
      var target = id && document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      history.replaceState(null, "", "#" + id);
      var dest = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 96);
      if (reduced) { window.scrollTo(0, dest); return; }
      if (anchorAnim) cancelAnimationFrame(anchorAnim);
      anchorStart = performance.now();
      var from = window.scrollY, dist = dest - from;
      if (Math.abs(dist) < 4) return;
      var dur = Math.min(2400, 980 + Math.abs(dist) * 0.65);
      var t0 = null;
      var step = function (now) {
        if (t0 === null) t0 = now;
        var k = Math.min(1, (now - t0) / dur);
        /* smootherstep : départ et arrivée très doux, comme un
           travelling de cinéma qui se pose sur le cadre */
        var ease = k * k * k * (k * (k * 6 - 15) + 10);
        window.scrollTo(0, from + dist * ease);
        anchorAnim = k < 1 ? requestAnimationFrame(step) : null;
      };
      anchorAnim = requestAnimationFrame(step);
    });
  });

  /* ---------- la galaxie ----------
     Fond blanc, poussière de nébuleuse, anneaux d'orbite et
     étoiles chaudes qui scintillent en continu, avec des شهب
     régulières. Plus aucune pierre de fond. Tout bouge en
     transform uniquement : aucun recalcul de layout, aucun
     flou animé, rien qui accroche. */
  var scene = document.getElementById("scene");
  var nebulaVeil = document.getElementById("nebulaVeil");
  var progressBar = document.getElementById("progress");
  var topnav = document.querySelector(".topnav");
  var filmFrames = Array.prototype.slice.call(document.querySelectorAll(".film"));
  var filmP = 0; /* progression du voyage, amortie : le scroll secoué
                    devient un travelling doux, jamais un saut */
  var sections = Array.prototype.slice.call(document.querySelectorAll("main section[data-anchor]"));

  /* Plus de pierres de fond : la scène ne garde que le fond
     blanc, la poussière de nébuleuse, les anneaux, les étoiles
     qui scintillent en continu et les شهب qui traversent
     régulièrement. Tout bouge en transform / canvas uniquement. */
  /* étoiles : champ réel, blanc chaud et doré — aucun bleu */
  var canvas = document.getElementById("stars");
  var ctx = canvas.getContext("2d");
  var stars = [], meteors = [], nextMeteor = 1600;
  function sizeCanvas() {
    var w = scene.clientWidth, h = scene.clientHeight;
    /* pleine résolution de l'écran (retina 2×/3×) : étoiles et
       شهب dessinées au pixel près, jamais étirées. Plafond de
       pixels seulement pour les très grands écrans. */
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    dpr = Math.max(1, Math.min(dpr, Math.sqrt(10000000 / Math.max(1, w * h))));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = [];
    var n = Math.min(1100, Math.round((w * h) / 1150));
    var tones = ["103,16,31", "17,17,17", "176,38,66", "90,90,90", "67,10,21"];
    for (var i = 0; i < n; i++) {
      stars.push({
        x: Math.random() * w, y: Math.random() * h,
        r: Math.random() * 1.5 + 0.35,
        tw: Math.random() * Math.PI * 2,
        speed: 0.5 + Math.random() * 1.7,
        depth: 0.25 + Math.random() * 0.75,
        vx: -(1 + Math.random() * 3), vy: 0.6 + Math.random() * 2.2,
        tone: tones[i % tones.length],
        bright: i % 11 === 0
      });
    }
  }

  /* géométrie des sections, mesurée rarement (resize, FAQ, polices) */
  var secTops = [], secHs = [], maxScroll = 1;
  /* la méthode : le fil orbital se remplit au fil du scroll et
     chaque étape s'allume quand on l'atteint, une après l'autre */
  var stepsList = document.querySelector(".steps");
  var stepEls = stepsList
    ? Array.prototype.slice.call(stepsList.querySelectorAll("li")) : [];
  var stepsTop = 0, stepsH = 1, stepTops = [];
  function measure() {
    var y = window.scrollY;
    secTops = sections.map(function (s) { return s.getBoundingClientRect().top + y; });
    secHs = sections.map(function (s) { return s.offsetHeight; });
    maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (stepsList) {
      stepsTop = stepsList.getBoundingClientRect().top + y;
      stepsH = Math.max(1, stepsList.offsetHeight);
      stepTops = stepEls.map(function (li) {
        return li.getBoundingClientRect().top + y;
      });
    }
  }
  var methodP = 0;
  function updateMethod(dt, scroll, H) {
    if (!stepsList || !stepEls.length) return;
    /* le fil avance quand les étapes traversent le bas du cadre
       et se termine quand la dernière est bien installée */
    var target = reduced ? 1
      : smoother((scroll + H * 0.72 - stepsTop) / Math.max(1, stepsH - H * 0.18));
    methodP = (reduced || dt <= 0) ? target : damp(methodP, target, 180, dt);
    if (Math.abs(target - methodP) < 0.0015) methodP = target;
    var q = Math.round(methodP * 200) / 200;
    if (stepsList._mp !== q) {
      stepsList._mp = q;
      stepsList.style.setProperty("--method-progress", q.toFixed(3));
    }
    /* l'étape en cours : la dernière dont la pierre a passé la
       ligne de lecture ; les précédentes restent allumées */
    var current = -1;
    for (var i = 0; i < stepEls.length; i++) {
      var on = reduced || (stepTops[i] - scroll) < H * 0.72;
      if (on) current = i;
      if (stepEls[i]._on !== on) {
        stepEls[i]._on = on;
        stepEls[i].classList.toggle("is-on", on);
      }
    }
    if (stepsList._current !== current) {
      stepsList._current = current;
      stepEls.forEach(function (li, i) {
        li.classList.toggle("is-current", i === current);
      });
    }
  }

  /* parallaxe pointeur, très légère */
  var parTX = 0, parTY = 0, parX = 0, parY = 0;
  if (!reduced && finePointer) {
    window.addEventListener("pointermove", function (e) {
      parTX = (e.clientX / window.innerWidth - 0.5) * 2;
      parTY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  /* l'horloge de la scène : elle n'avance qu'avec le temps réel,
     par petits pas plafonnés — un accroc ou un onglet en arrière-plan
     ne fait jamais sauter la scène. Le scroll n'y touche pas. */
  var simTime = 0;

  function wrap(v, m) { return ((v % m) + m) % m; }

  function render(dt) {
    var W = scene.clientWidth, H = scene.clientHeight;
    var mobile = W <= 760;
    var scroll = window.scrollY;
    var t = simTime;

    /* LA CAMÉRA : sa progression ne vient que du scroll, mais
       amortie sur plus d'une seconde — le voyage glisse et se
       pose en douceur, comme un travelling. Scroll immobile =
       caméra immobile ; les étoiles, elles, scintillent et les
       شهب traversent en continu, normalement. */
    var filmTarget = clamp(scroll / maxScroll, 0, 1);
    filmP = reduced ? filmTarget : damp(filmP, filmTarget, 880, dt);
    /* le voyage se termine vraiment : dès qu'il est tout près
       de sa cible, il s'y pose exactement, jusqu'au bout du
       site — il ne s'arrête pas juste avant la fin */
    if (Math.abs(filmTarget - filmP) < 0.0015) filmP = filmTarget;

    /* la capsule de navigation se resserre dès qu'on voyage */
    if (topnav) {
      var scrolled = scroll > 48;
      if (topnav._scrolled !== scrolled) {
        topnav._scrolled = scrolled;
        topnav.classList.toggle("scrolled", scrolled);
      }
    }

    if (nebulaVeil) {
      nebulaVeil.style.transform =
        "translate3d(" + (-filmP * W * 0.03 - parX * 18).toFixed(1) + "px," +
        (filmP * H * 0.02 - parY * 12).toFixed(1) + "px,0) scale(1.12)";
    }

    /* les mots fantômes glissent à contre-sens du scroll, très lentement */
    for (var gi = 0; gi < ghostEls.length; gi++) {
      var gs = ghostEls[gi];
      var idx = sections.indexOf(gs.sec);
      if (idx < 0 || secTops[idx] === undefined) continue;
      var rel = (scroll + H * 0.5 - (secTops[idx] + secHs[idx] * 0.5)) / Math.max(1, H);
      if (rel < -1.6 || rel > 1.6) continue;
      /* le mot fantôme bascule lui aussi en traversant l'écran,
         en sens inverse du texte : la profondeur se retourne */
      gs.el.style.transform = "translate3d(calc(-50% + " + (-rel * 90).toFixed(1) +
        "px), " + (rel * 46).toFixed(1) + "px, 0) perspective(1000px) rotateX(" +
        (reduced ? 0 : clamp(rel * 11, -13, 13)).toFixed(2) + "deg)";
    }

    /* LE VOYAGE, un seul travelling : le scroll fait avancer la
       caméra dans la nébuleuse (et reculer quand on remonte), en
       fondus enchaînés d'une image à l'autre, sans coupure —
       poussée avant, panoramique et très léger roulis, comme une
       caméra de cinéma. Amorti sur plus d'une seconde, il glisse
       toujours, même quand on défile vite. Rester sur place fige
       le cadre ; pendant ce temps, les étoiles scintillent et
       les شهب traversent en continu, normalement. */
    var ff = filmP * (filmFrames.length - 1);
    filmFrames.forEach(function (img, i) {
      var local = clamp(ff - i + 1, 0, 2) / 2; /* 0 = avant, 1 = après */
      var op = i === 0 ? 1 : smooth(clamp(ff - (i - 1), 0, 1));
      var panX = (i % 2 === 0 ? -1 : 1) * (local - 0.5) * W * 0.07 + parX * -10;
      var panY = (local - 0.5) * H * -0.05 + parY * -7;
      var fScale = 1.02 + local * 0.16; /* cadre large : on voit loin dans la nébuleuse */
      var roll = (local - 0.5) * 1.1;
      img.style.opacity = (op * 0.075).toFixed(3); /* poussière d'espace en voile léger sur le fond blanc, visible à travers le verre */
      img.style.transform = "translate3d(" + panX.toFixed(1) + "px," + panY.toFixed(1) +
        "px,0) scale(" + fScale.toFixed(4) + ") rotate(" + roll.toFixed(3) + "deg)";
    });

    progressBar.style.transform =
      "scaleX(" + clamp(scroll / maxScroll, 0, 1).toFixed(4) + ")";

    /* le texte se retourne avec le même scroll que la caméra */
    if (!reduced) updateText(dt, scroll, H);
    /* et le fil de la méthode se remplit, étape après étape */
    updateMethod(dt, scroll, H);
    drawStars(W, H);
  }

  function drawStars(W, H) {
    var t = simTime;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      /* dérive lente et naturelle, indépendante du scroll */
      var x = wrap(s.x + s.vx * t / 1000 + parX * 8 * s.depth, W);
      var y = wrap(s.y + s.vy * t / 1000 + parY * 6 * s.depth, H);
      var tw = reduced ? 0.7 : 0.5 + 0.5 * Math.sin(t * 0.0014 * s.speed + s.tw);
      var a = 0.22 + 0.78 * tw * tw;
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(" + s.tone + ",1)";
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
      if (s.bright && tw > 0.55) {
        var L = 3.5 + 4.5 * tw;
        ctx.globalAlpha = a * 0.5;
        ctx.strokeStyle = "rgba(" + s.tone + ",1)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - L, y); ctx.lineTo(x + L, y);
        ctx.moveTo(x, y - L); ctx.lineTo(x, y + L);
        ctx.stroke();
      }
    }
    drawMeteors(t, W, H);
    ctx.globalAlpha = 1;
  }

  /* شهب : des étoiles filantes régulières, en continu —
     une toutes les quelques secondes, jamais en rafale */
  function drawMeteors(t, W, H) {
    if (reduced) return;
    if (t >= nextMeteor) {
      var dir = Math.random() < 0.78 ? 1 : -1;
      meteors.push({
        x0: W * (0.08 + Math.random() * 0.84),
        y0: H * (Math.random() * 0.42),
        vx: dir * (0.30 + Math.random() * 0.24),
        vy: 0.20 + Math.random() * 0.18,
        len: 190 + Math.random() * 220,
        born: t,
        life: 1500 + Math.random() * 700,
        tone: Math.random() < 0.55 ? "17,17,17" : "176,38,66"
      });
      nextMeteor = t + 4500 + Math.random() * 4500;
    }
    meteors = meteors.filter(function (m) { return t - m.born < m.life; });
    for (var i = 0; i < meteors.length; i++) {
      var m = meteors[i];
      var age = t - m.born;
      if (age < 0) continue;
      var k = age / m.life;
      var fade = Math.sin(Math.PI * clamp(k, 0, 1));
      var hx = m.x0 + m.vx * age, hy = m.y0 + m.vy * age;
      var mag = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
      var tx = hx - (m.vx / mag) * m.len * fade;
      var ty = hy - (m.vy / mag) * m.len * fade;
      var grad = ctx.createLinearGradient(hx, hy, tx, ty);
      grad.addColorStop(0, "rgba(" + m.tone + "," + (0.95 * fade) + ")");
      grad.addColorStop(0.35, "rgba(" + m.tone + "," + (0.45 * fade) + ")");
      grad.addColorStop(1, "rgba(" + m.tone + ",0)");
      ctx.globalAlpha = 1;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.9;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.fillStyle = "rgba(" + m.tone + "," + (0.95 * fade) + ")";
      ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(" + m.tone + "," + (0.22 * fade) + ")";
      ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* boucle : la scène avance sur sa propre horloge, image par image.
     Le contenu défile nativement de son côté — les deux sont séparés,
     comme regarder l'espace par un hublot en marchant. */
  var lastT = null;
  function frame(t) {
    if (lastT === null) lastT = t;
    var dt = clamp(t - lastT, 0, 50);
    lastT = t;
    simTime += dt;
    parX = damp(parX, parTX, 240, dt);
    parY = damp(parY, parTY, 240, dt);
    render(dt);
    requestAnimationFrame(frame);
  }

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      sizeCanvas();
      measure();
      measureFlips();
      if (reduced) render(0);
    }, 120);
  });
  Array.prototype.forEach.call(document.querySelectorAll(".faq details"), function (d) {
    d.addEventListener("toggle", function () {
      measure();
      measureFlips();
    });
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      measure();
      measureFlips();
    });
  }
  window.addEventListener("load", function () {
    measure();
    measureFlips();
  });

  sizeCanvas();
  measure();
  if (reduced) {
    render(0);
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(function () {
          ticking = false;
          render(0);
        });
      }
    }, { passive: true });
  } else {
    render(0);
    requestAnimationFrame(frame);
  }
})();
