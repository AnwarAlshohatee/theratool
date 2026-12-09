// Optional camera preview for Deep Breathing.
// Uses navigator.mediaDevices.getUserMedia() to show the client's own camera on the page.
// Nothing is recorded or uploaded: the video only goes into a <video> element on this page.
// The breathing timer never waits on this file, so the exercise works with or without it.
// Wrapped so its names don't clash with the other scripts on the page.
(() => {

  // Friendly text for each state. 'tone' picks the status dot colour in the template.
  const STATES = {
    off: { tone: 'off', text: 'Camera off' },
    requesting: { tone: 'busy', text: 'Asking for camera permission…' },
    on: { tone: 'on', text: 'Camera on · nothing is recorded or saved' },
    denied: { tone: 'warn', text: 'Camera access was blocked. You can keep breathing without it, or allow the camera in your browser’s site settings and try again.' },
    missing: { tone: 'warn', text: 'No camera was found on this device.' },
    busy: { tone: 'warn', text: 'The camera couldn’t start. Another app may be using it, or it may be turned off in your device’s privacy settings.' },
    unsupported: { tone: 'warn', text: 'This browser can’t share the camera here. It needs a secure (https) page.' },
    error: { tone: 'warn', text: 'The camera couldn’t start. You can keep breathing without it.' }
  };

  // Turn a getUserMedia error into one of the states above.
  // error.name is a standard DOMException name, the same in every browser.
  function stateForError(error) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'denied';
    if (error.name === 'NotFoundError') return 'missing';
    // NotReadableError: the browser has permission, but the OS/driver couldn't open the camera
    // (another app has it, Windows camera privacy is off, or the driver refused the settings).
    if (error.name === 'NotReadableError') return 'busy';
    return 'error';
  }

  // Ask for the camera. Some webcams (often on Windows) fail with NotReadableError or
  // OverconstrainedError when given size hints, so if that happens, try once more with
  // the simplest request: "any camera".
  //
  // If that still fails, the browser's default camera may be one that can't start, for example a
  // "virtual camera" from NVIDIA Broadcast or OBS whose app isn't running. Then try every camera
  // on the device, one at a time, by its deviceId.
  //
  // deviceId (optional): a specific camera the client picked from the list. Then only that
  // camera is tried, since falling back to a different one would ignore their choice.
  async function openStream(deviceId) {
    if (deviceId) {
      return navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    }
    // facingMode 'user' = the front (selfie) camera on phones and tablets; computers ignore it.
    const preferred = { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
    try {
      return await navigator.mediaDevices.getUserMedia(preferred);
    } catch (error) {
      if (error.name !== 'NotReadableError' && error.name !== 'OverconstrainedError') throw error;
      console.warn('Camera: retrying without size hints after', error.name, error.message);
    }
    try {
      return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    } catch (error) {
      if (error.name !== 'NotReadableError') throw error;
      return tryEachCamera(error);
    }
  }

  // enumerateDevices() lists cameras, mics and speakers; keep only cameras ('videoinput').
  // Names (labels) are only filled in after permission is granted, which it has been by now.
  async function tryEachCamera(firstError) {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter((device) => device.kind === 'videoinput');
    console.warn('Camera: default failed, trying each camera:', cameras.map((camera) => camera.label || '(unnamed)'));
    for (const camera of cameras) {
      try {
        // exact: use this camera or fail; don't let the browser swap in the default again.
        return await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: camera.deviceId } }, audio: false });
      } catch (error) {
        console.warn('Camera: could not start', camera.label || '(unnamed)', '-', error.name);
      }
    }
    throw firstError; // none worked: report the original reason
  }

  // video:    the <video> element for the preview
  // onChange: called with (stateName, { tone, text }) whenever the camera state changes
  function createCamera(video, onChange) {
    let stream = null;  // the live MediaStream while the camera is on
    let request = 0;    // counts start() calls, so a late answer to an old request is ignored
    let state = 'off';
    let used = false;   // true if the camera was on at any point (saved with the session later)

    function setState(name) {
      state = name;
      onChange(name, STATES[name]);
    }

    // deviceId is optional: leave it out to use the default (front) camera.
    async function start(deviceId) {
      if (stream) return true;
      // Older browsers, or plain http on a non-localhost address, have no mediaDevices.
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unsupported');
        return false;
      }
      const thisRequest = ++request;
      setState('requesting');
      let newStream;
      try {
        // Front camera at 720p: most webcams only show their full, widest view at 16:9.
        // audio: false, because the microphone is never needed.
        newStream = await openStream(deviceId);
      } catch (error) {
        // Log the real reason so it can be checked in DevTools → Console.
        console.warn('Camera could not start:', error.name, error.message);
        if (thisRequest === request) setState(stateForError(error));
        return false;
      }

      // If stop() was pressed while the permission prompt was open, release it right away.
      if (thisRequest !== request) {
        newStream.getTracks().forEach((track) => track.stop());
        return false;
      }
      stream = newStream;
      video.srcObject = stream; // show the live stream; no file or URL is created
      used = true;
      setState('on');
      // The camera itself is working at this point. play() can still be rejected
      // (e.g. interrupted), but that isn't a camera problem, so it's only logged.
      // The video is muted, so browsers allow it to play without a click.
      video.play().catch((error) => console.warn('Camera preview play() was interrupted:', error.name));
      return true;
    }

    // Release the camera. Stopping every track is what turns the camera light off.
    function stop() {
      request++; // cancels any start() still waiting on the permission prompt
      if (stream) stream.getTracks().forEach((track) => track.stop());
      stream = null;
      video.srcObject = null;
      if (state === 'on' || state === 'requesting') setState('off');
    }

    // The live video track's current settings (which camera, which way it faces, its size).
    const settings = () => stream?.getVideoTracks()[0]?.getSettings() || {};

    // Every camera on the device, e.g. front and back on a phone, or built-in and USB on a laptop.
    // Names (labels) are only filled in once camera permission has been granted.
    async function listCameras() {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((device) => device.kind === 'videoinput')
        .map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` }));
    }

    // Change to another camera: release the current one first (a phone can't run two at once).
    async function switchTo(deviceId) {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      stream = null;
      return start(deviceId);
    }

    return {
      start,
      stop,
      switchTo,
      listCameras,
      isOn: () => Boolean(stream),
      wasUsed: () => used,
      currentDeviceId: () => settings().deviceId,
      // Only a back camera ('environment') should NOT be mirrored. Most laptop webcams
      // don't report facingMode at all, so anything else is treated as a selfie camera.
      facesUser: () => settings().facingMode !== 'environment',
      video
    };
  }

  window.BreathingCamera = { createCamera };
})();
