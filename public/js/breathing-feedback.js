// Movement and technique feedback for Deep Breathing.
// Turns the tracking results (breathing-pose.js) into a few gentle, supportive messages.
//
// Pure logic: no page elements, no camera. It's given numbers and returns a message or null,
// which keeps it easy to unit test (test/feedback.test.js runs it in Node).
//
// What it looks at, and what it does NOT claim:
// - Shoulders lifting toward the ears, or relaxing down. (Not breathing speed.)
// - Head/shoulder position shifting a lot from where the client started.
// - Mouth shape: closed while breathing in and holding, pursed lips while breathing out.
//   The face can't tell inhale from hold (the mouth is closed for both), so those two are
//   checked together. Nothing here guesses feelings or health.
(function (root) {

  // All the tuning numbers in one place. Adjust these after trying it on real people.
  const SETTINGS = {
    minVisibility: 0.6,        // body points (shoulders, ears) must be at least this certain
    smoothing: 0.25,           // 0–1: how much each new frame moves the smoothed value
    baselineSeconds: 2,        // how much recent data makes the starting baseline
    liftRatio: 0.88,           // neck gap below 88% of baseline = shoulders lifted
    relaxRatio: 1.06,          // neck gap above 106% of baseline = shoulders dropped/relaxed
    backDownRatio: 0.97,       // after a lift, back to 97% of baseline = shoulders down again
    positionShift: 0.35,       // head moved this far sideways (in shoulder widths) from baseline
    tiltShift: 0.12,           // shoulders tilted this much more than at baseline
    sustainSeconds: 2,         // a change must last this long before it counts
    positionSustainSeconds: 3,
    visibilityWindowSeconds: 5,// look at the last 5 s to decide if the camera can see the client
    minVisibleShare: 0.5,      // less than half the frames usable = ask to adjust the camera
    phaseSettleSeconds: 1,     // ignore the first second of each phase (people lag the cue)
    pursedScore: 0.35,         // mouthPucker/mouthFunnel above this = lips pursed
    openScore: 0.2,            // jawOpen above this = mouth open
    pursedSecondsNeeded: 1.5,  // pursed for at least this long during an exhale = a pursed exhale
    closedShareNeeded: 0.7,    // mouth closed for 70% of inhale + hold = breathing in through the nose
    minFaceShare: 0.6,         // a round only counts if the face was seen this much of the time
    gapBetweenMessages: 10,    // at least 10 s between any two messages
    sameMessageCooldown: 30,   // the same correction at most every 30 s
    positiveCooldown: 45,      // the same encouragement at most every 45 s
    roundsBeforeMouthTip: 2    // 2 rounds in a row before a breathing-technique tip
  };

  // Every message, gentle and practical. Order = priority when several apply at once.
  const MESSAGES = {
    camera: { text: 'Adjust your camera so your face and shoulders are visible.', positive: false },
    shoulders: { text: 'Let your shoulders drop and soften.', positive: false },
    position: { text: 'Find a comfortable, steady position.', positive: false },
    exhale: { text: 'Try breathing out through gently pursed lips, like blowing through a straw.', positive: false },
    inhale: { text: 'Breathe in gently through your nose.', positive: false },
    relaxed: { text: 'Nice, your shoulders have relaxed.', positive: true },
    goodExhale: { text: 'Good, slow exhale through pursed lips.', positive: true }
  };
  const PRIORITY = Object.keys(MESSAGES);

  const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const visible = (point, minimum) => Boolean(point) && point.visibility >= minimum
    && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;

  // ---------------------------------------------------------------------------
  // Measurements for one frame.
  // Landmark x is a fraction of the width and y a fraction of the height, so they're in
  // different units unless the frame is square. Multiplying x by the aspect ratio
  // (width ÷ height) puts both in "frame heights" before measuring distances.
  // Dividing by shoulder width then makes each number the same whether the client sits
  // close to the camera or far away.
  // ---------------------------------------------------------------------------
  function measure(pose, face, aspect, settings = SETTINGS) {
    const result = { body: null, mouth: null };
    const points = pose?.landmarks;
    if (points) {
      const [nose, leftEar, rightEar, leftShoulder, rightShoulder] = [0, 7, 8, 11, 12].map((i) => points[i]);
      const needed = [leftEar, rightEar, leftShoulder, rightShoulder];
      if (needed.every((point) => visible(point, settings.minVisibility))) {
        const x = (point) => point.x * aspect;
        const shoulderWidth = Math.hypot(x(leftShoulder) - x(rightShoulder), leftShoulder.y - rightShoulder.y);
        if (shoulderWidth > 0) {
          const shoulderMidX = (x(leftShoulder) + x(rightShoulder)) / 2;
          const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;
          const earMidY = (leftEar.y + rightEar.y) / 2;
          result.body = {
            // Gap from ears down to shoulders. Smaller = shoulders lifted toward the ears.
            neck: (shoulderMidY - earMidY) / shoulderWidth,
            // One shoulder higher than the other.
            tilt: (leftShoulder.y - rightShoulder.y) / shoulderWidth,
            // Nose left or right of the middle of the shoulders (leaning or turning away).
            headOffset: nose ? (x(nose) - shoulderMidX) / shoulderWidth : 0
          };
        }
      }
    }
    if (face?.mouth) {
      result.mouth = {
        pursed: Math.max(face.mouth.mouthPucker || 0, face.mouth.mouthFunnel || 0),
        open: face.mouth.jawOpen || 0
      };
    }
    return result;
  }

  // ---------------------------------------------------------------------------
  // The feedback "coach": call addFrame() for every tracking result.
  // ---------------------------------------------------------------------------
  function createFeedback(settings = SETTINGS) {
    let state;

    function reset() {
      state = {
        smooth: null,          // smoothed body measurements
        recent: [],            // [{ time, neck, tilt, headOffset }] for the baseline
        seen: [],              // [{ time, usable }] for the "can the camera see you" check
        baseline: null,        // { neck, tilt, headOffset } the client's comfortable start
        lifted: false,         // shoulders currently counted as lifted
        since: {},             // when each ongoing condition started
        positionOff: false,
        round: null,           // the per-round mouth check (see newRound())
        lastRound: -1,
        lastTime: null,
        streak: { notPursed: 0, open: 0, pursed: 0 },
        wants: {},             // message id → time it stops being worth showing
        lastShown: {},         // message id → time it was last shown
        lastAnyAt: -Infinity,
        counts: {
          frames: 0, bodyFrames: 0, faceFrames: 0,
          shoulderLiftEvents: 0, positionEvents: 0, remindersShown: 0,
          roundsObserved: 0, pursedExhaleRounds: 0, noseInhaleRounds: 0
        }
      };
    }
    reset();

    const newRound = () => ({ inhaleFrames: 0, inhaleFace: 0, inhaleClosed: 0, exhaleFrames: 0, exhaleFace: 0, pursedSeconds: 0 });

    // A condition must hold for a while before it counts ("sustained").
    function holds(name, isTrue, time, seconds) {
      if (!isTrue) {
        delete state.since[name];
        return false;
      }
      state.since[name] ??= time;
      return time - state.since[name] >= seconds;
    }

    // Ask for a message; it's shown on a later frame once the cooldowns allow.
    // ttl = how long it stays worth showing. One-off events default to a little longer than the
    // gap between messages, so they aren't lost just because another message went first.
    // Ongoing conditions pass ttl = 1 and ask again on every frame while they last.
    function want(id, time, ttl = settings.gapBetweenMessages + 2) {
      state.wants[id] = time + ttl;
    }

    // Pick the highest-priority message that's wanted and allowed right now.
    function nextMessage(time) {
      if (time - state.lastAnyAt < settings.gapBetweenMessages) return null;
      for (const id of PRIORITY) {
        if (!(state.wants[id] >= time)) continue;
        const cooldown = MESSAGES[id].positive ? settings.positiveCooldown : settings.sameMessageCooldown;
        if (time - (state.lastShown[id] ?? -Infinity) < cooldown) continue;
        delete state.wants[id];
        state.lastShown[id] = time;
        state.lastAnyAt = time;
        state.counts.remindersShown++;
        return { id, ...MESSAGES[id] };
      }
      return null;
    }

    // Baseline = the average of the last couple of seconds of body measurements.
    function takeBaseline() {
      const samples = state.recent;
      if (samples.length < 5 || samples[samples.length - 1].time - samples[0].time < settings.baselineSeconds * 0.75) return false;
      state.baseline = {
        neck: average(samples.map((s) => s.neck)),
        tilt: average(samples.map((s) => s.tilt)),
        headOffset: average(samples.map((s) => s.headOffset))
      };
      return true;
    }

    // Decide how the round that just ended went (mouth shape), and ask for tips or praise.
    function finishRound(time) {
      const round = state.round;
      state.round = newRound();
      if (!round) return;
      const faceShare = (round.inhaleFace + round.exhaleFace) / Math.max(1, round.inhaleFrames + round.exhaleFrames);
      if (round.inhaleFrames + round.exhaleFrames === 0 || faceShare < settings.minFaceShare) return; // not enough to judge
      state.counts.roundsObserved++;

      const pursed = round.pursedSeconds >= settings.pursedSecondsNeeded;
      const closed = round.inhaleFace > 0 && round.inhaleClosed / round.inhaleFace >= settings.closedShareNeeded;
      if (pursed) state.counts.pursedExhaleRounds++;
      if (closed) state.counts.noseInhaleRounds++;

      state.streak.notPursed = pursed ? 0 : state.streak.notPursed + 1;
      state.streak.open = closed ? 0 : state.streak.open + 1;
      state.streak.pursed = pursed ? state.streak.pursed + 1 : 0;
      if (state.streak.notPursed >= settings.roundsBeforeMouthTip) want('exhale', time);
      if (state.streak.open >= settings.roundsBeforeMouthTip) want('inhale', time);
      if (state.streak.pursed === 2) want('goodExhale', time);
    }

    // One tracking result.
    //   time     seconds (any steadily increasing clock)
    //   pose, face   from breathing-pose.js (either may be null)
    //   aspect   video width ÷ height
    //   models   { pose, face }: which models loaded. A model that couldn't load isn't
    //            counted against the client in the "can the camera see you" check.
    //   practice { active, round, phase, secondsIntoPhase }: where the breathing guide is.
    //            active = false during setup, the audio intro, pauses and the checkpoint.
    // Returns a message to show ({ id, text, positive }) or null.
    function addFrame({ time, pose, face, aspect, practice, models = { pose: true, face: true } }) {
      const dt = state.lastTime === null ? 0 : Math.min(time - state.lastTime, 0.5);
      state.lastTime = time;
      const { body, mouth } = measure(pose, face, aspect, settings);

      // Smoothing: an exponential moving average. Each frame nudges the value a little,
      // so one jittery frame can't trigger anything.
      if (body) {
        const a = settings.smoothing;
        state.smooth = state.smooth
          ? Object.fromEntries(Object.keys(body).map((key) => [key, state.smooth[key] + a * (body[key] - state.smooth[key])]))
          : { ...body };
        state.recent.push({ time, ...state.smooth });
        while (state.recent.length && time - state.recent[0].time > settings.baselineSeconds) state.recent.shift();
      }

      // Round changes (also when paused at the checkpoint) close the previous round's mouth check.
      if (practice.round !== state.lastRound) {
        if (state.lastRound >= 0) finishRound(time);
        else state.round = newRound();
        state.lastRound = practice.round;
      }
      if (!practice.active) return null; // nothing counted or shown outside active practice

      // No baseline from setup? Take it as soon as there's enough data.
      if (!state.baseline) takeBaseline();

      // Count frames for the tracking summary.
      state.counts.frames++;
      if (body) state.counts.bodyFrames++;
      if (mouth) state.counts.faceFrames++;

      // Can the camera see the client? Look at the last few seconds, not one frame.
      state.seen.push({ time, usable: (!models.pose || Boolean(body)) && (!models.face || Boolean(mouth)) });
      while (time - state.seen[0].time > settings.visibilityWindowSeconds) state.seen.shift();
      const windowFull = time - state.seen[0].time >= settings.visibilityWindowSeconds * 0.9;
      const usableShare = state.seen.filter((s) => s.usable).length / state.seen.length;
      if (windowFull && usableShare < settings.minVisibleShare) want('camera', time, 1);

      // Shoulders, compared with the client's own comfortable starting point.
      if (body && state.baseline && state.smooth) {
        const { neck, tilt, headOffset } = state.smooth;
        const base = state.baseline;
        if (!state.lifted && holds('lift', neck < base.neck * settings.liftRatio, time, settings.sustainSeconds)) {
          state.lifted = true;
          state.counts.shoulderLiftEvents++;
          want('shoulders', time);
        }
        if (state.lifted && holds('down', neck >= base.neck * settings.backDownRatio, time, 1.5)) {
          state.lifted = false;
          delete state.wants.shoulders;
          want('relaxed', time);
        }
        // Dropping the shoulders below where they started: praise it, and make it the new normal
        // so later lifts are measured from the relaxed position.
        if (holds('relax', neck > base.neck * settings.relaxRatio, time, settings.sustainSeconds)) {
          base.neck = neck;
          delete state.since.relax;
          want('relaxed', time);
        }
        if (state.lifted) want('shoulders', time, 1);

        const moved = Math.abs(headOffset - base.headOffset) > settings.positionShift
          || Math.abs(tilt - base.tilt) > settings.tiltShift;
        if (holds('position', moved, time, settings.positionSustainSeconds)) {
          if (!state.positionOff) state.counts.positionEvents++;
          state.positionOff = true;
          want('position', time, 1);
        } else if (!moved) {
          state.positionOff = false;
        }
      }

      // Mouth shape for this phase, after the first settling second.
      const round = state.round;
      if (round && practice.secondsIntoPhase >= settings.phaseSettleSeconds) {
        if (practice.phase === 'exhale') {
          round.exhaleFrames++;
          if (mouth) {
            round.exhaleFace++;
            if (mouth.pursed >= settings.pursedScore) round.pursedSeconds += dt;
          }
        } else if (practice.phase === 'inhale' || practice.phase === 'hold') {
          round.inhaleFrames++;
          if (mouth) {
            round.inhaleFace++;
            if (mouth.open < settings.openScore) round.inhaleClosed++;
          }
        }
      }

      // Keep the first round quiet: the client is still settling in.
      if (practice.round < 1) return null;
      return nextMessage(time);
    }

    // Numbers for the session summary (Phase 7). Percentages are whole numbers, or null if no data.
    function summary() {
      const { counts } = state;
      const percent = (part) => (counts.frames ? Math.round((part / counts.frames) * 100) : null);
      return {
        bodyTrackedPercent: percent(counts.bodyFrames),
        faceTrackedPercent: percent(counts.faceFrames),
        shoulderLiftEvents: counts.shoulderLiftEvents,
        positionEvents: counts.positionEvents,
        remindersShown: counts.remindersShown,
        roundsObserved: counts.roundsObserved,
        pursedExhaleRounds: counts.pursedExhaleRounds,
        noseInhaleRounds: counts.noseInhaleRounds
      };
    }

    // Before practice starts, keep a running body baseline from setup frames.
    function observeSetup({ time, pose, face, aspect, models }) {
      addFrame({ time, pose, face, aspect, models, practice: { active: false, round: -1, phase: null, secondsIntoPhase: 0 } });
    }

    return { addFrame, observeSetup, takeBaseline, summary, reset, hasBaseline: () => Boolean(state.baseline) };
  }

  const api = { createFeedback, measure, SETTINGS, MESSAGES };
  // Works in the browser (window.BreathingFeedback) and in Node tests (require()).
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BreathingFeedback = api;
})(typeof window !== 'undefined' ? window : globalThis);
