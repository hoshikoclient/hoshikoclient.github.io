function showToast(message) {
  const region = document.getElementById("toast-region");
  if (!region) return;

  const toast = document.createElement("div");
  toast.className = "toast";

  const dot = document.createElement("span");
  dot.className = "toast-dot";
  dot.setAttribute("aria-hidden", "true");

  const text = document.createElement("span");
  text.textContent = message;

  toast.append(dot, text);
  region.appendChild(toast);

  while (region.children.length > 3) {
    region.removeChild(region.firstChild);
  }

  requestAnimationFrame(() => toast.classList.add("is-visible"));

  window.setTimeout(() => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 260);
  }, 3200);
}

function initSmoothScroll() {
  const header = document.getElementById("site-header");
  const navLinks = Array.from(document.querySelectorAll(".site-nav a[data-nav]"));
  const sections = navLinks
    .map((link) => document.getElementById(link.dataset.nav))
    .filter(Boolean);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = window.matchMedia("(pointer: coarse)").matches;

  const updateScrollChrome = () => {
    const scrollY = window.scrollY;
    if (header) {
      header.classList.toggle("is-scrolled", scrollY > 40);
    }

    let currentId = "";
    const threshold = scrollY + 180;
    for (const sec of sections) {
      if (sec.offsetTop <= threshold) {
        currentId = sec.id;
      }
    }
    for (const link of navLinks) {
      link.classList.toggle("is-active", link.dataset.nav === currentId);
    }
  };

  updateScrollChrome();
  window.addEventListener("scroll", updateScrollChrome, { passive: true });
  window.addEventListener("resize", updateScrollChrome, { passive: true });

  // Silky lerp wheel controller for desktop non-reduced-motion users
  let targetY = window.scrollY;
  let currentY = window.scrollY;
  let rafId = 0;

  const clampTarget = (value) => {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(maxScroll, Math.max(0, value));
  };

  const canUseSmoothWheel = () => !reducedMotion && !isTouch;

  const tick = () => {
    const diff = targetY - currentY;
    if (Math.abs(diff) < 0.35) {
      currentY = targetY;
      window.scrollTo(0, currentY);
      rafId = 0;
      return;
    }
    currentY += diff * 0.14;
    window.scrollTo(0, currentY);
    rafId = requestAnimationFrame(tick);
  };

  const scrollToY = (destY) => {
    const clamped = clampTarget(destY);
    if (reducedMotion) {
      window.scrollTo(0, clamped);
      targetY = currentY = clamped;
      return;
    }
    targetY = clamped;
    currentY = window.scrollY;
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  const shouldBypassWheel = (target) => {
    if (!target || typeof target.closest !== "function") return false;
    return Boolean(target.closest("[data-no-smooth], textarea, select, input[type='range']"));
  };

  if (!reducedMotion && !isTouch) {
    window.addEventListener(
      "wheel",
      (event) => {
        if (!canUseSmoothWheel() || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (shouldBypassWheel(event.target)) return;
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

        event.preventDefault();
        if (!rafId) {
          currentY = window.scrollY;
          targetY = window.scrollY;
        }
        const multiplier = event.deltaMode === 1 ? 36 : event.deltaMode === 2 ? window.innerHeight : 1;
        targetY = clampTarget(targetY + event.deltaY * multiplier * 0.92);
        if (!rafId) rafId = requestAnimationFrame(tick);
      },
      { passive: false }
    );

    window.addEventListener(
      "scroll",
      () => {
        if (!rafId) {
          currentY = window.scrollY;
          targetY = window.scrollY;
        }
      },
      { passive: true }
    );
  }

  // Smooth anchor links with fixed header offset
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const href = link.getAttribute("href");
    if (!href || href.length < 2) return;
    const id = href.slice(1);
    const target = document.getElementById(id);
    if (!target) return;

    event.preventDefault();
    const offset = id === "top" ? 0 : 84;
    const destY = id === "top" ? 0 : target.getBoundingClientRect().top + window.scrollY - offset;
    scrollToY(destY);
  });
}

function initComparison() {
  const stage = document.getElementById("compare-stage");
  const handle = document.getElementById("compare-handle");

  if (!stage || !handle) return;

  let currentPercent = 50;
  let dragging = false;
  let snapTimer = 0;

  const setSplit = (percent, animate = false) => {
    if (animate) {
      window.clearTimeout(snapTimer);
      stage.classList.add("is-snapping");
      snapTimer = window.setTimeout(() => stage.classList.remove("is-snapping"), 360);
    } else {
      stage.classList.remove("is-snapping");
    }
    currentPercent = Math.min(96, Math.max(4, percent));
    stage.style.setProperty("--split", `${currentPercent}%`);
    handle.setAttribute("aria-valuenow", String(Math.round(currentPercent)));
  };

  const updateFromClientX = (clientX) => {
    const rect = stage.getBoundingClientRect();
    if (!rect.width) return;
    setSplit(((clientX - rect.left) / rect.width) * 100, false);
  };

  stage.addEventListener("pointerdown", (event) => {
    dragging = true;
    stage.setPointerCapture(event.pointerId);
    updateFromClientX(event.clientX);
  });

  stage.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    updateFromClientX(event.clientX);
  });

  const endDrag = () => {
    dragging = false;
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  handle.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSplit(currentPercent - 6, true);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setSplit(currentPercent + 6, true);
    }
  });
}

function initFaq() {
  const items = document.querySelectorAll(".faq-item");
  items.forEach((item) => {
    const trigger = item.querySelector(".faq-trigger");
    if (!trigger) return;

    trigger.addEventListener("click", () => {
      const willOpen = !item.classList.contains("is-open");
      items.forEach((other) => {
        const otherTrigger = other.querySelector(".faq-trigger");
        other.classList.remove("is-open");
        if (otherTrigger) otherTrigger.setAttribute("aria-expanded", "false");
      });
      if (willOpen) {
        item.classList.add("is-open");
        trigger.setAttribute("aria-expanded", "true");
      }
    });
  });
}

function initSpotlightCards() {
  if (window.matchMedia("(pointer: coarse)").matches) return;
  const cards = document.querySelectorAll(".spotlight-card");
  cards.forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      card.style.setProperty("--my", `${event.clientY - rect.top}px`);
    });
  });
}

function initActionToasts() {
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;

    if (action === "download-exe") {
      showToast("Демо-превью: ссылка на Hoshiko-Setup-2.4.1.exe появится при публикации релиза.");
    } else if (action === "download-jar") {
      showToast("Демо-превью: архив Hoshiko-2.4.1-fabric.jar будет доступен на странице релиза.");
    } else if (action === "copy-hash") {
      const note = "Контрольная сумма SHA-256 публикуется вместе с релизом Hoshiko v2.4.1";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(note).catch(() => {});
      }
      showToast("Информация о проверке SHA-256 скопирована.");
    } else if (action === "open-tg") {
      showToast("Демо-превью: ссылка на Telegram-канал подключается перед запуском.");
    } else if (action === "open-discord") {
      showToast("Демо-превью: приглашение на сервер Discord подключается перед запуском.");
    }
  });
}

function initOrthogonalArrows(svgId, containerId, introId, getTargets) {
  const svg = document.getElementById(svgId);
  const container = document.getElementById(containerId);
  const intro = document.getElementById(introId);
  if (!svg || !container || !intro) return;

  const targets = getTargets(container);
  if (targets.length < 2) return;

  const ns = "http://www.w3.org/2000/svg";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let drawn = reducedMotion;

  function draw() {
    if (window.innerWidth <= 1180) {
      svg.innerHTML = "";
      return;
    }

    const svgRect = svg.getBoundingClientRect();
    if (!svgRect.width || !svgRect.height) return;

    const w = Math.round(svgRect.width);
    const h = Math.round(svgRect.height);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));

    const snap = (v) => Math.round(v) + 0.5;
    const topRect = targets[0].getBoundingClientRect();
    const botRect = targets[1].getBoundingClientRect();
    const yTop = snap(topRect.top + topRect.height / 2 - svgRect.top);
    const yBot = snap(botRect.top + botRect.height / 2 - svgRect.top);
    const midY = snap((yTop + yBot) / 2);

    const startX = 10;
    const branchX = snap(w * 0.42);
    const endX = w - 14;
    const radius = Math.min(12, Math.abs(yBot - yTop) / 4);

    const stroke = "rgba(21, 128, 61, 0.34)";
    const arrowFill = "rgba(21, 128, 61, 0.62)";

    svg.innerHTML = "";

    const makeEl = (tag, attrs) => {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
      return el;
    };

    const stemPath = `M ${startX} ${midY} H ${branchX}`;
    const topPath = `M ${branchX} ${midY} V ${yTop + radius} Q ${branchX} ${yTop} ${branchX + radius} ${yTop} H ${endX}`;
    const botPath = `M ${branchX} ${midY} V ${yBot - radius} Q ${branchX} ${yBot} ${branchX + radius} ${yBot} H ${endX}`;

    [stemPath, topPath, botPath].forEach((d, idx) => {
      const path = makeEl("path", {
        d,
        class: "arrow-line",
        fill: "none",
        stroke,
        "stroke-width": "1.25",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      svg.appendChild(path);
      const len = path.getTotalLength();
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = drawn ? "0" : `${len}`;
      if (idx > 0) {
        path.style.transitionDelay = "0.14s";
      }
    });

    for (const y of [yTop, yBot]) {
      svg.appendChild(
        makeEl("path", {
          d: `M ${endX + 4} ${y} L ${endX - 2} ${y - 3.5} L ${endX - 2} ${y + 3.5} Z`,
          class: "arrow-head",
          fill: arrowFill,
        })
      );
    }

    if (drawn) {
      svg.classList.add("is-drawn");
    }
  }

  draw();

  if (!drawn && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          drawn = true;
          svg.classList.add("is-drawn");
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(container);
  } else {
    drawn = true;
    svg.classList.add("is-drawn");
  }

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    ro.observe(intro);
  }
  window.addEventListener("resize", draw, { passive: true });
}

function initScrollReveals() {
  const groups = [
    { selector: ".features-intro", step: 0 },
    { selector: ".feature-card", step: 55 },
    { selector: ".comparison-header", step: 0 },
    { selector: ".compare-stage", step: 60 },
    { selector: "#download-intro", step: 0 },
    { selector: ".download-primary-card, .download-manual-row", step: 60 },
    { selector: ".community-col .section-title", step: 0 },
    { selector: ".community-card", step: 60 },
    { selector: ".faq-intro", step: 0 },
    { selector: ".faq-item", step: 45 },
    { selector: ".cta-banner", step: 0 },
    { selector: ".site-footer .footer-inner", step: 0 },
  ];

  const allTargets = [];
  for (const group of groups) {
    const nodes = document.querySelectorAll(group.selector);
    nodes.forEach((node, index) => {
      node.classList.add("reveal");
      node.style.setProperty("--reveal-delay", `${index * group.step}ms`);
      allTargets.push(node);
    });
  }

  const cleanupReveal = (el) => {
    el.classList.remove("reveal", "is-visible");
    el.style.removeProperty("--reveal-delay");
  };

  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !("IntersectionObserver" in window)
  ) {
    allTargets.forEach(cleanupReveal);
    return;
  }

  const revealElement = (el) => {
    if (!el.classList.contains("reveal") || el.classList.contains("is-visible")) return;
    el.classList.add("is-visible");

    const delayMs = parseFloat(el.style.getPropertyValue("--reveal-delay")) || 0;
    let cleaned = false;
    const done = () => {
      if (cleaned) return;
      cleaned = true;
      el.removeEventListener("transitionend", onEnd);
      window.clearTimeout(fallbackTimer);
      cleanupReveal(el);
    };
    const onEnd = (event) => {
      if (event.target === el && event.propertyName === "opacity") done();
    };
    const fallbackTimer = window.setTimeout(done, delayMs + 560);
    el.addEventListener("transitionend", onEnd);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          revealElement(entry.target);
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
  );

  for (const el of allTargets) {
    observer.observe(el);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initSmoothScroll();
  initComparison();
  initFaq();
  initSpotlightCards();
  initActionToasts();
  initScrollReveals();

  initOrthogonalArrows("features-arrows", "features-grid", "features-intro", (el) => {
    const cards = el.querySelectorAll(".feature-card");
    return cards.length >= 3 ? [cards[0], cards[2]] : [];
  });
  initOrthogonalArrows("download-arrows", "download-cards", "download-intro", (el) => {
    const primary = el.querySelector(".download-primary-card");
    const manual = el.querySelector(".download-manual-row");
    return primary && manual ? [primary, manual] : [];
  });
});
