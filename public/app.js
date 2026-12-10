(() => {
  'use strict';

  // Estado global de la app
  const state = {
    mode: 'tramites', // 'tramites' | 'curriculos'
    modelsReady: false,
    modeloTramites: null,
    modeloCurriculos: null,
    municipalData: null,
    aiState: 'normal', // 'normal' | 'urgent' | 'critical'
    lastLatencyMs: 0,
    lastProbs: [0.1, 0.8, 0.1],
    lastWinningIndex: 1,
    pulseStrength: 0.6,
    activeTicketId: null,
    activeCasId: null,
  };

  const STATE_COLORS = {
    normal: { r: 16, g: 185, b: 129, hex: '#10b981' },
    urgent: { r: 245, g: 158, b: 11, hex: '#f59e0b' },
    critical: { r: 244, g: 63, b: 94, hex: '#f43f5e' },
  };

  const PRESETS = {
    tramites: [
      {
        name: 'Copia Certificada / Consulta Simple',
        tag: 'Regular',
        tagClass: 'tag-emerald',
        values: [2, 3, 1, 100],
      },
      {
        name: 'Licencia de Funcionamiento Comercial por Vencer',
        tag: 'Urgente',
        tagClass: 'tag-amber',
        values: [6, 14, 12, 90],
      },
      {
        name: 'Inspección Defensa Civil / Riesgo Estructural Vecinal',
        tag: 'Crítico',
        tagClass: 'tag-crimson',
        values: [10, 24, 85, 95],
      },
    ],
    curriculos: [
      {
        name: 'Especialista Senior SIAF / Gestión Pública',
        tag: 'Apto ~99%',
        tagClass: 'tag-emerald',
        values: [8, 6, 4, 92],
      },
      {
        name: 'Analista Administrativo Municipal',
        tag: 'Apto',
        tagClass: 'tag-emerald',
        values: [4, 2.5, 3, 74],
      },
      {
        name: 'Postulante sin Experiencia Estatal Mínima',
        tag: 'No Apto',
        tagClass: 'tag-crimson',
        values: [1.5, 0, 1, 45],
      },
    ],
  };

  const DEGREE_LABELS = {
    1: '1 · Técnico',
    2: '2 · Bachiller',
    3: '3 · Titulado',
    4: '4 · Maestría',
  };

  // Referencias a elementos del DOM
  const dom = {
    tabTramites: document.getElementById('tab-tramites'),
    tabCurriculos: document.getElementById('tab-curriculos'),
    segmentPill: document.getElementById('segment-pill'),
    tfStatusDot: document.getElementById('tf-status-dot'),
    tfStatusText: document.getElementById('tf-status-text'),
    heroCoord: document.getElementById('hero-coord'),
    heroSubcoord: document.getElementById('hero-subcoord'),
    heroTitle: document.getElementById('hero-title'),
    liveTensorValues: document.getElementById('live-tensor-values'),
    controlsTitle: document.getElementById('controls-title'),
    presetsContainer: document.getElementById('presets-container'),
    controlsTramites: document.getElementById('controls-tramites'),
    controlsCurriculos: document.getElementById('controls-curriculos'),

    // Sliders Trámites
    tImpacto: document.getElementById('t-impacto'),
    tDias: document.getElementById('t-dias'),
    tCiudadanos: document.getElementById('t-ciudadanos'),
    tRequisitos: document.getElementById('t-requisitos'),
    valTImpacto: document.getElementById('val-t-impacto'),
    valTDias: document.getElementById('val-t-dias'),
    valTCiudadanos: document.getElementById('val-t-ciudadanos'),
    valTRequisitos: document.getElementById('val-t-requisitos'),

    // Sliders Currículos
    cExpGeneral: document.getElementById('c-exp-general'),
    cExpPublico: document.getElementById('c-exp-publico'),
    cGrado: document.getElementById('c-grado'),
    cPuntaje: document.getElementById('c-puntaje'),
    valCExpGeneral: document.getElementById('val-c-exp-general'),
    valCExpPublico: document.getElementById('val-c-exp-publico'),
    valCGrado: document.getElementById('val-c-grado'),
    valCPuntaje: document.getElementById('val-c-puntaje'),
    degreeBtns: document.querySelectorAll('.degree-btn'),

    // Veredicto
    verdictKicker: document.getElementById('verdict-kicker'),
    verdictHeadline: document.getElementById('verdict-headline'),
    confidenceLabel: document.getElementById('confidence-label'),
    confidenceValue: document.getElementById('confidence-value'),
    probBarsTramites: document.getElementById('prob-bars-tramites'),
    probBarsCurriculos: document.getElementById('prob-bars-curriculos'),
    prob0: document.getElementById('prob-0'),
    prob1: document.getElementById('prob-1'),
    prob2: document.getElementById('prob-2'),
    bar0: document.getElementById('bar-0'),
    bar1: document.getElementById('bar-1'),
    bar2: document.getElementById('bar-2'),
    probCas: document.getElementById('prob-cas'),
    barCas: document.getElementById('bar-cas'),
    casGapNote: document.getElementById('cas-gap-note'),

    // Red neuronal
    nnTopologyLabel: document.getElementById('nn-topology-label'),
    nnLatencyChip: document.getElementById('nn-latency-chip'),
    nnCanvas: document.getElementById('nn-canvas'),

    // Alerta Ciudadana & CAS Audit
    citizenAlertPanel: document.getElementById('citizen-alert-panel'),
    casAuditPanel: document.getElementById('cas-audit-panel'),
    ticketId: document.getElementById('ticket-id'),
    ticketCitizen: document.getElementById('ticket-citizen'),
    ticketChannel: document.getElementById('ticket-channel'),
    ticketSla: document.getElementById('ticket-sla'),
    ticketArea: document.getElementById('ticket-area'),
    btnEmitAlert: document.getElementById('btn-emit-alert'),
    alertFeed: document.getElementById('alert-feed'),
    casTicketId: document.getElementById('cas-ticket-id'),
    casStatusText: document.getElementById('cas-status-text'),
    casObservation: document.getElementById('cas-observation'),
    btnLogCas: document.getElementById('btn-log-cas'),
    casFeed: document.getElementById('cas-feed'),

    // Transparencia
    transparencyKicker: document.getElementById('transparency-kicker'),
    transparencyTitle: document.getElementById('transparency-title'),
    apiSourceTag: document.getElementById('api-source-tag'),
    kpiTotal: document.getElementById('kpi-total'),
    kpiTotalSub: document.getElementById('kpi-total-sub'),
    kpiCriticos: document.getElementById('kpi-criticos'),
    kpiAptos: document.getElementById('kpi-aptos'),
    tableTitle: document.getElementById('table-title'),
    auditThead: document.getElementById('audit-thead'),
    auditTbody: document.getElementById('audit-tbody'),
  };

  // Sonido sutil con Web Audio API al emitir alertas o actas
  function playSubtleChime(type = 'normal') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const freq = type === 'critical' ? 660 : type === 'urgent' ? 540 : 480;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, ctx.currentTime + 0.14);

      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (_) {
      // Ignorar si el navegador bloquea audio automático
    }
  }

  // Fondo animado con ondas y malla de nodos reactiva al cursor
  function initBackgroundCanvas() {
    const canvas = document.getElementById('bg-canvas');
    const ctx = canvas.getContext('2d');
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mouse = { x: width * 0.5, y: height * 0.4, tx: width * 0.5, ty: height * 0.4 };
    const currentRGB = { r: 16, g: 185, b: 129 };

    // Malla sutil de nodos topográficos
    const nodes = [];
    const NODE_COUNT = 48;
    for (let i = 0; i < NODE_COUNT; i++) {
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        radius: 1.2 + Math.random() * 1.6,
      });
    }

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    window.addEventListener('mousemove', (e) => {
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
    });

    let tick = 0;
    function render() {
      tick += 0.008;
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;

      // Interpolación suave de color según el estado de la IA
      const target = STATE_COLORS[state.aiState] || STATE_COLORS.normal;
      currentRGB.r += (target.r - currentRGB.r) * 0.05;
      currentRGB.g += (target.g - currentRGB.g) * 0.05;
      currentRGB.b += (target.b - currentRGB.b) * 0.05;

      const r = Math.round(currentRGB.r);
      const g = Math.round(currentRGB.g);
      const b = Math.round(currentRGB.b);

      ctx.clearRect(0, 0, width, height);

      // Halo radial sutil que sigue al cursor
      const grad = ctx.createRadialGradient(mouse.x, mouse.y, 10, mouse.x, mouse.y, 440);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.11)`);
      grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.03)`);
      grad.addColorStop(1, 'rgba(6, 8, 11, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Ondas topográficas horizontales fluidas
      ctx.lineWidth = 1;
      for (let w = 0; w < 5; w++) {
        ctx.beginPath();
        const baseY = height * (0.22 + w * 0.15);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.065 - w * 0.008})`;
        for (let x = 0; x <= width; x += 24) {
          const distMouse = Math.hypot(x - mouse.x, baseY - mouse.y);
          const mouseInfluence = Math.max(0, 1 - distMouse / 340) * 28;
          const y =
            baseY +
            Math.sin(x * 0.004 + tick + w * 0.9) * 22 +
            Math.cos(x * 0.009 - tick * 0.7) * 10 -
            mouseInfluence;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Actualizar y dibujar malla de nodos
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        const dm = Math.hypot(n.x - mouse.x, n.y - mouse.y);
        if (dm < 180) {
          n.x += ((n.x - mouse.x) / (dm || 1)) * 0.35;
          n.y += ((n.y - mouse.y) / (dm || 1)) * 0.35;
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.35)`;
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const d = Math.hypot(n.x - m.x, n.y - m.y);
          if (d < 135) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(1 - d / 135) * 0.12})`;
            ctx.stroke();
          }
        }
      }

      requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
  }

  // Gráfico en tiempo real de la topología de la red neuronal
  function initNeuralVisualizer() {
    const canvas = dom.nnCanvas;
    const ctx = canvas.getContext('2d');
    const pulses = [];

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    function spawnPulse() {
      const layerSizes = state.mode === 'tramites' ? [4, 32, 16, 3] : [4, 32, 16, 1];
      const l = Math.floor(Math.random() * (layerSizes.length - 1));
      const fromIdx = Math.floor(Math.random() * layerSizes[l]);
      const toIdx =
        l === layerSizes.length - 2
          ? state.lastWinningIndex
          : Math.floor(Math.random() * layerSizes[l + 1]);
      pulses.push({ l, fromIdx, toIdx, progress: 0, speed: 0.028 + Math.random() * 0.025 });
    }

    window.triggerNetworkPulse = (intensity = 1) => {
      const count = Math.min(18, Math.round(6 * intensity + 4));
      for (let i = 0; i < count; i++) spawnPulse();
    };

    function draw() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const isTramites = state.mode === 'tramites';
      // Topología: 4 -> 32 -> 16 -> 3 (o 1)
      const layers = isTramites ? [4, 32, 16, 3] : [4, 32, 16, 1];
      const layerTitles = isTramites
        ? ['INPUT [4]', 'RELU [32]', 'RELU [16]', 'SOFTMAX [3]']
        : ['INPUT [4]', 'RELU [32]', 'RELU [16]', 'SIGMOID [1]'];

      const padX = 56;
      const padYTop = 26;
      const padYBottom = 22;
      const usableW = w - padX * 2;
      const usableH = h - padYTop - padYBottom;

      const coords = layers.map((count, lIdx) => {
        const x = padX + (usableW * lIdx) / (layers.length - 1);
        const nodes = [];
        for (let i = 0; i < count; i++) {
          const y =
            count === 1
              ? padYTop + usableH / 2
              : padYTop + (usableH * (i + 0.5)) / count;
          nodes.push({ x, y });
        }
        return nodes;
      });

      const activeColor = STATE_COLORS[state.aiState]?.hex || '#10b981';

      // Sinapsis base filtradas en capas densas para mantener el grafo limpio
      ctx.lineWidth = 0.65;
      for (let l = 0; l < coords.length - 1; l++) {
        const curr = coords[l];
        const next = coords[l + 1];
        for (let i = 0; i < curr.length; i++) {
          for (let j = 0; j < next.length; j++) {
            // Saltar algunas conexiones en capas densas para no saturar el canvas
            if (curr.length >= 16 && (i + j) % 3 !== 0) continue;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
            ctx.beginPath();
            ctx.moveTo(curr[i].x, curr[i].y);
            ctx.lineTo(next[j].x, next[j].y);
            ctx.stroke();
          }
        }
      }

      // Pulsos luminosos viajando por las sinapsis
      if (Math.random() < 0.14 + state.pulseStrength * 0.15) {
        spawnPulse();
      }
      for (let p = pulses.length - 1; p >= 0; p--) {
        const pulse = pulses[p];
        pulse.progress += pulse.speed;
        if (pulse.progress >= 1 || !coords[pulse.l] || !coords[pulse.l + 1]) {
          pulses.splice(p, 1);
          continue;
        }
        const a = coords[pulse.l][pulse.fromIdx % coords[pulse.l].length];
        const b = coords[pulse.l + 1][pulse.toIdx % coords[pulse.l + 1].length];
        const px = a.x + (b.x - a.x) * pulse.progress;
        const py = a.y + (b.y - a.y) * pulse.progress;

        ctx.strokeStyle = activeColor;
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.globalAlpha = 0.95;
        ctx.fillStyle = activeColor;
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Dibujar nodos por capa
      const inputVals = getActiveInputArray();
      const inputMaxes = isTramites ? [10, 30, 100, 100] : [20, 12, 4, 100];

      coords.forEach((layerNodes, lIdx) => {
        layerNodes.forEach((node, nIdx) => {
          let radius = layerNodes.length > 16 ? 2.1 : layerNodes.length > 4 ? 2.8 : 5.2;
          let fill = 'rgba(244, 246, 249, 0.28)';
          let stroke = 'rgba(255, 255, 255, 0.2)';

          if (lIdx === 0) {
            const norm = Math.min(1, Math.max(0.15, inputVals[nIdx] / inputMaxes[nIdx]));
            radius = 4.5 + norm * 2;
            fill = activeColor;
            stroke = '#ffffff';
          } else if (lIdx === coords.length - 1) {
            const isWinner = isTramites ? nIdx === state.lastWinningIndex : true;
            radius = isWinner ? 7.5 : 5;
            if (isWinner) {
              fill = activeColor;
              stroke = '#ffffff';
              // Halo del nodo ganador
              ctx.beginPath();
              ctx.arc(node.x, node.y, 14, 0, Math.PI * 2);
              ctx.fillStyle = activeColor;
              ctx.globalAlpha = 0.18;
              ctx.fill();
              ctx.globalAlpha = 1;
            }
          }

          ctx.beginPath();
          ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = stroke;
          ctx.stroke();
        });

        // Etiquetas de capa
        const lx = coords[lIdx][0].x;
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(154, 165, 181, 0.78)';
        ctx.textAlign = 'center';
        ctx.fillText(layerTitles[lIdx], lx, h - 6);
      });

      // Etiquetas de salida derecha
      const outNodes = coords[coords.length - 1];
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      if (isTramites) {
        const labels = ['Regular', 'Urgente', 'Crítico'];
        outNodes.forEach((n, idx) => {
          ctx.fillStyle = idx === state.lastWinningIndex ? '#f4f6f9' : 'rgba(154, 165, 181, 0.65)';
          ctx.fillText(labels[idx], n.x + 12, n.y + 3);
        });
      } else {
        ctx.fillStyle = '#f4f6f9';
        ctx.fillText('CAS', outNodes[0].x + 12, outNodes[0].y + 3);
      }

      requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
  }

  // Lectura de sliders y predicción con TensorFlow.js
  function getActiveInputArray() {
    if (state.mode === 'tramites') {
      return [
        parseFloat(dom.tImpacto.value),
        parseFloat(dom.tDias.value),
        parseFloat(dom.tCiudadanos.value),
        parseFloat(dom.tRequisitos.value),
      ];
    }
    return [
      parseFloat(dom.cExpGeneral.value),
      parseFloat(dom.cExpPublico.value),
      parseFloat(dom.cGrado.value),
      parseFloat(dom.cPuntaje.value),
    ];
  }

  function syncSliderLabels() {
    dom.valTImpacto.textContent = `${dom.tImpacto.value} / 10`;
    dom.valTDias.textContent = `${dom.tDias.value} días`;
    dom.valTCiudadanos.textContent = `${dom.tCiudadanos.value} ciud.`;
    dom.valTRequisitos.textContent = `${dom.tRequisitos.value}%`;

    dom.valCExpGeneral.textContent = `${Number(dom.cExpGeneral.value).toFixed(1)} años`;
    dom.valCExpPublico.textContent = `${Number(dom.cExpPublico.value).toFixed(1)} años`;
    const gVal = parseInt(dom.cGrado.value, 10);
    dom.valCGrado.textContent = DEGREE_LABELS[gVal] || String(gVal);
    dom.valCPuntaje.textContent = `${dom.cPuntaje.value} pts`;

    dom.degreeBtns.forEach((btn) => {
      btn.classList.toggle('active', parseInt(btn.dataset.level, 10) === gVal);
    });

    const arr = getActiveInputArray();
    dom.liveTensorValues.textContent = `[ ${arr.join(', ')} ]`;
  }

  function setAIState(newState) {
    state.aiState = newState;
    document.body.setAttribute('data-state', newState);
  }

  async function runInference() {
    syncSliderLabels();
    if (!state.modelsReady) return;

    const inputArr = getActiveInputArray();
    const t0 = performance.now();

    if (state.mode === 'tramites') {
      const probs = tf.tidy(() => {
        const tensor = tf.tensor2d([inputArr], [1, 4], 'float32');
        const pred = state.modeloTramites.predict(tensor);
        return Array.from(pred.dataSync());
      });

      const latency = performance.now() - t0;
      state.lastLatencyMs = latency;
      state.lastProbs = probs;

      let winIdx = 0;
      if (probs[1] > probs[winIdx]) winIdx = 1;
      if (probs[2] > probs[winIdx]) winIdx = 2;
      state.lastWinningIndex = winIdx;
      state.pulseStrength = probs[winIdx];

      updateTramitesUI(probs, winIdx, inputArr, latency);
    } else {
      const prob = tf.tidy(() => {
        const tensor = tf.tensor2d([inputArr], [1, 4], 'float32');
        const pred = state.modeloCurriculos.predict(tensor);
        return pred.dataSync()[0];
      });

      const latency = performance.now() - t0;
      state.lastLatencyMs = latency;
      state.lastWinningIndex = 0;
      state.pulseStrength = prob;

      updateCurriculosUI(prob, inputArr, latency);
    }

    dom.nnLatencyChip.textContent = `${state.lastLatencyMs.toFixed(2)} ms`;
    dom.tfStatusText.textContent = `2 Modelos TF.js Activos | Latencia ${state.lastLatencyMs.toFixed(1)}ms`;
    if (window.triggerNetworkPulse) window.triggerNetworkPulse(state.pulseStrength);
  }

  function updateTramitesUI(probs, winIdx, inputArr) {
    const p0 = (probs[0] * 100).toFixed(1);
    const p1 = (probs[1] * 100).toFixed(1);
    const p2 = (probs[2] * 100).toFixed(1);

    dom.prob0.textContent = `${p0}%`;
    dom.prob1.textContent = `${p1}%`;
    dom.prob2.textContent = `${p2}%`;
    dom.bar0.style.width = `${p0}%`;
    dom.bar1.style.width = `${p1}%`;
    dom.bar2.style.width = `${p2}%`;

    const titles = [
      'Trámite Regular / En Plazo Legal',
      'Prioridad Alta / Derivación Preferente',
      'TRÁMITE CRÍTICO / ALERTA INMEDIATA',
    ];
    const states = ['normal', 'urgent', 'critical'];

    setAIState(states[winIdx]);
    dom.verdictKicker.textContent = 'CLASIFICACIÓN MULTICLASE · SOFTMAX [3]';
    dom.verdictHeadline.textContent = titles[winIdx];
    dom.confidenceLabel.textContent = 'CONFIANZA IA';
    dom.confidenceValue.textContent = `${(probs[winIdx] * 100).toFixed(1)}%`;

    // Actualizar ticket LPDP en vivo
    const seed = Math.round(inputArr[0] * 100 + inputArr[1] * 17 + inputArr[2] * 7 + inputArr[3]);
    const suffix = String(1000 + (seed % 8999));
    const ticketCode = state.activeTicketId || `EXP-YAU-2026-${suffix}`;
    const priorityLabels = ['REGULAR', 'PRIORIDAD ALTA', 'CRÍTICA'];
    const stateClass = states[winIdx];

    dom.ticketId.innerHTML = `<span class="ticket-id-row"><span>${ticketCode}</span><span class="sla-pill ${stateClass}">${priorityLabels[winIdx]}</span></span>`;
    dom.ticketCitizen.textContent = `Ciudadano: J*** C****** · DNI ****${suffix}`;

    if (winIdx === 2) {
      dom.ticketChannel.textContent = 'SMS Urgente + Correo + Casilla Electrónica';
      dom.ticketSla.innerHTML = `<span class="sla-pill critical">&lt; 2 Horas · Atención Inmediata</span>`;
      dom.ticketArea.textContent =
        inputArr[0] >= 8
          ? 'Subgerencia de Defensa Civil y Gestión de Riesgos'
          : 'Gerencia Municipal / Despacho de Alcaldía';
    } else if (winIdx === 1) {
      dom.ticketChannel.textContent = 'Casilla Electrónica + SMS Preventivo';
      dom.ticketSla.innerHTML = `<span class="sla-pill urgent">24 Horas Hábiles · Ley N° 27444</span>`;
      dom.ticketArea.textContent = 'Gerencia de Desarrollo Económico y Licencias';
    } else {
      dom.ticketChannel.textContent = 'Casilla Electrónica Municipal';
      dom.ticketSla.innerHTML = `<span class="sla-pill normal">5 Días Hábiles · Flujo Regular</span>`;
      dom.ticketArea.textContent = 'Mesa de Partes & Secretaría General';
    }
  }

  function updateCurriculosUI(prob, inputArr) {
    const pct = (prob * 100).toFixed(1);
    const isApto = prob >= 0.5;

    setAIState(isApto ? 'normal' : 'critical');
    dom.verdictKicker.textContent = 'CLASIFICACIÓN BINARIA · SIGMOID [1]';
    dom.verdictHeadline.textContent = isApto
      ? 'POSTULANTE APTO — PASA A ENTREVISTA CAS'
      : 'NO APTO / PERFIL OBSERVADO';
    dom.confidenceLabel.textContent = 'COMPATIBILIDAD';
    dom.confidenceValue.textContent = `${pct}%`;

    dom.probCas.textContent = `${pct}%`;
    dom.barCas.style.width = `${pct}%`;
    dom.barCas.className = `prob-fill ${isApto ? 'fill-emerald' : 'fill-crimson'}`;

    const gaps = [];
    const reqs = [];
    if (inputArr[1] < 1.5) {
      gaps.push('Exp. pública < 1.5 años');
      reqs.push('al menos 1.5 años en sector público');
    }
    if (inputArr[3] < 65) {
      gaps.push(`SIAF/SIGA: ${inputArr[3]} pts (< 65)`);
      reqs.push(`65 pts en SIAF/SIGA (tiene ${inputArr[3]})`);
    }
    if (inputArr[0] < 2) {
      gaps.push('Exp. general < 2 años');
      reqs.push('2 años de experiencia general');
    }
    if (inputArr[2] < 2) {
      gaps.push('Grado < Bachiller');
      reqs.push('grado mínimo de Bachiller');
    }

    if (isApto) {
      dom.casGapNote.innerHTML = `
        <span class="cas-gap-title">Cumple con los requisitos mínimos del perfil CAS:</span>
        <div class="cas-chips">
          <span class="cas-chip ok">Exp. General: ${inputArr[0]} años</span>
          <span class="cas-chip ok">Sector Público: ${inputArr[1]} años</span>
          <span class="cas-chip ok">SIAF/SIGA: ${inputArr[3]} pts</span>
        </div>
      `;
      dom.casStatusText.innerHTML = `<span class="cas-status-pill ok">Apto · ${pct}% Idoneidad</span>`;
      dom.casObservation.textContent =
        'Habilitado para entrevista personal ante el Comité CAS.';
    } else {
      const chipsHtml =
        gaps.length > 0
          ? gaps.map((g) => `<span class="cas-chip warn">${g}</span>`).join('')
          : '<span class="cas-chip warn">Puntaje ponderado bajo umbral (50%)</span>';

      dom.casGapNote.innerHTML = `
        <span class="cas-gap-title">Requisitos observados:</span>
        <div class="cas-chips">${chipsHtml}</div>
      `;
      dom.casStatusText.innerHTML = `<span class="cas-status-pill warn">Observado · ${pct}% Idoneidad</span>`;
      dom.casObservation.textContent =
        reqs.length > 0
          ? `No cumple: requiere ${reqs.join(', ')}.`
          : 'No alcanza el umbral mínimo requerido (50% de idoneidad).';
    }

    const codeNum = String(100 + (Math.round(inputArr[0] * 13 + inputArr[3] * 3) % 899)).padStart(4, '0');
    dom.casTicketId.textContent = state.activeCasId || `CAS-YAU-2026-${codeNum}`;
  }

  // Cambio de modo y presets rápidos
  function positionSegmentPill() {
    const activeBtn = state.mode === 'tramites' ? dom.tabTramites : dom.tabCurriculos;
    dom.segmentPill.style.width = `${activeBtn.offsetWidth}px`;
    dom.segmentPill.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }

  function renderPresets() {
    const list = PRESETS[state.mode];
    dom.presetsContainer.innerHTML = '';
    list.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.innerHTML = `
        <span class="preset-name">${preset.name}</span>
        <span class="preset-tag ${preset.tagClass}">${preset.tag}</span>
      `;
      btn.addEventListener('click', () => {
        state.activeTicketId = null;
        state.activeCasId = null;
        applyValuesToSliders(preset.values);
        runInference();
      });
      dom.presetsContainer.appendChild(btn);
    });
  }

  function applyValuesToSliders(values) {
    if (state.mode === 'tramites') {
      dom.tImpacto.value = values[0];
      dom.tDias.value = values[1];
      dom.tCiudadanos.value = values[2];
      dom.tRequisitos.value = values[3];
    } else {
      dom.cExpGeneral.value = values[0];
      dom.cExpPublico.value = values[1];
      dom.cGrado.value = values[2];
      dom.cPuntaje.value = values[3];
    }
  }

  function switchMode(newMode) {
    if (state.mode === newMode) return;
    state.mode = newMode;
    state.activeTicketId = null;
    state.activeCasId = null;

    const isTramites = newMode === 'tramites';
    dom.tabTramites.classList.toggle('active', isTramites);
    dom.tabCurriculos.classList.toggle('active', !isTramites);
    dom.tabTramites.setAttribute('aria-selected', String(isTramites));
    dom.tabCurriculos.setAttribute('aria-selected', String(!isTramites));

    dom.controlsTramites.classList.toggle('hidden', !isTramites);
    dom.controlsCurriculos.classList.toggle('hidden', isTramites);

    dom.probBarsTramites.classList.toggle('hidden', !isTramites);
    dom.probBarsCurriculos.classList.toggle('hidden', isTramites);

    dom.citizenAlertPanel.classList.toggle('hidden', !isTramites);
    dom.casAuditPanel.classList.toggle('hidden', isTramites);

    dom.heroCoord.textContent = isTramites
      ? 'MESA DE PARTES DIGITAL'
      : 'OFICINA DE RECURSOS HUMANOS';
    dom.heroSubcoord.textContent = isTramites
      ? 'CONTROL DE PLAZOS TUPA'
      : 'EVALUACIÓN DE PERFILES CAS';
    dom.heroTitle.textContent = isTramites
      ? 'Priorización Inteligente de Expedientes TUPA'
      : 'Evaluación Objetiva de Currículos CAS';
    dom.controlsTitle.textContent = isTramites
      ? 'Variables del Expediente'
      : 'Variables del Postulante CAS';
    dom.nnTopologyLabel.textContent = isTramites
      ? '4 Entradas → 32 ReLU → 16 ReLU → 3 Softmax'
      : '4 Entradas → 32 ReLU → 16 ReLU → 1 Sigmoid';
    dom.transparencyKicker.textContent = isTramites
      ? 'PORTAL DE TRANSPARENCIA · GOB.PE'
      : 'PORTAL DE TRANSPARENCIA · CONVOCATORIAS CAS';
    dom.transparencyTitle.textContent = isTramites
      ? 'Registro Público de Expedientes TUPA'
      : 'Registro Público de Postulaciones CAS';

    positionSegmentPill();
    renderPresets();
    renderTransparencyTable();
    runInference();
  }

  // Feed de alertas y actas emitidas
  function appendFeedItem(feedEl, title, meta) {
    const empty = feedEl.querySelector('.feed-empty');
    if (empty) empty.remove();

    const item = document.createElement('div');
    item.className = 'feed-item';
    item.innerHTML = `
      <span>${title}</span>
      <span class="feed-item-meta">${meta}</span>
    `;
    feedEl.prepend(item);
  }

  // Carga de estadísticas y muestras desde /api/municipal-data
  async function loadMunicipalData() {
    try {
      const res = await fetch('/api/municipal-data');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.municipalData = data;

      const s = data.estadisticas;
      dom.apiSourceTag.textContent = `GET /api/municipal-data · ${s.totalExpedientesAnalizados.toLocaleString()} REGISTROS`;
      dom.kpiTotal.textContent = s.totalExpedientesAnalizados.toLocaleString();
      dom.kpiTotalSub.textContent = `${s.totalTramites.toLocaleString()} TUPA + ${s.totalCurriculos.toLocaleString()} CAS`;
      dom.kpiCriticos.textContent = `${s.porcentajeTramitesCriticos}%`;
      dom.kpiAptos.textContent = `${s.tasaPostulantesAptos}%`;

      renderTransparencyTable();
    } catch (err) {
      console.error('Error cargando datos municipales:', err);
      dom.apiSourceTag.textContent = 'ERROR AL CONECTAR CON /api/municipal-data';
    }
  }

  function renderTransparencyTable() {
    if (!state.municipalData) return;
    const isTramites = state.mode === 'tramites';

    if (isTramites) {
      dom.tableTitle.textContent = 'Muestra Auditable: Trámites TUPA (muniyau_tramites_gobpe.csv)';
      dom.auditThead.innerHTML = `
        <tr>
          <th>Expediente</th>
          <th>Impacto TUPA</th>
          <th>Días Espera</th>
          <th>Ciudadanos</th>
          <th>Validación</th>
          <th>Clase CSV</th>
        </tr>
      `;
      const rows = state.municipalData.muestras.tramites;
      const classNames = ['Regular', 'Urgente', 'Crítico'];
      dom.auditTbody.innerHTML = '';

      rows.forEach((r) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td class="mono-cell">${r.codigo_expediente}</td>
          <td class="mono-cell">${r.nivel_impacto_tupa} / 10</td>
          <td class="mono-cell">${r.dias_habiles_espera} d</td>
          <td class="mono-cell">${r.ciudadanos_afectados}</td>
          <td class="mono-cell">${r.requisitos_validados_pct}%</td>
          <td><span class="badge-status badge-${r.prioridad_clase}">${classNames[r.prioridad_clase]}</span></td>
        `;
        tr.addEventListener('click', () => {
          state.activeTicketId = r.codigo_expediente;
          applyValuesToSliders([
            r.nivel_impacto_tupa,
            r.dias_habiles_espera,
            Math.min(100, r.ciudadanos_afectados),
            Math.round(r.requisitos_validados_pct),
          ]);
          runInference();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        dom.auditTbody.appendChild(tr);
      });
    } else {
      dom.tableTitle.textContent = 'Muestra Auditable: Postulantes CAS (muniyau_curriculos_cas.csv)';
      dom.auditThead.innerHTML = `
        <tr>
          <th>Postulante</th>
          <th>Exp. General</th>
          <th>Exp. Pública</th>
          <th>Grado</th>
          <th>Puntaje SIAF/SIGA</th>
          <th>Resultado CSV</th>
        </tr>
      `;
      const rows = state.municipalData.muestras.curriculos;
      dom.auditTbody.innerHTML = '';

      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const badgeClass = r.resultado_apto === 1 ? 'badge-0' : 'badge-2';
        const badgeText = r.resultado_apto === 1 ? 'Apto' : 'No Apto';
        tr.innerHTML = `
          <td class="mono-cell">${r.codigo_postulante}</td>
          <td class="mono-cell">${r.experiencia_general_anios} años</td>
          <td class="mono-cell">${r.experiencia_sector_publico} años</td>
          <td class="mono-cell">${DEGREE_LABELS[r.grado_academico_nivel] || r.grado_academico_nivel}</td>
          <td class="mono-cell">${r.puntaje_requisitos_cas} pts</td>
          <td><span class="badge-status ${badgeClass}">${badgeText}</span></td>
        `;
        tr.addEventListener('click', () => {
          state.activeCasId = r.codigo_postulante;
          applyValuesToSliders([
            r.experiencia_general_anios,
            r.experiencia_sector_publico,
            r.grado_academico_nivel,
            Math.round(r.puntaje_requisitos_cas),
          ]);
          runInference();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        dom.auditTbody.appendChild(tr);
      });
    }
  }

  // Inicialización y eventos
  function bindEvents() {
    dom.tabTramites.addEventListener('click', () => switchMode('tramites'));
    dom.tabCurriculos.addEventListener('click', () => switchMode('curriculos'));
    window.addEventListener('resize', positionSegmentPill);

    [dom.tImpacto, dom.tDias, dom.tCiudadanos, dom.tRequisitos].forEach((el) => {
      el.addEventListener('input', () => {
        state.activeTicketId = null;
        runInference();
      });
    });

    [dom.cExpGeneral, dom.cExpPublico, dom.cGrado, dom.cPuntaje].forEach((el) => {
      el.addEventListener('input', () => {
        state.activeCasId = null;
        runInference();
      });
    });

    dom.degreeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCasId = null;
        dom.cGrado.value = btn.dataset.level;
        runInference();
      });
    });

    dom.btnEmitAlert.addEventListener('click', () => {
      const now = new Date().toLocaleTimeString('es-PE', { hour12: false });
      const ticket = dom.ticketId.textContent;
      const area = dom.ticketArea.textContent;
      playSubtleChime(state.aiState);
      appendFeedItem(
        dom.alertFeed,
        `<strong>${ticket}</strong> despachado a ${area}`,
        `${now} · LPDP OK`
      );
    });

    dom.btnLogCas.addEventListener('click', () => {
      const now = new Date().toLocaleTimeString('es-PE', { hour12: false });
      const code = dom.casTicketId.textContent;
      const status = dom.casStatusText.textContent;
      playSubtleChime(state.aiState);
      appendFeedItem(
        dom.casFeed,
        `<strong>${code}</strong> · ${status}`,
        `${now} · ACTA CAS`
      );
    });
  }

  async function init() {
    initBackgroundCanvas();
    initNeuralVisualizer();
    bindEvents();
    renderPresets();
    positionSegmentPill();
    syncSliderLabels();

    // Cargar datos abiertos municipales y ambos modelos TF.js en paralelo
    loadMunicipalData();

    try {
      const [modeloTramites, modeloCurriculos] = await Promise.all([
        tf.loadLayersModel('/model/tramites/model.json'),
        tf.loadLayersModel('/model/curriculos/model.json'),
      ]);

      state.modeloTramites = modeloTramites;
      state.modeloCurriculos = modeloCurriculos;
      state.modelsReady = true;

      dom.tfStatusDot.classList.add('ready');
      dom.tfStatusText.textContent = '2 Modelos TF.js Activos | Latencia < 2ms';

      runInference();
    } catch (err) {
      console.error('Error cargando modelos TensorFlow.js:', err);
      dom.tfStatusText.textContent = 'Error cargando modelos TF.js';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
