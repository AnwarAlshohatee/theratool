// Body and face tracking for Deep Breathing, with two MediaPipe models:
//   - Pose Landmarker (Lite): 33 body points. We use the shoulders, ears and nose.
//   - Face Landmarker: 478 face points, plus "blendshapes": 0–1 scores for face shapes,
//     e.g. mouthPucker (lips pushed forward, like blowing through a straw) or jawOpen.
//
// How it works, in short:
// - Each model is pretrained: it has already learned to find those points in a picture.
// - "Inference" = running a model on one video frame to get the points back.
// - Everything runs in this browser tab (WebAssembly + the GPU). No video leaves the device.
// - Each landmark has x and y from 0 to 1 (a fraction of the frame's width and height),
//   a z for depth, and (for the body) "visibility": how sure the model is the point is in view.
//
// Kept separate from the breathing timer: it runs on its own requestAnimationFrame loop, and
// the timer works out its position from the clock, so a slow frame here can't push it off pace.
// Wrapped so its names don't clash with the other scripts on the page.
(() => {

  // Body landmark numbers from the MediaPipe docs (the "pose landmark model" diagram).
  const POINT = {
    nose: 0, leftEar: 7, rightEar: 8,
    leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14,
    leftWrist: 15, rightWrist: 16
  };

  // Body lines to draw. Shoulders and arms only: the camera is usually close up.
  const LINES = [
    [POINT.leftShoulder, POINT.rightShoulder],
    [POINT.leftShoulder, POINT.leftElbow], [POINT.leftElbow, POINT.leftWrist],
    [POINT.rightShoulder, POINT.rightElbow], [POINT.rightElbow, POINT.rightWrist]
  ];
  const DOTS = [POINT.leftShoulder, POINT.rightShoulder, POINT.leftElbow, POINT.rightElbow, POINT.leftWrist, POINT.rightWrist];

  // Face mesh points around the outside of the lips, in order, so they can be joined into a loop.
  const LIP_OUTLINE = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];

  // The only blendshapes we read: they describe the mouth's shape, nothing else.
  // (Others, like smiles or frowns, are ignored on purpose: we don't guess feelings.)
  const MOUTH_SHAPES = ['mouthPucker', 'mouthFunnel', 'jawOpen', 'mouthClose'];

  // A body point only counts if the model is at least this sure it's visible.
  const MIN_VISIBILITY = 0.5;
  // Run a model at most ~15 times a second (taking turns, so each one ~7–8 times a second).
  const MIN_MS_BETWEEN_RUNS = 66;

  const isVisible = (point, minimum = MIN_VISIBILITY) => Boolean(point) && point.visibility >= minimum
    && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;

  // Turn MediaPipe's list of { categoryName, score } into { mouthPucker: 0.7, ... }.
  function readMouthShapes(categories) {
    const shapes = {};
    for (const { categoryName, score } of categories) {
      if (MOUTH_SHAPES.includes(categoryName)) shapes[categoryName] = score;
    }
    return shapes;
  }

  // options:
  //   video, canvas   the camera <video> and the <canvas> drawn on top of it
  //   assets          { bundleUrl, wasmUrl, poseModelUrl, faceModelUrl }
  //   onStatus(name)  'loading' | 'tracking' | 'error'
  //   onResult(data)  after every run: { pose, face }, each null if not found (or model unavailable)
  //                   pose = { landmarks }, face = { landmarks, mouth: { mouthPucker, ... } }
  function createPoseTracker({ video, canvas, assets, onStatus, onResult }) {
    const ctx = canvas.getContext('2d');
    let poseModel = null;   // loaded models, ready for inference (null if one couldn't load)
    let faceModel = null;
    let loading = null;     // the Promise while loading, so it only loads once
    let running = false;
    let frameId = 0;
    let lastRunAt = 0;
    let lastVideoTime = -1;
    let nextModel = 'pose'; // which model runs next: they take turns
    let latest = { pose: null, face: null };

    // Load MediaPipe and both models (once). Around 25 MB in total, so this only
    // happens when the client turns the camera on. If one model fails, keep the other.
    function load() {
      loading ||= (async () => {
        // import() loads the ES module version of MediaPipe from this server.
        const { FilesetResolver, PoseLandmarker, FaceLandmarker } = await import(assets.bundleUrl);
        const wasm = await FilesetResolver.forVisionTasks(assets.wasmUrl);

        // The GPU is much faster. Some devices don't support it, so fall back to the CPU.
        async function create(Task, modelUrl, extra) {
          const options = (delegate) => ({
            baseOptions: { modelAssetPath: modelUrl, delegate },
            runningMode: 'VIDEO', // video mode uses earlier frames to track smoothly
            ...extra
          });
          try {
            return await Task.createFromOptions(wasm, options('GPU'));
          } catch (error) {
            console.warn('Tracking: GPU unavailable, using CPU.', error);
            return Task.createFromOptions(wasm, options('CPU'));
          }
        }

        // allSettled waits for both, and tells us which worked, instead of failing on the first error.
        const [pose, face] = await Promise.allSettled([
          create(PoseLandmarker, assets.poseModelUrl, { numPoses: 1 }),
          create(FaceLandmarker, assets.faceModelUrl, { numFaces: 1, outputFaceBlendshapes: true })
        ]);
        poseModel = pose.status === 'fulfilled' ? pose.value : null;
        faceModel = face.status === 'fulfilled' ? face.value : null;
        if (!poseModel) console.warn('Tracking: body model unavailable.', pose.reason);
        if (!faceModel) console.warn('Tracking: face model unavailable.', face.reason);
        if (!poseModel && !faceModel) throw new Error('No tracking model could load.');
      })();
      return loading;
    }

    // Body: first (only) person's 33 points, or null.
    function runPose(now) {
      const result = poseModel.detectForVideo(video, now);
      latest.pose = result.landmarks[0] ? { landmarks: result.landmarks[0] } : null;
    }

    // Face: first (only) face's points and mouth shape scores, or null.
    function runFace(now) {
      const result = faceModel.detectForVideo(video, now);
      const landmarks = result.faceLandmarks[0];
      latest.face = landmarks
        ? { landmarks, mouth: readMouthShapes(result.faceBlendshapes[0]?.categories || []) }
        : null;
    }

    // One step of the loop: run one model on the newest video frame, then draw and report.
    function step(now) {
      if (!running) return;
      frameId = requestAnimationFrame(step);
      // Skip if it's too soon, the video isn't ready, or there's no new frame since last time.
      if (now - lastRunAt < MIN_MS_BETWEEN_RUNS) return;
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
      lastRunAt = now;
      lastVideoTime = video.currentTime;

      // Take turns, skipping a model that isn't available. The timestamp must always increase.
      const usePose = poseModel && (nextModel === 'pose' || !faceModel);
      if (usePose) runPose(now);
      else runFace(now);
      nextModel = usePose ? 'face' : 'pose';

      draw();
      onResult({ ...latest });
    }

    // Draw on the canvas. It has the same pixel size as the video, so a landmark's
    // x/y fraction times the width/height lands on the right spot.
    function draw() {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      const { width, height } = canvas;
      const at = (point) => [point.x * width, point.y * height];
      ctx.clearRect(0, 0, width, height);
      const scale = width / 640; // keep lines a similar thickness at any video size
      ctx.lineWidth = 4 * scale;
      ctx.strokeStyle = 'rgba(241, 255, 166, 0.85)'; // lime from the TheraTool palette
      ctx.fillStyle = '#F1FFA6';

      const body = latest.pose?.landmarks;
      if (body) {
        for (const [a, b] of LINES) {
          if (!isVisible(body[a]) || !isVisible(body[b])) continue; // skip unsure points
          ctx.beginPath();
          ctx.moveTo(...at(body[a]));
          ctx.lineTo(...at(body[b]));
          ctx.stroke();
        }
        for (const index of DOTS) {
          if (!isVisible(body[index])) continue;
          ctx.beginPath();
          ctx.arc(...at(body[index]), 5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Lip outline: a closed loop through the lip points, so the client sees the mouth is tracked.
      const face = latest.face?.landmarks;
      if (face) {
        ctx.lineWidth = 2.5 * scale;
        ctx.beginPath();
        LIP_OUTLINE.forEach((index, i) => (i ? ctx.lineTo(...at(face[index])) : ctx.moveTo(...at(face[index]))));
        ctx.closePath();
        ctx.stroke();
      }
    }

    return {
      async start() {
        if (running) return;
        running = true;
        onStatus('loading');
        try {
          await load();
        } catch (error) {
          console.warn('Tracking: models could not load.', error);
          loading = null; // allow another try later
          if (running) onStatus('error'); // only report it if the camera is still on
          running = false;
          return;
        }
        if (!running) return; // stopped while loading
        onStatus('tracking');
        lastVideoTime = -1;
        latest = { pose: null, face: null };
        frameId = requestAnimationFrame(step);
      },
      stop() {
        running = false;
        cancelAnimationFrame(frameId);
        latest = { pose: null, face: null };
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      },
      isRunning: () => running,
      // Which models loaded, so a missing one isn't treated as "the client is out of view".
      models: () => ({ pose: Boolean(poseModel), face: Boolean(faceModel) })
    };
  }

  window.BreathingPose = { createPoseTracker, POINT, isVisible };
})();
