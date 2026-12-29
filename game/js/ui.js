/**
 * game/js/ui.js — 克制微缩风格 HUD、设置弹窗（双规则/选关/AI）、结算战报与 12 队锦标赛签表
 *
 * 系统清单：
 * - 顶部精炼角落 HUD：显示 End、Hammer、蓝红比分、剩余壶指示、沙漏雪层厚度与 LAST PAIR 预警
 * - 底部紧凑投壶控制条：6 种 Shot 瞄准辅助预设、角度/力度/旋转细控、发射与滑行期刷冰交互
 * - 设置与选关浮层：实时切换 points / suddenSink 双规则、8 关直达、5 档 AI Skip、静音与性能实测读数
 * - 结算战报面板：入洞 3 分锁定 + 内圈 2 分 + 外圈 1 分明细、投壶次数对齐核对、翻转沙漏进下一关按钮
 * - 12 队锦标赛 Bracket 面板：4 种子轮空 + 8 队首轮 → 8 强 → 半决赛 → 冰宫决赛可视化签表
 */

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

      // 顶部记分牌与沙漏时钟
      levelName: document.getElementById('hud-level-name'),
      levelTag: document.getElementById('hud-level-tag'),
      endBadge: document.getElementById('hud-end-badge'),
      hammerBadge: document.getElementById('hud-hammer-badge'),
      rulePill: document.getElementById('hud-rule-pill'),
      scoreBlue: document.getElementById('score-blue'),
      scoreRed: document.getElementById('score-red'),
      stonesBlue: document.getElementById('stones-blue'),
      stonesRed: document.getElementById('stones-red'),
      turnBanner: document.getElementById('hud-turn-banner'),

      snowFill: document.getElementById('snow-bar-fill'),
      snowPct: document.getElementById('snow-pct'),
      snowStatus: document.getElementById('snow-status'),
      lastPairFlag: document.getElementById('last-pair-flag'),
      perfMini: document.getElementById('perf-mini'),

      // 顶部功能按钮
      btnView: document.getElementById('btn-view'),
      btnBracket: document.getElementById('btn-bracket'),
      btnSettings: document.getElementById('btn-settings'),
      btnMute: document.getElementById('btn-mute'),

      // 底部操控栏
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

      // 事件提示 Toast
      toast: document.getElementById('event-toast'),

      // 弹窗：设置、结算、锦标赛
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
      btn.title = `${p.labelZh}：${p.desc}`;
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
        (lv) => `<option value="${lv.index}">${lv.index + 1}. ${lv.nameZh} · ${lv.name} — ${lv.mechanicZh}</option>`,
      ).join('');
    }
    if (this.el.selectSkip) {
      this.el.selectSkip.innerHTML = this.config.AI_SKIPS.map(
        (sk, idx) => `<option value="${idx}">Lv.${sk.tier} ${sk.titleZh} (${sk.name})</option>`,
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

    // 角度 / 力度 / 旋转滑块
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

    // 主按钮：瞄准阶段点击投壶；滑行阶段按住刷冰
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

    // 设置弹窗提交与关闭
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

  /** 控制入场动画期间的 UI 隐藏、穿玻璃白晕与引导字幕 */
  updateIntroVisuals(inIntro, stage, glassFogFlash) {
    if (this.el.glassFlash) {
      this.el.glassFlash.style.opacity = String(Math.max(0, Math.min(0.88, glassFogFlash || 0)));
    }
    if (this.el.introOverlay) {
      this.el.introOverlay.classList.toggle('hidden', !inIntro);
    }
    if (this.el.hudRoot) {
      // 入场动画前 3 幕不出现任何游戏 UI；第 4 幕落位冰场时淡入
      const showHud = !inIntro || stage >= 4;
      this.el.hudRoot.classList.toggle('hud-hidden', !showHud);
    }
    if (inIntro && this.el.introCaption) {
      const captions = {
        1: '壁炉火光摇曳 · 桌上的雪沙漏悄然苏醒',
        2: '玻璃球内藏着一座雪村冰湖',
        3: '穿过玻璃 · 落入微缩雪境',
        4: '欢迎来到雪沙漏冰壶场',
      };
      this.el.introCaption.textContent = captions[stage] || '';
    }
  }

  /** 同步顶栏与底栏实时游戏状态 */
  renderHudState(state) {
    // Keep DOM work proportional to displayed changes.
    const key=[state.levelIndex,state.currentEnd,state.totalEnds,state.hammer,state.ruleMode,
      state.liveScoreBlue,state.liveScoreRed,state.stonesLeftBlue,state.stonesLeftRed,
      Math.round(state.snowLevel*100),state.chimeSurge,state.lastPairActive,state.inTiebreaker,
      state.tiebreakerRound,state.currentTurn,state.phase,state.aiSkipName,state.lastAiTactic,
      state.hideControls,state.sweeping,Math.round(state.sweepEnergyRatio*100),state.muted].join('|');
    if(this.lastHudKey===key)return;
    this.lastHudKey=key;
    const lv = this.config.LEVELS[state.levelIndex] || this.config.LEVELS[0];
    if (this.el.levelName) this.el.levelName.textContent = `${lv.index + 1}/8　${lv.nameZh}`;
    if (this.el.levelTag) this.el.levelTag.textContent = lv.mechanicTag;
    if (this.el.endBadge) this.el.endBadge.textContent = `END ${String(state.currentEnd).padStart(2,"0")} / ${String(state.totalEnds).padStart(2,"0")}`;

    if (this.el.hammerBadge) {
      const isBlue = state.hammer === 'player';
      this.el.hammerBadge.textContent = isBlue ? 'HAMMER · BLUE' : 'HAMMER · RED';
      this.el.hammerBadge.className = `badge hammer ${isBlue ? 'blue' : 'red'}`;
    }

    if (this.el.rulePill) {
      this.el.rulePill.textContent = state.ruleMode === 'suddenSink' ? 'SUDDEN SINK' : 'POINTS (3/2/1)';
    }

    if (this.el.scoreBlue) this.el.scoreBlue.textContent = String(state.liveScoreBlue);
    if (this.el.scoreRed) this.el.scoreRed.textContent = String(state.liveScoreRed);

    this.renderStoneDots(this.el.stonesBlue, state.stonesLeftBlue, 'blue');
    this.renderStoneDots(this.el.stonesRed, state.stonesLeftRed, 'red');

    // 雪层厚度时钟（仅在滑行/投壶消耗，数值直观）
    const pct = Math.max(0, Math.min(100, Math.round((state.snowLevel ?? 1) * 100)));
    if (this.el.snowFill) {
      this.el.snowFill.style.width = `${pct}%`;
      this.el.snowFill.classList.toggle('low', pct <= 22);
      this.el.snowFill.classList.toggle('surge', Boolean(state.chimeSurge));
    }
    if (this.el.snowPct) this.el.snowPct.textContent = `${pct}%`;
    if (this.el.snowStatus) {
      if (state.lastPairActive) {
        this.el.snowStatus.textContent = 'LAST PAIR · 补齐投壶次数';
      } else if (state.chimeSurge) {
        this.el.snowStatus.textContent = 'CHIME SURGE · 雪流加速';
      } else if (pct <= 35) {
        this.el.snowStatus.textContent = 'ICE GETTING FASTER · 冰速上升';
      } else {
        this.el.snowStatus.textContent = 'ICE GETTING FASTER · 雪薄冰快';
      }
    }
    if (this.el.lastPairFlag) {
      this.el.lastPairFlag.classList.toggle('hidden', !state.lastPairActive);
    }

    // 回合横幅提示
    if (this.el.turnBanner) {
      let text = '';
      if (state.inTiebreaker) {
        text = `加赛第 ${state.tiebreakerRound} 轮 · ${state.currentTurn === 'player' ? '蓝队一壶决胜' : '红队一壶决胜'}`;
      } else if (state.phase === 'player-aim') {
        text = 'A/D 瞄准　W/S 力度　Q/E 旋转　SPACE 投壶';
      } else if (state.phase === 'sliding-player') {
        text = 'SPACE  SWEEP　·　按住空格或鼠标左键刷冰';
      } else if (state.phase === 'ai-think' || state.phase === 'sliding-ai') {
        text = `红队 (${state.aiSkipName}) ${state.lastAiTactic ? `· ${state.lastAiTactic.toUpperCase()}` : '思考路线中...'}`;
      } else if (state.phase === 'flip') {
        text = '翻转沙漏 · 进入下一关雪境...';
      }
      this.el.turnBanner.textContent = text;
    }

    // 底部操控栏显隐与按钮态
    if (this.el.controlBar) {
      const showBar = !state.hideControls && (state.phase === 'player-aim' || state.phase === 'sliding-player');
      this.el.controlBar.classList.toggle('hidden', !showBar);
    }

    if (this.el.btnPrimaryAction) {
      if (state.phase === 'sliding-player') {
        this.el.btnPrimaryAction.dataset.mode = 'sweep';
        this.el.btnPrimaryAction.textContent = state.sweeping ? 'SWEEPING · 刷冰中!' : 'HOLD TO SWEEP · 按住刷冰';
        this.el.btnPrimaryAction.className = `primary-btn sweep ${state.sweeping ? 'active' : ''}`;
      } else {
        this.el.btnPrimaryAction.dataset.mode = 'launch';
        this.el.btnPrimaryAction.textContent = 'LAUNCH · 投壶';
        this.el.btnPrimaryAction.className = 'primary-btn launch';
      }
    }

    if (this.el.sweepBarWrap && this.el.sweepBarFill) {
      this.el.sweepBarWrap.classList.toggle('hidden', state.phase !== 'sliding-player');
      const ePct = Math.max(0, Math.min(100, (state.sweepEnergyRatio ?? 1) * 100));
      this.el.sweepBarFill.style.width = `${ePct}%`;
    }

    if (this.el.btnMute) {
      this.el.btnMute.textContent = state.muted ? '已静音 M' : '音效 M';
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

  /** 同步瞄准滑块与当前高亮预设按钮 */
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
      const dir = aim.spin > 0.05 ? '右旋 ↻' : aim.spin < -0.05 ? '左旋 ↺' : '直推';
      this.el.valSpin.textContent = `${dir} ${Math.abs(Math.round(aim.spin * 100))}%`;
    }

    if (this.el.presetRow) {
      const buttons = this.el.presetRow.querySelectorAll('.preset-btn');
      buttons.forEach((b) => b.classList.toggle('selected', b.dataset.presetId === aim.presetId));
    }
  }

  /** 更新性能实测小字（FPS / draw calls / 三角面 / 资产来源） */
  updatePerfStats(stats) {
    const line = `${stats.fps} FPS · ${stats.calls} draws · ${(stats.triangles / 1000).toFixed(1)}k tris`;
    if (this.el.perfMini) this.el.perfMini.textContent = line;
    if (this.el.settingsPerfDetail) {
      this.el.settingsPerfDetail.textContent = `${line} · ${stats.usingCodex ? '松林木屋' : '通用场景'}`;
    }
  }

  /** 弹出短暂关键事件提示 */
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

  /** 渲染 End 结算或整场完赛战报弹窗 */
  showSettlementModal(summary, matchComplete, matchWinner, nextLevelName) {
    if (!this.el.modalSettle || !this.el.settleContent) return;
    const bp = summary.breakdown.player;
    const ba = summary.breakdown.ai;
    const winLabel = summary.winner === 'player' ? '蓝队胜出本局' : '红队胜出本局';
    const reasonMap = {
      'sudden-sink': '一球入洞制胜 (Sudden Sink)',
      'snow-depleted-equalized': '雪层流干 · 双方补齐次数后结算',
      'all-stones-played': '16 壶全部投完结算',
      'tiebreaker-decided': `加赛第 ${summary.breakdown.tiebreakerWin?.round || 1} 轮一壶决胜`,
      points: '常规积分结算',
    };

    const actionBtnLabel = matchComplete
      ? '开始新比赛 · NEW MATCH'
      : `翻转沙漏 → 进入下一关（${nextLevelName}）`;

    this.el.settleContent.innerHTML = `
      <div class="settle-head">
        <div class="settle-kicker">END ${summary.endNumber} SETTLEMENT · ${summary.ruleMode.toUpperCase()}</div>
        <h2>${matchComplete ? (matchWinner === 'player' ? 'VICTORY · 蓝队整场胜出' : 'MATCH COMPLETE · 红队胜出') : `${summary.winner === 'player' ? 'BLUE WINS END' : 'RED WINS END'} · ${winLabel}`}</h2>
        <div class="settle-sub">${reasonMap[summary.reason] || summary.reason} · Throws ${summary.throwsTaken.player} : ${summary.throwsTaken.ai}${summary.lastPairUsed ? ' · LAST PAIR EQUALIZED' : ''}</div>
      </div>
      <table class="settle-table">
        <thead>
          <tr><th>Scoring Breakdown · 得分项</th><th class="blue">BLUE 蓝队</th><th class="red">RED 红队</th></tr>
        </thead>
        <tbody>
          <tr><td>Sunk Through Neck · 入洞锁定 (3 pts)</td><td>${bp.sinkCount} · <strong>+${bp.sinkPts}</strong></td><td>${ba.sinkCount} · <strong>+${ba.sinkPts}</strong></td></tr>
          <tr><td>Inner Ring · 内圈停留 (2 pts)</td><td>${bp.innerCount} · <strong>+${bp.innerPts}</strong></td><td>${ba.innerCount} · <strong>+${ba.innerPts}</strong></td></tr>
          <tr><td>Outer Ring · 外圈停留 (1 pt)</td><td>${bp.outerCount} · <strong>+${bp.outerPts}</strong></td><td>${ba.outerCount} · <strong>+${ba.outerPts}</strong></td></tr>
          <tr class="total-row"><td>End Total · 本局得分</td><td class="blue">${summary.awarded.player}</td><td class="red">${summary.awarded.ai}</td></tr>
          <tr class="cum-row"><td>Match Score · 累计总分</td><td class="blue">${summary.cumulative.player}</td><td class="red">${summary.cumulative.ai}</td></tr>
        </tbody>
      </table>
      <div class="settle-foot">
        <span>Next Hammer 下局后手：<strong>${summary.nextHammer === 'player' ? 'BLUE (YOU)' : 'RED (AI)'}</strong></span>
        <button id="btn-settle-next" class="primary-btn launch">${actionBtnLabel}</button>
      </div>
    `;

    if (summary.unlockedVenue) {
      const trophy = document.createElement('p');
      trophy.textContent='解锁新场地 · '+summary.unlockedVenue;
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

  /** 渲染 12 队锦标赛可视化 Bracket（4 种子轮空 + 8 队首轮 → 8 强 → 半决赛 → 决赛） */
  renderTournamentModal(snapshot) {
    if (!this.el.bracketContent) return;
    const renderMatchCard = (m, label) => {
      const hName = m.home ? `#${m.home.seed} ${m.home.name}` : '待定 TBD';
      const aName = m.away ? `#${m.away.seed} ${m.away.name}` : '待定 TBD';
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
      ? `🏆 锦标赛冠军：${snapshot.champion.name}`
      : next
        ? `下一战：${next.stageLabel} vs ${next.opponent.name}（${this.config.LEVELS[next.levelIndex].nameZh}）`
        : '12 队雪沙漏锦标赛进行中';

    this.el.bracketContent.innerHTML = `
      <div class="bracket-status">
        <span>${headerStatus}</span>
        <div class="bracket-actions">
          ${next ? '<button id="btn-play-cup-match" class="primary-btn launch">进入本轮对决</button>' : ''}
          <button id="btn-reset-cup" class="ghost-btn">重置签表</button>
        </div>
      </div>
      <div class="bracket-grid">
        <div class="b-col">
          <h4>首轮（8 队捉对）</h4>
          ${snapshot.playIn.map((m) => renderMatchCard(m)).join('')}
        </div>
        <div class="b-col">
          <h4>8 强（4 种子轮空）</h4>
          ${snapshot.quarterfinals.map((m) => renderMatchCard(m)).join('')}
        </div>
        <div class="b-col">
          <h4>半决赛</h4>
          ${snapshot.semifinals.map((m) => renderMatchCard(m)).join('')}
        </div>
        <div class="b-col">
          <h4>午夜冰宫总决赛</h4>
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
