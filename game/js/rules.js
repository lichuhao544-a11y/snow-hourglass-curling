/**
 * game/js/rules.js — 雪沙漏冰壶规则状态机、计分闭环、最后一轮补齐、加赛闭环与 12 队锦标赛签表
 *
 * 系统清单：
 * - 每 end 双方各 8 壶（共 16 壶）轮流投，Hammer 方拥有后手（最后一投）优势
 * - 双规则可配置：points（默认积分闭环：入洞即时锁 3 分 + 终局内圈 2 分 / 外圈 1 分）与 suddenSink（先入洞直接胜 end）
 * - 雪流干公平补齐机制（LAST PAIR / 最后一轮）：雪量归零不立即判结，必须补齐少投一方使双方投壶次数严格相等后再结算
 * - 同分加赛闭环（Tiebreaker）：清空冰场、同雪层厚度顺序各投一壶，比入洞与离洞距离；仍平局则雪层递减重复加赛，绝无死局
 * - 12 队锦标赛 Bracket：4 队种子轮空进 8 强，8 队首轮对战，完整支持 8 强 → 半决赛 → 决赛晋级
 */

function resolveRulesConfig(overrideConfig) {
  if (overrideConfig) return overrideConfig;
  if (typeof window !== 'undefined' && window.SnowCurling && window.SnowCurling.CONFIG) {
    return window.SnowCurling.CONFIG;
  }
  if (typeof globalThis !== 'undefined' && globalThis.SNOW_CONFIG) {
    return globalThis.SNOW_CONFIG;
  }
  return null;
}

/** 统计当前物理冰台上的环区与入洞得分明细 */
function evaluateBoardScores(world, lockedSinkPoints, config) {
  const S = config.SHEET;
  const R = config.RULES;
  const result = {
    player: { sinkCount: 0, sinkPts: lockedSinkPoints.player || 0, innerCount: 0, innerPts: 0, outerCount: 0, outerPts: 0, total: 0, closestDist: Infinity },
    ai: { sinkCount: 0, sinkPts: lockedSinkPoints.ai || 0, innerCount: 0, innerPts: 0, outerCount: 0, outerPts: 0, total: 0, closestDist: Infinity },
  };

  for (let i = 0; i < world.sunkHistory.length; i++) {
    const entry = world.sunkHistory[i];
    if (result[entry.team]) result[entry.team].sinkCount += 1;
  }

  for (let i = 0; i < world.stones.length; i++) {
    const s = world.stones[i];
    if (s.state !== 'active') continue;
    const bucket = result[s.team];
    if (!bucket) continue;
    const dist = Math.hypot(s.x, s.z);
    if (dist < bucket.closestDist) bucket.closestDist = dist;

    // 按 V3 规则：end 结算时内圈 2 分、外圈 1 分（两队所有有效环区壶均可计分，撞出敌壶即消除其潜在环区分）
    if (dist <= S.innerRingRadius + S.stoneRadius * 0.35) {
      bucket.innerCount += 1;
      bucket.innerPts += R.pointsInner;
    } else if (dist <= S.outerRingRadius + S.stoneRadius * 0.35) {
      bucket.outerCount += 1;
      bucket.outerPts += R.pointsOuter;
    }
  }

  result.player.total = result.player.sinkPts + result.player.innerPts + result.player.outerPts;
  result.ai.total = result.ai.sinkPts + result.ai.innerPts + result.ai.outerPts;
  return result;
}

class MatchRulesController {
  constructor(configOverride) {
    this.config = resolveRulesConfig(configOverride);
    if (!this.config) {
      throw new Error('MatchRulesController requires SNOW_CONFIG');
    }
    this.ruleMode = this.config.GAME_META.defaultRuleMode; // 'points' | 'suddenSink'
    this.resetMatch({ levelIndex: 0, totalEnds: this.config.GAME_META.defaultEndsPerMatch });
  }

  /** 切换双规则模式（points / suddenSink） */
  setRuleMode(mode) {
    if (mode !== 'points' && mode !== 'suddenSink') {
      throw new Error(`Unsupported ruleMode: ${mode}`);
    }
    this.ruleMode = mode;
    return this.ruleMode;
  }

  /** 开始一场新比赛 */
  resetMatch(options = {}) {
    const totalEnds = options.totalEnds || this.config.GAME_META.defaultEndsPerMatch;
    const levelIndex = options.levelIndex ?? 0;
    const initialHammer = options.initialHammer || 'player';
    this.match = {
      levelIndex,
      totalEnds,
      currentEnd: 1,
      hammer: initialHammer,
      matchScore: { player: 0, ai: 0 },
      endHistory: [],
      matchWinner: null,
      inMatchTiebreaker: false,
    };
    this.startEnd(1, initialHammer);
    return this.match;
  }

  /** 启动指定局（End），非 Hammer 方先投，Hammer 方握有最后一投 */
  startEnd(endNumber, hammer) {
    const firstTurn = hammer === 'player' ? 'ai' : 'player';
    this.end = {
      number: endNumber,
      hammer,
      currentTurn: firstTurn,
      throwsTaken: { player: 0, ai: 0 },
      stonesLeft: {
        player: this.config.RULES.stonesPerTeam,
        ai: this.config.RULES.stonesPerTeam,
      },
      lockedSinkPoints: { player: 0, ai: 0 },
      lockedSunkCount: { player: 0, ai: 0 },
      snowDepleted: false,
      lastPairActive: false,
      status: 'playing', // 'playing' | 'tiebreaker' | 'settled'
      suddenWinner: null,
      summary: null,
      tiebreaker: null,
    };
    return this.end;
  }

  /** 查询当前可投壶方与本壶是否合法 */
  getCurrentTurnTeam() {
    if (this.end.status === 'tiebreaker' && this.end.tiebreaker) {
      return this.end.tiebreaker.currentTurn;
    }
    return this.end.currentTurn;
  }

  /** 记录投出动作（在物理 launchStone 时同步调用） */
  registerThrowLaunched(team) {
    if (this.end.status === 'tiebreaker' && this.end.tiebreaker) {
      this.end.tiebreaker.throwsThisRound += 1;
      return;
    }
    this.end.throwsTaken[team] += 1;
    this.end.stonesLeft[team] = Math.max(0, this.end.stonesLeft[team] - 1);
  }

  /** 处理物理滑行期间发生的入洞事件（points 即时锁 3 分；suddenSink 标记立即获胜） */
  handlePhysicsEvents(events) {
    if (!events || events.length === 0) return { suddenEndTriggered: false, newSinks: [] };
    const newSinks = [];
    let suddenEndTriggered = false;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type !== 'sink') continue;
      newSinks.push(ev);

      if (this.end.status === 'tiebreaker' && this.end.tiebreaker) {
        this.end.tiebreaker.activeShotSunk = true;
        continue;
      }

      this.end.lockedSunkCount[ev.team] += 1;
      this.end.lockedSinkPoints[ev.team] += this.config.RULES.pointsSink;

      if (this.ruleMode === 'suddenSink' && !this.end.suddenWinner) {
        this.end.suddenWinner = ev.team;
        suddenEndTriggered = true;
      }
    }

    return { suddenEndTriggered, newSinks };
  }

  /**
   * 当场上所有冰壶静止后调用：检查雪流干补齐、suddenSink、16 壶结束、加赛闭环或切下一个回合
   * @param {object} world - physics.world 当前物理状态
   * @returns {object} 状态流转指令
   */
  onTurnSettled(world) {
    // 1. 加赛阶段闭环逻辑
    if (this.end.status === 'tiebreaker') {
      return this.resolveTiebreakerShot(world);
    }

    // 2. suddenSink 模式下，只要有人入洞即刻胜出本 end
    if (this.ruleMode === 'suddenSink' && this.end.suddenWinner) {
      return this.finalizeEnd(world, {
        reason: 'sudden-sink',
        forcedWinner: this.end.suddenWinner,
      });
    }

    const pThrows = this.end.throwsTaken.player;
    const aThrows = this.end.throwsTaken.ai;
    const maxPerTeam = this.config.RULES.stonesPerTeam;

    // 3. 检测雪层是否耗尽：绝不立即结算！必须确保双方投壶次数完全相等（LAST PAIR 补齐规则）
    if (world.snowLevel <= 1e-6 && !this.end.snowDepleted) {
      this.end.snowDepleted = true;
      this.end.lastPairActive = true;
    }

    if (this.end.snowDepleted) {
      if (pThrows !== aThrows) {
        // 少投的一方必须补投最后一壶，直至双方投壶次数严格相等
        const laggingTeam = pThrows < aThrows ? 'player' : 'ai';
        this.end.currentTurn = laggingTeam;
        this.end.lastPairActive = true;
        return {
          action: 'next-turn',
          nextTeam: laggingTeam,
          lastPairEqualizer: true,
          message: `雪层流干 · 进入最后一轮（LAST PAIR），${this.config.TEAMS[laggingTeam].labelZh}补投对齐次数！`,
        };
      }
      // 双方投壶次数已相等，立即进入本 end 结算
      return this.finalizeEnd(world, { reason: 'snow-depleted-equalized' });
    }

    // 4. 双方 16 壶全部投完，进入本 end 结算
    if (pThrows >= maxPerTeam && aThrows >= maxPerTeam) {
      return this.finalizeEnd(world, { reason: 'all-stones-played' });
    }

    // 5. 常规轮换下一位投壶方
    const nextTeam = this.end.currentTurn === 'player' ? 'ai' : 'player';
    this.end.currentTurn = nextTeam;
    return {
      action: 'next-turn',
      nextTeam,
      lastPairEqualizer: false,
      message: `${this.config.TEAMS[nextTeam].labelZh}准备投壶`,
    };
  }

  /** 结算本 end：若双队得分相同，则自动启动清空冰场加赛闭环 */
  finalizeEnd(world, options = {}) {
    const breakdown = evaluateBoardScores(world, this.end.lockedSinkPoints, this.config);
    const pScore = breakdown.player.total;
    const aScore = breakdown.ai.total;

    let winner = options.forcedWinner || null;
    if (!winner) {
      if (pScore > aScore) winner = 'player';
      else if (aScore > pScore) winner = 'ai';
    }

    // 平分：不许出现无胜负死局，自动启动加赛一壶（清空冰场、相同雪厚、顺序各投一壶）
    if (!winner) {
      return this.startTiebreakerRound(1, breakdown);
    }

    return this.commitSettledEnd(winner, breakdown, options.reason || 'points');
  }

  /** 启动第 round 轮同分加赛（雪层每轮递减，直至分出胜负） */
  startTiebreakerRound(roundNumber, baseBreakdown) {
    const R = this.config.RULES;
    const snowLevel = Math.max(
      R.tiebreakerMinSnow,
      R.tiebreakerInitialSnow - (roundNumber - 1) * R.tiebreakerSnowStep,
    );
    const firstTurn = this.end.hammer === 'player' ? 'ai' : 'player';
    this.end.status = 'tiebreaker';
    this.end.tiebreaker = {
      round: roundNumber,
      snowLevel,
      firstTurn,
      secondTurn: firstTurn === 'player' ? 'ai' : 'player',
      currentTurn: firstTurn,
      throwsThisRound: 0,
      activeShotSunk: false,
      results: { player: null, ai: null },
      baseBreakdown,
      mode: R.tiebreakerMode,
    };

    return {
      action: 'start-tiebreaker',
      round: roundNumber,
      snowLevel,
      nextTeam: firstTurn,
      resetBoard: true,
      message: `本局平分（${baseBreakdown.player.total}:${baseBreakdown.ai.total}）！进入第 ${roundNumber} 轮一壶加赛（雪厚 ${Math.round(snowLevel * 100)}%），清空冰场各投一壶。`,
    };
  }

  /** 处理加赛中的每一壶结果 */
  resolveTiebreakerShot(world) {
    const tb = this.end.tiebreaker;
    const shooter = tb.currentTurn;
    const activeStone = world.stones.find((s) => s.team === shooter) || null;
    const sunk = tb.activeShotSunk || (activeStone && (activeStone.state === 'sunk' || activeStone.state === 'sinking'));
    const dist = sunk ? 0 : activeStone ? Math.hypot(activeStone.x, activeStone.z) : Infinity;

    tb.results[shooter] = { sunk, dist };
    tb.activeShotSunk = false;

    // 首位投完，清空冰场并恢复相同雪层厚度给第二位投壶
    if (shooter === tb.firstTurn) {
      tb.currentTurn = tb.secondTurn;
      return {
        action: 'tiebreaker-next-shooter',
        round: tb.round,
        snowLevel: tb.snowLevel,
        nextTeam: tb.secondTurn,
        resetBoard: true,
        firstResult: tb.results[shooter],
        message: `${this.config.TEAMS[shooter].labelZh}加赛完成（${sunk ? '直接入洞' : `距洞 ${dist.toFixed(2)}m`}），重置同等雪层轮到${this.config.TEAMS[tb.secondTurn].labelZh}！`,
      };
    }

    // 双方均完成本轮加赛：优先比入洞，其次比离洞距离
    const pRes = tb.results.player;
    const aRes = tb.results.ai;
    const eps = this.config.RULES.tiebreakerDistanceEps;
    let winner = null;

    if (pRes.sunk && !aRes.sunk) winner = 'player';
    else if (aRes.sunk && !pRes.sunk) winner = 'ai';
    else if (!pRes.sunk && !aRes.sunk && Math.abs(pRes.dist - aRes.dist) > eps) {
      winner = pRes.dist < aRes.dist ? 'player' : 'ai';
    }

    // 仍平局（同时入洞或距离误差内平手）：雪层再变薄，立即再赛一轮，绝无死局
    if (!winner) {
      return this.startTiebreakerRound(tb.round + 1, tb.baseBreakdown);
    }

    // 加赛胜出者本 end 额外 +1 决胜分
    const finalBreakdown = {
      player: { ...tb.baseBreakdown.player },
      ai: { ...tb.baseBreakdown.ai },
    };
    finalBreakdown[winner].total += 1;
    finalBreakdown.tiebreakerWin = {
      round: tb.round,
      winner,
      player: pRes,
      ai: aRes,
    };

    return this.commitSettledEnd(winner, finalBreakdown, 'tiebreaker-decided');
  }

  /** 锁定本 end 最终结果、累积总分、确定下一 end 的 Hammer 与翻转沙漏 */
  commitSettledEnd(winner, breakdown, reason) {
    this.end.status = 'settled';
    const pEnd = breakdown.player.total;
    const aEnd = breakdown.ai.total;

    // suddenSink 模式下保底获胜方至少拿 3 分
    const awardedPlayer = reason === 'sudden-sink' && winner === 'player' ? Math.max(pEnd, this.config.RULES.pointsSink) : pEnd;
    const awardedAi = reason === 'sudden-sink' && winner === 'ai' ? Math.max(aEnd, this.config.RULES.pointsSink) : aEnd;

    this.match.matchScore.player += awardedPlayer;
    this.match.matchScore.ai += awardedAi;

    // 标准冰壶规则：本 end 失分方在下一 end 获得后手 Hammer 优势
    const nextHammer = winner === 'player' ? 'ai' : 'player';

    const summary = {
      endNumber: this.end.number,
      levelIndex: this.match.levelIndex,
      ruleMode: this.ruleMode,
      reason,
      winner,
      throwsTaken: { ...this.end.throwsTaken },
      lastPairUsed: this.end.lastPairActive,
      breakdown,
      awarded: { player: awardedPlayer, ai: awardedAi },
      cumulative: { ...this.match.matchScore },
      nextHammer,
    };

    this.end.summary = summary;
    this.match.endHistory.push(summary);

    // 检查整场比赛是否结束（或进入决胜加时 end）
    const endsDone = this.match.currentEnd >= this.match.totalEnds;
    let matchComplete = false;
    let matchWinner = null;
    if (endsDone) {
      if (this.match.matchScore.player !== this.match.matchScore.ai) {
        matchComplete = true;
        matchWinner = this.match.matchScore.player > this.match.matchScore.ai ? 'player' : 'ai';
        this.match.matchWinner = matchWinner;
      } else {
        // 整场总分平手则自动延长额外一局（Extra End）
        this.match.totalEnds += 1;
        this.match.inMatchTiebreaker = true;
      }
    }

    return {
      action: matchComplete ? 'match-complete' : 'end-settled',
      summary,
      matchComplete,
      matchWinner,
      nextHammer,
    };
  }

  /** 翻转沙漏进入下一 end（并可切换到下一关微缩景观） */
  advanceToNextEnd(nextLevelIndex) {
    const lastSummary = this.end.summary;
    const nextHammer = lastSummary ? lastSummary.nextHammer : this.match.hammer === 'player' ? 'ai' : 'player';
    this.match.currentEnd += 1;
    this.match.hammer = nextHammer;
    if (typeof nextLevelIndex === 'number') {
      this.match.levelIndex = nextLevelIndex % this.config.LEVELS.length;
    }
    return this.startEnd(this.match.currentEnd, nextHammer);
  }
}

/**
 * 12 队锦标赛 Bracket 管理器
 * 结构：Seed 1~4 轮空直通 8 强（Quarterfinals）；Seed 5~12 共 8 队打首轮（Play-in Round of 12）
 */
class TournamentBracket {
  constructor(configOverride, rng) {
    this.config = resolveRulesConfig(configOverride);
    this.rng = rng || (typeof SeededRng !== 'undefined' ? new SeededRng(2026) : null);
    this.reset();
  }

  reset() {
    const teams = this.config.TOURNAMENT_TEAMS;
    const bySeed = (s) => teams.find((t) => t.seed === s);
    // 首轮（8 队捉对：5v12, 8v9, 6v11, 7v10）
    this.playIn = [
      { id: 'PI-1', home: bySeed(8), away: bySeed(9), winner: null, score: null },
      { id: 'PI-2', home: bySeed(5), away: bySeed(12), winner: null, score: null },
      { id: 'PI-3', home: bySeed(7), away: bySeed(10), winner: null, score: null },
      { id: 'PI-4', home: bySeed(6), away: bySeed(11), winner: null, score: null },
    ];
    // 8 强（4 支种子轮空直通：1 对 PI-1 胜者，4 对 PI-2 胜者，2 对 PI-3 胜者，3 对 PI-4 胜者）
    this.quarterfinals = [
      { id: 'QF-1', home: bySeed(1), away: null, sourcePlayIn: 0, winner: null, score: null },
      { id: 'QF-2', home: bySeed(4), away: null, sourcePlayIn: 1, winner: null, score: null },
      { id: 'QF-3', home: bySeed(2), away: null, sourcePlayIn: 2, winner: null, score: null },
      { id: 'QF-4', home: bySeed(3), away: null, sourcePlayIn: 3, winner: null, score: null },
    ];
    this.semifinals = [
      { id: 'SF-1', home: null, away: null, winner: null, score: null },
      { id: 'SF-2', home: null, away: null, winner: null, score: null },
    ];
    this.final = { id: 'FINAL', home: null, away: null, winner: null, score: null };
    this.champion = null;
    this.stage = 'playin'; // 'playin' -> 'qf' -> 'sf' -> 'final' -> 'complete'
    this.simulatePlayInRound();
  }

  /** 模拟纯 AI 之间的首轮对阵，送出 4 支晋级队进入 8 强与前 4 种子会师 */
  simulatePlayInRound() {
    for (let i = 0; i < this.playIn.length; i++) {
      const m = this.playIn[i];
      const res = this.simulateAiMatch(m.home, m.away);
      m.winner = res.winner;
      m.score = res.score;
      this.quarterfinals[i].away = res.winner;
    }
    this.stage = 'qf';
  }

  simulateAiMatch(teamA, teamB) {
    const r = this.rng ? this.rng.next() : 0.48;
    const skillA = (teamA.skipIndex + 1) * 1.15 + (13 - teamA.seed) * 0.08;
    const skillB = (teamB.skipIndex + 1) * 1.15 + (13 - teamB.seed) * 0.08;
    const probA = skillA / (skillA + skillB);
    const aWins = r < probA;
    const winPts = 7 + Math.floor(((this.rng ? this.rng.next() : 0.5) * 6));
    const losePts = Math.max(2, winPts - 1 - Math.floor(((this.rng ? this.rng.next() : 0.3) * 4)));
    return {
      winner: aWins ? teamA : teamB,
      score: aWins ? `${winPts}-${losePts}` : `${losePts}-${winPts}`,
    };
  }

  /** 查询玩家下一场锦标赛对阵与关卡/AI 档位 */
  getPlayerNextMatch() {
    if (this.champion) return null;
    const rounds = [
      { stage: 'qf', label: '8 强赛 (Quarterfinal)', matches: this.quarterfinals, levelIdx: 1 },
      { stage: 'sf', label: '半决赛 (Semifinal)', matches: this.semifinals, levelIdx: 5 },
      { stage: 'final', label: '午夜冰宫总决赛 (Final)', matches: [this.final], levelIdx: 7 },
    ];
    for (const r of rounds) {
      for (const m of r.matches) {
        if (!m.winner && m.home && m.away && (m.home.isPlayer || m.away.isPlayer)) {
          const opponent = m.home.isPlayer ? m.away : m.home;
          return {
            matchId: m.id,
            stage: r.stage,
            stageLabel: r.label,
            opponent,
            levelIndex: r.stage === 'final' ? 7 : opponent.levelIndex ?? r.levelIdx,
            skipIndex: opponent.skipIndex,
          };
        }
      }
    }
    return null;
  }

  /** 记录玩家本轮胜负并同步推进同轮其他 AI 对阵 */
  recordPlayerMatchResult(matchId, playerWon, scoreText) {
    const allRounds = [this.quarterfinals, this.semifinals, [this.final]];
    let target = null;
    for (const list of allRounds) {
      for (const m of list) {
        if (m.id === matchId) target = m;
      }
    }
    if (!target) return null;

    const playerTeam = target.home.isPlayer ? target.home : target.away;
    const oppTeam = target.home.isPlayer ? target.away : target.home;
    target.winner = playerWon ? playerTeam : oppTeam;
    target.score = scoreText;

    // 同步结算同轮其他 AI 比赛
    if (matchId.startsWith('QF-')) {
      for (const m of this.quarterfinals) {
        if (!m.winner && m.home && m.away) {
          const res = this.simulateAiMatch(m.home, m.away);
          m.winner = res.winner;
          m.score = res.score;
        }
      }
      this.semifinals[0].home = this.quarterfinals[0].winner;
      this.semifinals[0].away = this.quarterfinals[1].winner;
      this.semifinals[1].home = this.quarterfinals[2].winner;
      this.semifinals[1].away = this.quarterfinals[3].winner;
      this.stage = 'sf';
    } else if (matchId.startsWith('SF-')) {
      for (const m of this.semifinals) {
        if (!m.winner && m.home && m.away) {
          const res = this.simulateAiMatch(m.home, m.away);
          m.winner = res.winner;
          m.score = res.score;
        }
      }
      this.final.home = this.semifinals[0].winner;
      this.final.away = this.semifinals[1].winner;
      this.stage = 'final';
    } else if (matchId === 'FINAL') {
      this.champion = this.final.winner;
      this.stage = 'complete';
    }

    // 若玩家被淘汰，补完后续轮次以便在 Bracket 展示完整冠军归属
    if (!playerWon && !this.champion) {
      for (const m of this.semifinals) {
        if (!m.winner && m.home && m.away) {
          const res = this.simulateAiMatch(m.home, m.away);
          m.winner = res.winner;
          m.score = res.score;
        }
      }
      if (!this.final.home) this.final.home = this.semifinals[0].winner;
      if (!this.final.away) this.final.away = this.semifinals[1].winner;
      if (!this.final.winner && this.final.home && this.final.away) {
        const res = this.simulateAiMatch(this.final.home, this.final.away);
        this.final.winner = res.winner;
        this.final.score = res.score;
      }
      this.champion = this.final.winner;
      this.stage = 'complete';
    }

    return this.getSnapshot();
  }

  getSnapshot() {
    return {
      stage: this.stage,
      playIn: this.playIn,
      quarterfinals: this.quarterfinals,
      semifinals: this.semifinals,
      final: this.final,
      champion: this.champion,
      nextPlayerMatch: this.getPlayerNextMatch(),
    };
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.MatchRulesController = MatchRulesController;
  window.SnowCurling.TournamentBracket = TournamentBracket;
  window.SnowCurling.evaluateBoardScores = evaluateBoardScores;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MatchRulesController,
    TournamentBracket,
    evaluateBoardScores,
  };
}
