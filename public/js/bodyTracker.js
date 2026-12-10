import { FilesetResolver, FaceLandmarker, PoseLandmarker } from '/vendor/mediapipe/vision_bundle.mjs';

const PUCKER_THRESHOLD = 0.4;
const SHOULDER_RAISE_THRESHOLD = 0.05;
const MIN_SAMPLES = 30; 

// the models and the video, kept here once loaded
let faceModel;
let poseModel;
let video;

// counters for this session
let exhaleFrames = 0;
let puckerFrames = 0;
let inhaleFrames = 0;
let raisedFrames = 0; 
let relaxedShoulderY = null; 

export async function startTracking(videoElement) {
  video = videoElement;

  // ask for the camera. this is the moment the browser shows "Allow camera?"
  const stream = await navigator.mediaDevices.getUserMedia({ video: true });
  video.srcObject = stream;
  await video.play();

  // load MediaPipe's engine and the 2 models. only the first time, after that they're already loaded
  if (!faceModel) {
    const vision = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm');

    faceModel = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: '/models/face_landmarker.task' },
      runningMode: 'VIDEO',
      outputFaceBlendshapes: true,
      numFaces: 1
    });

    poseModel = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task' },
      runningMode: 'VIDEO',
      numPoses: 1
    });
  }

  //start this session with fresh counters
  exhaleFrames = 0;
  puckerFrames = 0;
  inhaleFrames = 0;
  raisedFrames = 0;
  relaxedShoulderY = null;
}


export function recordFrame(phaseLabel) {
  // camera picture not ready yet, skip this check
  if (!video || video.readyState < 2) return null;

  const now = performance.now();
  const face = faceModel.detectForVideo(video, now);
  const pose = poseModel.detectForVideo(video, now);

  // lips: find the mouthPucker score (0 = not at all, 1 = fully puckered)
  let puckered = null;
  if (face.faceBlendshapes.length > 0) {
    const scores = face.faceBlendshapes[0].categories;
    const pucker = scores.find((item) => item.categoryName === 'mouthPucker');
    puckered = pucker.score > PUCKER_THRESHOLD;
  }

  // shoulders: body points 11 (left shoulder) and 12 (right shoulder)
  // y goes DOWN the screen: 0 = top, 1 = bottom. so a smaller y means higher up
  let shouldersRaised = null;
  if (pose.landmarks.length > 0) {
    const left = pose.landmarks[0][11];
    const right = pose.landmarks[0][12];
    const shoulderY = (left.y + right.y) / 2;           // average height of both shoulders
    const shoulderWidth = Math.abs(left.x - right.x);   // so it works close to or far from the camera

    // breathing out = relaxed, so remember this height
    if (phaseLabel === 'Breathe out') {
      relaxedShoulderY = shoulderY;
    }

    // breathing in: how much higher are the shoulders than the relaxed height?
    if (phaseLabel === 'Breathe in' && relaxedShoulderY !== null) {
      const rise = (relaxedShoulderY - shoulderY) / shoulderWidth;
      shouldersRaised = rise > SHOULDER_RAISE_THRESHOLD;
    }
  }

  // add to the counters
  if (phaseLabel === 'Breathe out' && puckered !== null) {
    exhaleFrames++;
    if (puckered) puckerFrames++;
  }
  if (phaseLabel === 'Breathe in' && shouldersRaised !== null) {
    inhaleFrames++;
    if (shouldersRaised) raisedFrames++;
  }

  return { puckered, shouldersRaised };
}

// turn the counters into 2 scores out of 100.
// gives back null if we didn't see enough to trust them
export function getMetrics() {
  if (exhaleFrames === 0 || inhaleFrames === 0 || exhaleFrames + inhaleFrames < MIN_SAMPLES) {
    return null;
  }

  return {
    pucker: Math.round(puckerFrames / exhaleFrames * 100),
    relaxedShoulders: Math.round((inhaleFrames - raisedFrames) / inhaleFrames * 100)
  };
}

// turn the camera off. the camera light goes out
export function stopTracking() {
  if (video && video.srcObject) {
    video.srcObject.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
}