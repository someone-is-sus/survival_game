/* HOLDFAST — screen flow and the main game controller. */
(function () {
  'use strict';
  const HF = window.HF;
  HF.game = {
    run: null, paused: false, screen: 'title', mapSite: 'diner',
    mapPrep: { extraBandage: false, rifle: false }, selectedFacility: 'workshop',
    successorId: null, modalKind: null, helpFromPause: false
  };
  const Main = (HF.Main = {});
  const S = () => HF.State;

  Main.boot = function () {
    HF.Audio.enabled = true;
    HF.State.load();
    if (HF.State.state && HF.State.state.settings && HF.State.state.settings.sound === false) HF.Audio.enabled = false;
    HF.UI.initEvents();
    HF.Driving.init();
    HF.Scavenge.init();
    HF.MapView.init();
    HF.UI.showScreen('title');
    HF.UI.renderTitle();

    // First gesture unlocks audio on iPhone.
    document.addEventListener('pointerdown', () => HF.Audio.unlock(), { passive: true });
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (HF.UI.modalOpen()) { HF.UI.closeModal(); ev.preventDefault(); }
        else if (HF.game.screen !== 'title') { Main.pause(); ev.preventDefault(); }
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        HF.Driving.clearInput();
        HF.Scavenge.keys = {}; HF.Scavenge.joy = { x: 0, y: 0, mag: 0 };
        if (!HF.game.paused && (HF.game.screen === 'scavenge' || HF.game.screen === 'drive') && !HF.UI.modalOpen()) Main.pause();
      }
    });
    window.addEventListener('resize', () => {
      if (HF.game.screen === 'drive' || HF.game.screen === 'scavenge') { try { HF.Driving.resize(); HF.Scavenge.resize(); } catch (e) {} }
    });
  };

  Main.stopLoops = function () {
    try { HF.Driving.stop(); } catch (e) {}
    try { HF.Scavenge.stop(); } catch (e) {}
    try { HF.MapView.stop(); } catch (e) {}
  };

  Main.requestNewGame = function () {
    if (HF.State.hasSave()) HF.UI.openConfirmNew();
    else Main.newGameDirect(false);
  };

  Main.newGameDirect = function (fromConfirm) {
    HF.UI.closeModalSilent();
    HF.game.paused = false;
    Main.stopLoops();
    HF.State.clearSave();
    HF.State.newGame();
    HF.game.run = null;
    HF.game.mapSite = 'diner';
    HF.game.mapPrep = { extraBandage: false, rifle: false };
    HF.game.selectedFacility = 'workshop';
    HF.game.successorId = null;
    HF.Audio.enabled = HF.State.state.settings.sound !== false;
    HF.Audio.setEnabled(HF.Audio.enabled);
    HF.UI.showScreen('base');
    HF.UI.renderBase();
    HF.Audio.play('pickup');
    HF.UI.toast('Day 1. Six survivors. One truck. Hold fast.', 'good');
  };

  Main.continueGame = function () {
    if (!HF.State.load()) { HF.UI.toast('No saved community found.', 'warn'); HF.UI.renderTitle(); return; }
    HF.UI.closeModalSilent();
    HF.game.paused = false;
    Main.stopLoops();
    HF.game.run = null;
    HF.game.mapPrep = { extraBandage: false, rifle: false };
    HF.game.selectedFacility = HF.game.selectedFacility || 'workshop';
    const st = HF.State.state;
    HF.Audio.enabled = st.settings.sound !== false;
    HF.Audio.setEnabled(HF.Audio.enabled);
    if (st.phase === 'memorial' && st.pendingMemorial) {
      HF.UI.showScreen('memorial'); HF.UI.renderMemorial();
    } else {
      st.phase = 'base';
      HF.UI.showScreen('base'); HF.UI.renderBase();
    }
    HF.Audio.play('ui');
  };

  Main.openHome = function () {
    if (!HF.State.state) return;
    if (HF.UI.modalOpen()) return;
    HF.MapView.stop();
    if (HF.game.screen === 'drive' || HF.game.screen === 'scavenge') return;
    HF.UI.showScreen('base');
    HF.UI.renderBase();
  };

  Main.openMap = function () {
    if (!HF.State.state) return;
    if (HF.UI.modalOpen()) return;
    if (HF.game.screen === 'drive' || HF.game.screen === 'scavenge') return;
    HF.game.mapPrep = { extraBandage: false, rifle: false };
    HF.UI.showScreen('map');
    HF.UI.renderMap();
    HF.MapView.resize();
    HF.MapView.start();
  };

  Main.startRun = function (siteId) {
    const st = HF.State.state; if (!st || HF.game.run) return;
    if (HF.UI.modalOpen()) return;
    if (HF.game.screen !== 'map') return;
    const prep = HF.State.prepareLoadout(HF.game.mapPrep);
    if (prep.errors.length) { HF.Audio.play('ui'); HF.UI.toast(prep.errors[0], 'warn'); return; }
    // Safe base snapshot for pause > abandon or an app restart during the run.
    HF.State.save();
    const run = HF.State.depart(siteId, HF.game.mapPrep);
    if (run.error) { HF.Audio.play('ui'); HF.UI.toast(run.error, 'warn'); return; }
    HF.MapView.stop();
    HF.game.run = run;
    st.phase = 'drive';
    HF.UI.showScreen('drive');
    HF.UI.refreshTopbars();
    HF.Driving.start('out', Main.arriveAtSite, Main.failRun);
  };

  Main.arriveAtSite = function () {
    const run = HF.game.run; if (!run) return;
    run.dir = 'scav';
    HF.State.state.phase = 'scavenge';
    HF.UI.showScreen('scavenge');
    HF.UI.refreshTopbars();
    HF.Scavenge.start(run, Main.leaveSite, Main.survivorDied);
  };

  Main.leaveSite = function () {
    const run = HF.game.run; if (!run) return;
    run.dir = 'home';
    HF.State.state.phase = 'drive';
    HF.UI.showScreen('drive');
    HF.UI.refreshTopbars();
    HF.Driving.start('home', Main.completeRunTrip, Main.failRun);
  };

  Main.completeRunTrip = function () {
    const run = HF.game.run; if (!run) return;
    const report = HF.State.completeRun(run);
    HF.game.run = null;
    HF.UI.showScreen('base');
    HF.UI.renderBase();
    HF.UI.showReport(report);
    HF.Audio.play('complete');
  };

  Main.failRun = function (reason) {
    const run = HF.game.run; if (!run) return;
    const report = HF.State.failRun(run, reason);
    HF.game.run = null;
    HF.UI.showScreen('base');
    HF.UI.renderBase();
    HF.UI.showReport(report);
    HF.Audio.play('crash');
  };

  Main.survivorDied = function (cause) {
    const run = HF.game.run; if (!run) return;
    const pending = HF.State.handleDeath(run, cause);
    HF.game.run = null;
    if (!pending) { HF.UI.showScreen('title'); HF.UI.renderTitle(); return; }
    HF.UI.showScreen('memorial');
    HF.UI.renderMemorial();
  };

  Main.resolveMemorial = function () {
    const id = HF.game.successorId || (HF.State.state && HF.State.state.survivors[0] && HF.State.state.survivors[0].id);
    const res = HF.State.resolveMemorial(id);
    if (!res.ok) { HF.UI.toast(res.msg || 'Pick a living survivor.', 'warn'); return; }
    HF.UI.closeModalSilent();
    HF.game.paused = false;
    HF.game.successorId = null;
    HF.UI.showScreen('base');
    HF.UI.renderBase();
    HF.Audio.play('select');
    HF.UI.toast(`${res.survivor.name.split(' ')[0]} takes control. Hold fast.`, 'good');
  };

  Main.endDay = function () {
    const st = HF.State.state; if (!st || HF.game.run) return;
    if (HF.UI.modalOpen()) return;
    const report = HF.State.advanceDay();
    HF.UI.renderBase();
    HF.UI.showReport({ title: 'Morning report', kicker: `Morning report · Day ${report.day}`, lines: report.report, changes: report.changes });
    HF.Audio.play('complete');
  };

  Main.pause = function () {
    if (!HF.State.state || HF.game.screen === 'title') return;
    if (HF.UI.modalOpen()) {
      if (HF.game.modalKind === 'pause') { HF.UI.closeModal(); }
      return;
    }
    HF.game.paused = true;
    HF.Audio.play('ui');
    HF.UI.openPause();
  };

  Main.onModalClosed = function () {
    HF.game.paused = false;
    HF.game.modalKind = null;
  };

  Main.exitToTitle = function () {
    const inRun = !!HF.game.run || HF.game.screen === 'drive' || HF.game.screen === 'scavenge';
    Main.stopLoops();
    if (inRun) {
      HF.game.run = null;
      HF.State.load(); // restores the safe base snapshot taken before departure
      HF.UI.toast('Run abandoned. No supplies were spent.', 'info');
    } else if (HF.State.state) {
      HF.State.save();
    }
    HF.UI.closeModalSilent();
    HF.game.paused = false;
    HF.UI.showScreen('title');
    HF.UI.renderTitle();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', Main.boot);
  else Main.boot();
})();
