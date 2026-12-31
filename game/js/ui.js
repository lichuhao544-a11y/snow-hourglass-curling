// All display values come from the current end, including the projected score.
class HourglassHudController {
  constructor(config, callbacks) {
    this.config = config;
    this.callbacks = callbacks || {};
    this.toastTimer = 0;

    this.el = {
      hudRoot: document.getElementById('hud-root'),
      introOverlay: document.getElementById('intro-overlay'),
      introCaption: document.getElementById('intro-caption'),
      glassFlash: document.getElementById('glass-flash'),
      skipIntroBtn: document.getElementById('btn-skip-intro'),

      levelName: document.getElementById('hud-level-name'),
      levelTag: document.getElementById('hud-level-tag'),
      endBadge: document.getElementById('hud-end-badge'),
      hammerBadge: document.getElementById('hud-hammer-badge'),
      rulePill: document.getElementById('hud-rule-pill'),
      scoreBlue: document.getElementById('score-blue'),
      scoreRed: document.getElementById('score-red'),
      stonesBlue: document.getElementById('stones-blue'),
      stonesRed: document.getElementById('stones-red'),
      stonesBlueLabel: document.getElementById('stones-blue-label'),
      stonesRedLabel: document.getElementById('stones-red-label'),
      turnBanner: document.getElementById('hud-turn-banner'),
      coverCallouts: document.getElementById('cover-callouts'),
      calloutSvg: document.getElementById('callout-svg'),
      calloutLineSink: document.getElementById('callout-line-sink'),
      calloutDotSink: document.getElementById('callout-dot-sink'),
      calloutTagSink: document.getElementById('callout-tag-sink'),
      calloutLineSnow: document.getElementById('callout-line-snow'),
      calloutDotSnow: document.getElementById('callout-dot-snow'),
      calloutTagSnow: document.getElementById('callout-tag-snow'),

      snowFill: document.getElementById('snow-bar-fill'),
      snowPct: document.getElementById('snow-pct'),
      snowStatus: document.getElementById('snow-status'),
      lastPairFlag: document.getElementById('last-pair-flag'),
      perfMini: document.getElementById('perf-mini'),

      btnView: document.getElementById('btn-view'),
      btnBracket: document.getElementById('btn-bracket'),
      btnSettings: document.getElementById('btn-settings'),
      btnMute: document.getElementById('btn-mute'),

      controlBar: document.getElementById('control-bar'),
      presetRow: document.getElementById('preset-row'),
      sliderAngle: document.getElementById('slider-angle'),
      sliderSpeed: document.getElementById('slider-speed'),
      sliderSpin: document.getElementById('slider-spin'),
      valAngle: document.getElementById('val-angle'),
      valSpeed: document.getElementById('val-speed'),
      valSpin: document.getElementById('val-spin'),
      btnPrimaryAction: document.getElementById('btn-primary-action'),
      sweepBarWrap: document.getElementById('sweep-energy-wrap'),
      sweepBarFill: document.getElementById('sweep-energy-fill'),

      toast: document.getElementById('event-toast'),

      modalSettings: document.getElementById('modal-settings'),
      modalSettle: document.getElementById('modal-settle'),
      modalBracket: document.getElementById('modal-bracket'),
      settleContent: document.getElementById('settle-content'),
      bracketContent: document.getElementById('bracket-content'),
      selectRuleMode: document.getElementById('select-rule-mode'),
      selectLevel: document.getElementById('select-level'),
      selectSkip: document.getElementById('select-skip'),
      settingsPerfDetail: document.getElementById('settings-perf-detail'),
    };

    this.buildPresetButtons();
    this.populateSettingsOptions();
    this.bindEvents();
  }

  buildPresetButtons() {
    if (!this.el.presetRow) return;
    this.el.presetRow.innerHTML = '';
    this.config.SHOT_PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.presetId = p.id;
      btn.title = p.desc;
      btn.innerHTML = `<span class="k">${p.hotkey}</span><span class="n">${p.name}</span>`;
      btn.addEventListener('click', () => {
        if (this.callbacks.onSelectPreset) this.callbacks.onSelectPreset(p.id);
      });
      this.el.presetRow.appendChild(btn);
    });
  }

  populateSettingsOptions() {
    if (this.el.selectLevel) {
      this.el.selectLevel.innerHTML = this.config.LEVELS.map(
        (lv) => `<option value="${lv.index}">${lv.index + 1}. ${lv.name}</option>`,
      ).join('');
    }
    if (this.el.selectSkip) {
      this.el.selectSkip.innerHTML = this.config.AI_SKIPS.map(
        (sk, idx) => `<option value="${idx}">Lv.${sk.tier} ${sk.title} (${sk.name})</option>`,
      ).join('');
    }
  }

  bindEvents() {
    if (this.el.skipIntroBtn) {
      this.el.skipIntroBtn.addEventListener('click', () => {
        if (this.callbacks.onSkipIntro) this.callbacks.onSkipIntro();
      });
    }
    if (this.el.btnView) {
      this.el.btnView.addEventListener('click', () => {
        if (this.callbacks.onCycleCamera) this.callbacks.onCycleCamera();
      });
    }
    if (this.el.btnBracket) {
      this.el.btnBracket.addEventListener('click', () => this.toggleModal('bracket'));
    }
    if (this.el.btnSettings) {
      this.el.btnSettings.addEventListener('click', this.callbacks.onOpenSettings);
    }
    if (this.el.btnMute) {
      this.el.btnMute.addEventListener('click', () => {
        if (this.callbacks.onToggleMute) this.callbacks.onToggleMute();
      });
    }

    if (this.el.sliderAngle) {
      this.el.sliderAngle.addEventListener('input', () => {
        if (this.callbacks.onSliderAim) {
          this.callbacks.onSliderAim({ angle: Number(this.el.sliderAngle.value) });
        }
      });
    }
    if (this.el.sliderSpeed) {
      this.el.sliderSpeed.addEventListener('input', () => {
        if (this.callbacks.onSliderAim) {
          this.callbacks.onSliderAim({ speed: Number(this.el.sliderSpeed.value) });
        }
      });
    }
    if (this.el.sliderSpin) {
      this.el.sliderSpin.addEventListener('input', () => {
        if (this.callbacks.onSliderAim) {
          this.callbacks.onSliderAim({ spin: Number(this.el.sliderSpin.value) });
        }
      });
    }

    if (this.el.btnPrimaryAction) {
      this.el.btnPrimaryAction.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const mode = this.el.btnPrimaryAction.dataset.mode;
        if (mode === 'sweep' && this.callbacks.onUiSweep) {
          this.callbacks.onUiSweep(true);
        }
      });
      const releaseSweep = () => {
        if (this.callbacks.onUiSweep) this.callbacks.onUiSweep(false);
      };
      this.el.btnPrimaryAction.addEventListener('pointerup', releaseSweep);
      this.el.btnPrimaryAction.addEventListener('pointerleave', releaseSweep);
      this.el.btnPrimaryAction.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = this.el.btnPrimaryAction.dataset.mode;
        if (mode === 'launch' && this.callbacks.onLaunchButton) {
          this.callbacks.onLaunchButton();
        }
      });
    }

    document.getElementById('hud-root').addEventListener('pointerup',ev=>{
      if(ev.target.matches('input[type=range]'))ev.target.blur();
    });
    const btnCloseSettings = document.getElementById('btn-close-settings');
    if (btnCloseSettings) btnCloseSettings.addEventListener('click', () => this.closeModals());
    const btnCloseBracket = document.getElementById('btn-close-bracket');
    if (btnCloseBracket) btnCloseBracket.addEventListener('click', () => this.closeModals());

    const btnApplySettings = document.getElementById('btn-apply-settings');
    if (btnApplySettings) {
      btnApplySettings.addEventListener('click', () => {
        if (this.callbacks.onApplySettings) {
          this.callbacks.onApplySettings({
            ruleMode: this.el.selectRuleMode.value,
            levelIndex: Number(this.el.selectLevel.value),
            skipIndex: Number(this.el.selectSkip.value),
          });
        }
        this.closeModals();
      });
    }

    const btnReplayIntro = document.getElementById('btn-replay-intro');
    if (btnReplayIntro) {
      btnReplayIntro.addEventListener('click', () => {
        this.closeModals();
        if (this.callbacks.onReplayIntro) this.callbacks.onReplayIntro();
      });
    }
  }

  updateIntroVisuals(inIntro, stage, glassFogFlash) {
    if (this.el.glassFlash) {
      this.el.glassFlash.style.opacity = String(Math.max(0, Math.min(0.88, glassFogFlash || 0)));
    }
    if (this.el.introOverlay) {
      this.el.introOverlay.classList.toggle('hidden', !inIntro);
    }
    if (this.el.hudRoot) {

      const showHud = !inIntro || stage >= 4;
      this.el.hudRoot.classList.toggle('hud-hidden', !showHud);
    }
    if (inIntro && this.el.introCaption) {
      const captions = {
        1: 'Snow falls beyond the hearth.',
        2: 'Inside the glass, a village waits.',
        3: 'Follow the snow to the ice.',
        4: 'You play blue. Aim for the center.',
      };
      this.el.introCaption.textContent = captions[stage] || '';
    }
  }

  renderHudState(state) {
    // Keep DOM work proportional to displayed changes.
    const key=[state.levelIndex,state.currentEnd,state.totalEnds,state.hammer,state.ruleMode,
      state.lockedTeam,state.liveScoreBlue,state.liveScoreRed,state.stonesLeftBlue,state.stonesLeftRed,
      Math.round(state.snowLevel*100),state.chimeSurge,state.lastPairActive,
      state.currentTurn,state.phase,state.aiSkipName,state.lastAiTactic,
      state.hideControls,state.sweeping,Math.round(state.sweepEnergyRatio*100),state.muted].join('|');
    if(this.lastHudKey===key)return;
    this.lastHudKey=key;
    const lv = this.config.LEVELS[state.levelIndex] || this.config.LEVELS[0];
    if (this.el.levelName) this.el.levelName.textContent = `WORLD ${lv.index + 1}/8 · ${lv.shortName.toUpperCase()}`;
    if(this.el.levelTag){
      const hints=['','Blue patches run fast','Deep drifts, fast center','Wind → Aim a little left','Fast left, slow right',`Curl +${Math.round((lv.physics.curlScale-1)*100)}%`,`Gold ring · Snow loss ×${lv.physics.chimeDrainMult}`,'Fast ice · Use less power'];
      this.el.levelTag.textContent=hints[lv.index];
    }
    if (this.el.endBadge) this.el.endBadge.textContent = `END ${String(state.currentEnd).padStart(2,"0")} / ${String(state.totalEnds).padStart(2,"0")}`;

    if (this.el.hammerBadge) {
      const isBlue = state.hammer === 'player';
      this.el.hammerBadge.textContent = isBlue ? 'HAMMER · BLUE' : 'HAMMER · RED';
      this.el.hammerBadge.className = `badge hammer ${isBlue ? 'blue' : 'red'}`;
    }

    if (this.el.rulePill) {
      this.el.rulePill.textContent = state.lockedTeam
        ? (state.lockedTeam==='player'?'BLUE':'RED')+' LOCKED' : 'CLOSEST SCORES';
    }

    if (this.el.scoreBlue) this.el.scoreBlue.textContent = String(state.liveScoreBlue);
    if (this.el.scoreRed) this.el.scoreRed.textContent = String(state.liveScoreRed);

    this.renderStoneDots(this.el.stonesBlue, state.stonesLeftBlue, 'blue');
    this.renderStoneDots(this.el.stonesRed, state.stonesLeftRed, 'red');
    if (this.el.stonesBlueLabel) this.el.stonesBlueLabel.textContent = `${state.stonesLeftBlue} STONES LEFT`;
    if (this.el.stonesRedLabel) this.el.stonesRedLabel.textContent = `${state.stonesLeftRed} STONES LEFT`;

    const pct = Math.max(0, Math.min(100, Math.round((state.snowLevel ?? 1) * 100)));
    if (this.el.snowFill) {
      this.el.snowFill.style.width = `${pct}%`;
      this.el.snowFill.classList.toggle('low', pct <= 22);
      this.el.snowFill.classList.toggle('surge', Boolean(state.chimeSurge));
    }
    if (this.el.snowPct) this.el.snowPct.textContent = `${pct}%`;
    if (this.el.snowStatus) {
      if (state.lastPairActive) {
        this.el.snowStatus.textContent = ['flip','settle'].includes(state.phase) ? 'END COMPLETE' : 'LAST PAIR · FINAL THROW';
      } else if (state.chimeSurge) {
        this.el.snowStatus.textContent = 'CHIME · FASTER SNOW LOSS';
      } else if (pct <= 35) {
        this.el.snowStatus.textContent = 'FAST ICE · LOW SNOW';
      } else {
        this.el.snowStatus.textContent = pct>75 ? 'FRESH SNOW · SLOW ICE' : 'ICE GETTING FASTER';
      }
    }
    if (this.el.lastPairFlag) {
      this.el.lastPairFlag.classList.toggle('hidden', !state.lastPairActive);
    }

    if (this.el.turnBanner) {
      let text = '';
      if (state.phase === 'player-aim') {
        text = 'A/D Aim   ·   W/S Weight   ·   Q/E Curl   ·   Space Launch';
      } else if (state.phase === 'sliding-player') {
        text = 'Hold Space or left mouse to sweep';
      } else if (state.phase === 'ai-think' || state.phase === 'sliding-ai') {
        text = `Red (${state.aiSkipName}) ${state.phase==='sliding-ai' && state.lastAiTactic ? `· ${state.lastAiTactic.toUpperCase()}` : 'is lining up a shot'}`;
      } else if (state.phase === 'flip') {
        text = 'Turning the hourglass…';
      }
      this.el.turnBanner.textContent = text;
    }

    if (this.el.controlBar) {
      const showBar = !state.hideControls && (state.phase === 'player-aim' || state.phase === 'sliding-player');
      this.el.controlBar.classList.toggle('hidden', !showBar);
    }

    if (this.el.btnPrimaryAction) {
      if (state.phase === 'sliding-player') {
        this.el.btnPrimaryAction.dataset.mode = 'sweep';
        this.el.btnPrimaryAction.textContent = state.sweeping ? 'SWEEPING' : 'HOLD TO SWEEP';
        this.el.btnPrimaryAction.className = `primary-btn sweep ${state.sweeping ? 'active' : ''}`;
      } else {
        this.el.btnPrimaryAction.dataset.mode = 'launch';
        this.el.btnPrimaryAction.textContent = 'LAUNCH';
        this.el.btnPrimaryAction.className = 'primary-btn launch';
      }
    }

    if (this.el.sweepBarWrap && this.el.sweepBarFill) {
      this.el.sweepBarWrap.classList.toggle('hidden', state.phase !== 'sliding-player');
      const ePct = Math.max(0, Math.min(100, (state.sweepEnergyRatio ?? 1) * 100));
      this.el.sweepBarFill.style.width = `${ePct}%`;
    }

    if (this.el.btnMute) {
      this.el.btnMute.textContent = state.muted ? 'Muted M' : 'Sound M';
    }
  }

  renderStoneDots(container, count, teamClass) {
    if (!container) return;
    if (Number(container.dataset.lastCount) === count) return;
    container.dataset.lastCount = String(count);
    let html = '';
    for (let i = 0; i < this.config.RULES.stonesPerTeam; i++) {
      html += `<span class="stone-dot ${teamClass} ${i < count ? 'on' : 'off'}"></span>`;
    }
    container.innerHTML = html;
  }

  syncAimControls(aim) {
    if (this.el.sliderAngle) this.el.sliderAngle.value = String(aim.angle);
    if (this.el.sliderSpeed) this.el.sliderSpeed.value = String(aim.speed);
    if (this.el.sliderSpin) this.el.sliderSpin.value = String(aim.spin);

    if (this.el.valAngle) {
      const deg = (aim.angle * 180) / Math.PI;
      this.el.valAngle.textContent = `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`;
    }
    if (this.el.valSpeed) {
      this.el.valSpeed.textContent = `${aim.speed.toFixed(2)} m/s`;
    }
    if (this.el.valSpin) {
      const dir = aim.spin > 0.05 ? 'Right ↻' : aim.spin < -0.05 ? 'Left ↺' : 'Straight';
      this.el.valSpin.textContent = `${dir} ${Math.abs(Math.round(aim.spin * 100))}%`;
    }

    if (this.el.presetRow) {
      const buttons = this.el.presetRow.querySelectorAll('.preset-btn');
      buttons.forEach((b) => b.classList.toggle('selected', b.dataset.presetId === aim.presetId));
    }
  }

  updatePerfStats(stats) {
    const line = `${stats.fps} FPS · ${stats.calls} draws · ${(stats.triangles / 1000).toFixed(1)}k tris`;
    if (this.el.perfMini) this.el.perfMini.textContent = line;
    if (this.el.settingsPerfDetail) {
      this.el.settingsPerfDetail.textContent = `${line} · Snowglass Tour`;
    }
  }

  setCoverCallouts(layout) {
    const wrap = this.el.coverCallouts;
    if (!wrap) return;
    if (!layout) {
      wrap.classList.add('hidden');
      if (this.el.hudRoot) this.el.hudRoot.classList.remove('cover-clean');
      return;
    }
    wrap.classList.remove('hidden');
    if (this.el.hudRoot) this.el.hudRoot.classList.toggle('cover-clean', Boolean(layout.cleanHud));
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    if (this.el.calloutSvg) this.el.calloutSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const placeOne = (lineEl, dotEl, tagEl, cfg) => {
      if (!lineEl || !dotEl || !tagEl || !cfg) return;
      tagEl.style.left = `${Math.round(cfg.tagX)}px`;
      tagEl.style.top = `${Math.round(cfg.tagY)}px`;
      tagEl.style.transform = cfg.alignRight ? 'translate(-100%, -50%)' : 'translate(0, -50%)';
      const tagW = tagEl.offsetWidth || 0;
      const anchorX = cfg.alignRight ? cfg.tagX - tagW : cfg.tagX + tagW;
      const anchorY = cfg.tagY;
      if(lineEl===this.el.calloutLineSink){
        // Approach from above the house, clear of the guard line.
        const x=cfg.targetX,y=cfg.targetY;
        const elbow=Math.max(h*.148,y-h*.078);
        const path=cfg.flank ? [
          [anchorX,anchorY],[x-h*.224,anchorY],[x-h*.224,elbow+18],
          [x-h*.224+18,elbow],[x,elbow],[x,y]
        ] : [[anchorX,anchorY],[anchorX+(x-anchorX)*.44,elbow],[x,elbow],[x,y]];
        lineEl.setAttribute('points',path.map(p=>p.map(Math.round).join(',')).join(' '));
      }else{
        lineEl.setAttribute('x1', String(Math.round(anchorX)));
        lineEl.setAttribute('y1', String(Math.round(anchorY)));
        lineEl.setAttribute('x2', String(Math.round(cfg.targetX)));
        lineEl.setAttribute('y2', String(Math.round(cfg.targetY)));
      }
      dotEl.setAttribute('cx', String(Math.round(cfg.targetX)));
      dotEl.setAttribute('cy', String(Math.round(cfg.targetY)));
    };

    placeOne(this.el.calloutLineSink, this.el.calloutDotSink, this.el.calloutTagSink, layout.sink);
    placeOne(this.el.calloutLineSnow, this.el.calloutDotSnow, this.el.calloutTagSnow, layout.snow);
  }

  showToast(text, tone = 'info', duration = 2.4) {
    if (!this.el.toast) return;
    this.el.toast.textContent = text;
    this.el.toast.className = `event-toast show ${tone}`;
    this.toastTimer = duration;
  }

  tickToast(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.el.toast) {
        this.el.toast.classList.remove('show');
      }
    }
  }

  showSettlementModal(summary, matchComplete, matchWinner, nextLevelName) {
    if (!this.el.modalSettle || !this.el.settleContent) return;
    const bp = summary.breakdown.player;
    const ba = summary.breakdown.ai;
    const winLabel = !summary.winner ? 'BLANK END' : summary.winner === 'player' ? 'BLUE WINS THE END' : 'RED WINS THE END';
    const reasonMap = {
      'snow-depleted-equalized': 'Snow depleted · Equal throws',
      'all-stones-played': 'All 16 stones played',
      points: 'Closest stones',
    };

    const actionBtnLabel = matchComplete
      ? 'NEW MATCH'
      : `FLIP TO ${nextLevelName.toUpperCase()}`;

    this.el.settleContent.innerHTML = `
      <div class="settle-head">
        <div class="settle-kicker">END ${summary.endNumber} · CLOSEST STONES</div>
        <h2>${matchComplete ? (matchWinner === 'player' ? 'VICTORY · BLUE WINS' : 'MATCH OVER · RED WINS') : winLabel}</h2>
        <div class="settle-sub">${reasonMap[summary.reason] || summary.reason} · Throws ${summary.throwsTaken.player} : ${summary.throwsTaken.ai}${summary.lastPairUsed ? ' · LAST PAIR EQUALIZED' : ''}</div>
      </div>
      <table class="settle-table">
        <thead>
          <tr><th>Scoring</th><th class="blue">BLUE</th><th class="red">RED</th></tr>
        </thead>
        <tbody>
          <tr><td>Locked button</td><td>${bp.sinkCount} · <strong>+${bp.sinkPts}</strong></td><td>${ba.sinkCount} · <strong>+${ba.sinkPts}</strong></td></tr>
          <tr><td>Inner stones</td><td>${bp.innerCount} · <strong>+${bp.innerPts}</strong></td><td>${ba.innerCount} · <strong>+${ba.innerPts}</strong></td></tr>
          <tr><td>Outer stones</td><td>${bp.outerCount} · <strong>+${bp.outerPts}</strong></td><td>${ba.outerCount} · <strong>+${ba.outerPts}</strong></td></tr>
          <tr class="total-row"><td>End total</td><td class="blue">${summary.awarded.player}</td><td class="red">${summary.awarded.ai}</td></tr>
          <tr class="cum-row"><td>Match score</td><td class="blue">${summary.cumulative.player}</td><td class="red">${summary.cumulative.ai}</td></tr>
        </tbody>
      </table>
      <div class="settle-foot">
        <span>${matchComplete ? 'Final score' : 'Next hammer'} · <strong>${matchComplete ? summary.cumulative.player+' – '+summary.cumulative.ai : summary.nextHammer === 'player' ? 'BLUE (YOU)' : 'RED (AI)'}</strong></span>
        <button id="btn-settle-next" class="primary-btn launch">${actionBtnLabel}</button>
      </div>
    `;

    if (summary.unlockedVenue) {
      const trophy = document.createElement('p');
      trophy.textContent='New venue · '+summary.unlockedVenue;
      this.el.settleContent.querySelector('.settle-head').append(trophy);
    }
    this.el.modalSettle.classList.remove('hidden');
    const nextBtn = document.getElementById('btn-settle-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this.closeModals();
        if (this.callbacks.onAdvanceAfterSettle) this.callbacks.onAdvanceAfterSettle(matchComplete);
      });
    }
  }

  renderTournamentModal(snapshot) {
    if (!this.el.bracketContent) return;
    const renderMatchCard = (m, label) => {
      const hName = m.home ? `#${m.home.seed} ${m.home.name}` : 'TBD';
      const aName = m.away ? `#${m.away.seed} ${m.away.name}` : 'TBD';
      const hWin = m.winner && m.home && m.winner.id === m.home.id;
      const aWin = m.winner && m.away && m.winner.id === m.away.id;
      const isPlayer = (m.home && m.home.isPlayer) || (m.away && m.away.isPlayer);
      return `
        <div class="b-card ${isPlayer ? 'player-card' : ''}">
          <div class="b-id">${label || m.id} ${m.score ? `<span>${m.score}</span>` : ''}</div>
          <div class="b-team ${hWin ? 'win' : ''}">${hName}</div>
          <div class="b-team ${aWin ? 'win' : ''}">${aName}</div>
        </div>
      `;
    };

    const next = snapshot.nextPlayerMatch;
    const headerStatus = snapshot.champion
      ? `🏆 Champion · ${snapshot.champion.name}`
      : next
        ? `Next · ${next.stageLabel} vs ${next.opponent.name} (${this.config.LEVELS[next.levelIndex].shortName})`
        : 'Snowglass Cup in progress';

    this.el.bracketContent.innerHTML = `
      <div class="bracket-status">
        <span>${headerStatus}</span>
        <div class="bracket-actions">
          ${next ? '<button id="btn-play-cup-match" class="primary-btn launch">Play match</button>' : ''}
          <button id="btn-reset-cup" class="ghost-btn">Reset bracket</button>
        </div>
      </div>
      <div class="bracket-grid">
        <div class="b-col">
          <h4>Play-in</h4>
          ${snapshot.playIn.map((m) => renderMatchCard(m)).join('')}
        </div>
        <div class="b-col">
          <h4>Quarterfinals</h4>
          ${snapshot.quarterfinals.map((m) => renderMatchCard(m)).join('')}
        </div>
        <div class="b-col">
          <h4>Semifinals</h4>
          ${snapshot.semifinals.map((m) => renderMatchCard(m)).join('')}
        </div>
        <div class="b-col">
          <h4>Ice Palace Final</h4>
          ${renderMatchCard(snapshot.final, 'FINAL')}
        </div>
      </div>
    `;

    const playBtn = document.getElementById('btn-play-cup-match');
    if (playBtn && next) {
      playBtn.addEventListener('click', () => {
        this.closeModals();
        if (this.callbacks.onStartTournamentMatch) this.callbacks.onStartTournamentMatch(next);
      });
    }
    const resetBtn = document.getElementById('btn-reset-cup');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (this.callbacks.onResetTournament) this.callbacks.onResetTournament();
      });
    }
  }

  toggleModal(which, extraData) {
    const map = {
      settings: this.el.modalSettings,
      bracket: this.el.modalBracket,
      settle: this.el.modalSettle,
    };
    const target = map[which];
    if (!target) return;
    const isHidden = target.classList.contains('hidden');
    this.closeModals();
    if (isHidden) {
      if (which === 'settings' && extraData) {
        this.el.selectRuleMode.value = extraData.ruleMode;
        this.el.selectLevel.value = String(extraData.levelIndex);
        this.el.selectSkip.value = String(extraData.skipIndex);
      }
      if (which==='settings') window.WinterCollection.refresh();
      if (which === 'bracket' && this.callbacks.onRequestTournamentSnapshot) {
        this.renderTournamentModal(this.callbacks.onRequestTournamentSnapshot());
      }
      target.classList.remove('hidden');
      target.tabIndex=-1;
      target.focus({preventScroll:true});
    }
  }

  syncSettingsDropdowns(ruleMode, levelIndex, skipIndex) {
    if (this.el.selectRuleMode) this.el.selectRuleMode.value = ruleMode;
    if (this.el.selectLevel) this.el.selectLevel.value = String(levelIndex);
    if (this.el.selectSkip) this.el.selectSkip.value = String(skipIndex);
  }

  closeModals() {
    [this.el.modalSettings, this.el.modalSettle, this.el.modalBracket].forEach((m) => {
      if (m) m.classList.add('hidden');
    });
  }

  isAnyModalOpen() {
    return [this.el.modalSettings, this.el.modalSettle, this.el.modalBracket].some(
      (m) => m && !m.classList.contains('hidden'),
    );
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.HourglassHudController = HourglassHudController;
}
