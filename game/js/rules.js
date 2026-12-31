// Match rules, equal throws, closest stones, extra ends and the 12-team cup.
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

function evaluateBoardScores(world, lockedSinkPoints, config) {
  const S = config.SHEET;
  const result = {
    player: { sinkCount: 0, sinkPts: 0, innerCount: 0, innerPts: 0, outerCount: 0, outerPts: 0, total: 0, closestDist: Infinity },
    ai: { sinkCount: 0, sinkPts: 0, innerCount: 0, innerPts: 0, outerCount: 0, outerPts: 0, total: 0, closestDist: Infinity },
  };

  // Only the first sink owns the button, even if importing a conflicting history.
  const locked = world.sunkHistory[0]?.team ||
    ['player','ai'].find(team=>lockedSinkPoints?.[team]);
  const rocks = world.stones.filter(s => s.state === 'active')
    .map(s => ({ team: s.team, d: Math.hypot(s.x, s.z) }))
    .filter(s => s.d <= S.outerRingRadius + S.stoneRadius);
  if (locked) rocks.push({ team: locked, d: -1 });
  for (const team of ['player', 'ai']) {
    const b = result[team];
    b.closestDist = Math.min(...rocks.filter(r => r.team === team).map(r => r.d));
  }
  for (const {team, d} of rocks) {
    const b = result[team];
    const zone = d < 0 ? 'sink' : d <= S.innerRingRadius ? 'inner' : 'outer';
    b[zone + 'Count']++;
    if (d < result[team === 'ai' ? 'player' : 'ai'].closestDist - 1e-7) {
      b[zone + 'Pts']++;
      b.total++;
    }
  }
  if (locked) result[locked].closestDist = 0;
  return result;
}

class MatchRulesController {
  constructor(configOverride) {
    this.config = resolveRulesConfig(configOverride);
    if (!this.config) {
      throw new Error('MatchRulesController requires SNOW_CONFIG');
    }
    this.ruleMode = this.config.GAME_META.defaultRuleMode;
    this.resetMatch({ levelIndex: 0, totalEnds: this.config.GAME_META.defaultEndsPerMatch });
  }

  setRuleMode() {
    return this.ruleMode = 'points';
  }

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
      snowDepleted: false,
      lastPairActive: false,
      status: 'playing', // 'playing' | 'settled'
      summary: null,
    };
    return this.end;
  }

  getCurrentTurnTeam() {
    return this.end.currentTurn;
  }

  registerThrowLaunched(team) {
    this.end.throwsTaken[team]++;
    this.end.stonesLeft[team]--;
  }

  handlePhysicsEvents(events) {
    const sink = events.find(e => e.type === 'sink');
    if (sink && !this.end.lockedTeam) {
      this.end.lockedTeam = sink.team;
      this.end.lockedSinkPoints[sink.team] = 1;
    }
  }

  onTurnSettled(world) {
    const pThrows = this.end.throwsTaken.player;
    const aThrows = this.end.throwsTaken.ai;
    const maxPerTeam = this.config.RULES.stonesPerTeam;

    if (world.snowLevel <= 1e-6 && !this.end.snowDepleted) {
      this.end.snowDepleted = true;
      this.end.lastPairActive = true;
    }

    if (this.end.snowDepleted) {
      if (pThrows !== aThrows) {

        const laggingTeam = pThrows < aThrows ? 'player' : 'ai';
        this.end.currentTurn = laggingTeam;
        this.end.lastPairActive = true;
        return {
          action: 'next-turn',
          nextTeam: laggingTeam,
          lastPairEqualizer: true,
          message: `LAST PAIR · ${this.config.TEAMS[laggingTeam].label} has one throw left.`,
        };
      }

      return this.finalizeEnd(world, { reason: 'snow-depleted-equalized' });
    }

    if (pThrows >= maxPerTeam && aThrows >= maxPerTeam) {
      return this.finalizeEnd(world, { reason: 'all-stones-played' });
    }

    const nextTeam = this.end.currentTurn === 'player' ? 'ai' : 'player';
    this.end.currentTurn = nextTeam;
    return {
      action: 'next-turn',
      nextTeam,
      lastPairEqualizer: false,
      message: `${this.config.TEAMS[nextTeam].label} to throw`,
    };
  }

  finalizeEnd(world, options = {}) {
    const breakdown = evaluateBoardScores(world, this.end.lockedSinkPoints, this.config);
    const pScore = breakdown.player.total;
    const aScore = breakdown.ai.total;

    let winner = options.forcedWinner || null;
    if (!winner) {
      if (pScore > aScore) winner = 'player';
      else if (aScore > pScore) winner = 'ai';
    }

    return this.commitSettledEnd(winner, breakdown, options.reason || 'points');
  }

  commitSettledEnd(winner, breakdown, reason) {
    this.end.status = 'settled';
    const pEnd = breakdown.player.total;
    const aEnd = breakdown.ai.total;

    const awardedPlayer = pEnd, awardedAi = aEnd;
    this.match.matchScore.player += awardedPlayer;
    this.match.matchScore.ai += awardedAi;

    const nextHammer = !winner ? this.end.hammer : winner === 'player' ? 'ai' : 'player';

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

    const endsDone = this.match.currentEnd >= this.match.totalEnds;
    let matchComplete = false;
    let matchWinner = null;
    if (endsDone) {
      if (this.match.matchScore.player !== this.match.matchScore.ai) {
        matchComplete = true;
        matchWinner = this.match.matchScore.player > this.match.matchScore.ai ? 'player' : 'ai';
        this.match.matchWinner = matchWinner;
      } else {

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

class TournamentBracket {
  constructor(configOverride, rng) {
    this.config = resolveRulesConfig(configOverride);
    this.rng = rng || (typeof SeededRng !== 'undefined' ? new SeededRng(2026) : null);
    this.reset();
  }

  reset() {
    const teams = this.config.TOURNAMENT_TEAMS;
    const bySeed = (s) => teams.find((t) => t.seed === s);

    this.playIn = [
      { id: 'PI-1', home: bySeed(8), away: bySeed(9), winner: null, score: null },
      { id: 'PI-2', home: bySeed(5), away: bySeed(12), winner: null, score: null },
      { id: 'PI-3', home: bySeed(7), away: bySeed(10), winner: null, score: null },
      { id: 'PI-4', home: bySeed(6), away: bySeed(11), winner: null, score: null },
    ];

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

  getPlayerNextMatch() {
    if (this.champion) return null;
    const rounds = [
      { stage: 'qf', label: 'Quarterfinal', matches: this.quarterfinals, levelIdx: 1 },
      { stage: 'sf', label: 'Semifinal', matches: this.semifinals, levelIdx: 5 },
      { stage: 'final', label: 'Final', matches: [this.final], levelIdx: 7 },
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
