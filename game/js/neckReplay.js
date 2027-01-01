/* Replay the first five ends with the production rules and physics. */
(function(SC){
  SC.replayOpeningEnds=function(game){
    const cfg=game.config, dt=cfg.PHYSICS.fixedDt;
    const physics=new SC.CurlingPhysicsEngine(cfg);
    const ai=new SC.CurlingAiSkip(physics,cfg);
    const rules=new SC.MatchRulesController(cfg);
    // Starting at Beacon Cove takes the match to Pine Lodge in the sixth end.
    rules.resetMatch({levelIndex:3,totalEnds:cfg.LEVELS.length,initialHammer:'player'});
    for(let level=3;level<cfg.LEVELS.length;level++){
      const world=physics.resetWorld(level,1);
      let k=0;
      while(rules.end.status==='playing'){
        const team=rules.getCurrentTurnTeam();
        const a=ai.plan(team,'draw',((k*7+level*2+1)%13-6)*.34,(k%3)*.71-.34,0,null,2);
        rules.registerThrowLaunched(team);
        physics.launchStone({...a,id:String(++k),consumeSnow:true});
        for(let t=0;t<2500 && physics.isAnyStoneMoving();t++){
          rules.handlePhysicsEvents(physics.stepFixed(dt,world,[],{drainSnow:true}));
        }
        if(physics.isAnyStoneMoving())throw new Error('Opening delivery still moving');
        rules.onTurnSettled(world);
      }
      rules.advanceToNextEnd((level+1)%cfg.LEVELS.length);
    }
    game.rules.match=rules.match;
    game.rules.end=rules.end;
  };
})(window.SnowCurling);
