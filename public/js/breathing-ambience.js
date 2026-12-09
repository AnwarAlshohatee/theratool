// Soothing background sound for Deep Breathing.
// Optional, looped, and quiet by default. It never controls the timing: the breathing
// guide runs on its own clock, so if the sound fails to load the exercise carries on.
//
// Volume goes through the Web Audio API (a "GainNode") rather than audio.volume, because
// iPhones and iPads ignore audio.volume: the slider would do nothing there. A gain node
// works everywhere and can fade smoothly, so the sound never starts or stops abruptly.
// Wrapped so its names don't clash with the other scripts on the page.
(() => {

  const FADE_SECONDS = 2;

  // audio:  the <audio> element (with loop)
  // volume: starting level from 0 to 1
  function createAmbience(audio, volume) {
    let context = null; // AudioContext: created on the first click (browsers require a user action)
    let gain = null;    // the volume knob in the Web Audio graph
    let level = volume; // chosen volume, 0–1
    let muted = false;
    let playing = false;
    let played = false; // true once it has actually played (saved with the session)
    let pauseTimer;

    // Connect: <audio> → gain (volume) → speakers. Only once per page.
    function connect() {
      if (context) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return; // very old browser: fall back to audio.volume below
      context = new AudioContext();
      gain = context.createGain();
      gain.gain.value = 0;
      context.createMediaElementSource(audio).connect(gain).connect(context.destination);
    }

    // Glide to a volume over a few seconds (or set it straight away when seconds is 0).
    function rampTo(target, seconds = FADE_SECONDS) {
      if (!gain) {
        audio.volume = target;
        return;
      }
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(target, now + seconds);
    }

    const audibleLevel = () => (muted ? 0 : level);

    return {
      // Call from a click. Fades in from silence. Resolves true if it plays, false if not.
      async play() {
        clearTimeout(pauseTimer);
        try {
          connect();
          await context?.resume(); // a context starts "suspended" until a user action
          if (!gain) audio.volume = 0;
          await audio.play();
          playing = true;
          played = true;
          rampTo(audibleLevel());
          return true;
        } catch (error) {
          console.warn('Background sound could not play:', error.name);
          playing = false;
          return false;
        }
      },
      // Fade out, then pause, so it doesn't cut off sharply.
      pause() {
        if (!playing) return;
        playing = false;
        rampTo(0, 0.6);
        pauseTimer = setTimeout(() => audio.pause(), 650);
      },
      // End of the exercise: fade out, then rewind for next time.
      stop() {
        this.pause();
        pauseTimer = setTimeout(() => { audio.pause(); audio.currentTime = 0; }, 650);
      },
      setVolume(value) {
        level = Math.min(1, Math.max(0, value));
        if (playing) rampTo(audibleLevel(), 0.15); // short glide so dragging the slider sounds smooth
      },
      setMuted(value) {
        muted = value;
        if (playing) rampTo(audibleLevel(), 0.3);
      },
      isMuted: () => muted,
      isPlaying: () => playing,
      wasPlayed: () => played
    };
  }

  window.BreathingAmbience = { createAmbience };
})();
