const API_ENDPOINT = 'http://localhost:3000/transcribe';
const AUDIO_MIME_TYPE = 'audio/webm;codecs=opus';
const RECORDING_BODY_CLASS = 'recording';

const closeBtn = document.getElementById('closeBtn');
const helpBtn = document.getElementById('helpBtn');
const progressDotsContainer = document.getElementById('progressDots');
const dots = Array.from(progressDotsContainer.querySelectorAll('.dot'));

const state = {
  isListening: false,
  mediaStream: null,
  audioContext: null,
  analyser: null,
  audioSource: null,
  mediaRecorder: null,
  audioChunks: [],
  animationFrameId: null,
};

// ------- Simple dot visualizer control -------
/** Turn on first `level` dots, turn off the rest (0..dots.length). */
function setLevel(level) {
  const n = Math.max(0, Math.min(level | 0, dots.length));
  dots.forEach((dot, i) => dot.classList.toggle('filled', i < n));
}

// Expose for external control
window.WisprDots = { setLevel, dots };

/* ------------------------------------------------------------------
   Built-in mic visualizer (Web Audio) — plug & play.
-------------------------------------------------------------------*/
(async function initMicVisualizer() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.85;
    src.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    const maxLevel = dots.length;

    function tick() {
      analyser.getByteTimeDomainData(data);

      // RMS of time-domain signal -> 0..1
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);

      // Simple AGC & mapping
      const gain = 4.5;                                  // increased sensitivity
      const norm = Math.min(1, rms * gain);
      const level = Math.round(norm * maxLevel);

      setLevel(level);

      requestAnimationFrame(tick);
    }
    tick();
  } catch (e) {
    console.warn('Mic visualizer disabled:', e);
    // fallback: idle pattern
    let t = 0;
    setInterval(() => {
      const idle = 3 + Math.round((Math.sin(t += 0.25) + 1) * 2);
      setLevel(idle);
    }, 120);
  }
})();

async function requestMicrophoneAccess() {
  if (state.mediaStream) return true;
  try {
    state.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: false,
      }
    });
    state.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    state.analyser = state.audioContext.createAnalyser();
    state.analyser.fftSize = 256;
    state.analyser.smoothingTimeConstant = 0.8;
    state.audioSource = state.audioContext.createMediaStreamSource(state.mediaStream);
    state.audioSource.connect(state.analyser);
    return true;
  } catch (error) {
    console.error('Microphone access denied:', error);
    return false;
  }
}

async function startListening() {
  if (state.isListening) return;
  const hasAccess = await requestMicrophoneAccess();
  if (!hasAccess) return;
  state.isListening = true;
  document.body.classList.add(RECORDING_BODY_CLASS);
  if (state.audioSource && state.analyser) {
    state.audioSource.connect(state.analyser);
  }
  state.audioChunks = [];
  state.mediaRecorder = new MediaRecorder(state.mediaStream, { mimeType: AUDIO_MIME_TYPE });
  state.mediaRecorder.ondataavailable = handleDataAvailable;
  state.mediaRecorder.onstop = handleRecordingStop;
  state.mediaRecorder.start();
}

function stopListening() {
  if (!state.isListening) return;
  state.isListening = false;
  document.body.classList.remove(RECORDING_BODY_CLASS);
  if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
    state.mediaRecorder.stop();
  }
  if (state.audioSource && state.analyser) {
    state.audioSource.disconnect(state.analyser);
  }
}

function handleDataAvailable(event) {
  if (event.data.size > 0) {
    state.audioChunks.push(event.data);
  }
}

function handleRecordingStop() {
  const audioBlob = new Blob(state.audioChunks, { type: AUDIO_MIME_TYPE });
  processAndSendAudio(audioBlob);
}

async function processAndSendAudio(audioBlob) {
  if (audioBlob.size === 0) return;
  const correctedContentType = 'audio/webm';
  try {
    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': correctedContentType
      },
      body: audioBlob
    });
    if (!response.ok) throw new Error(`Server responded with ${response.status}: ${response.statusText}. Body: ${await response.text()}`);
    const result = await response.json();
    console.log(result.transcription);
    
    // Send transcription result to main process
    if (result.transcription && window.electron && window.electron.pasteText) {
      window.electron.pasteText(result.transcription);
    }
  } catch (error) {
    console.error("Error sending audio for transcription:", error);
  }
}

function setupEventListeners() {
  closeBtn.addEventListener('click', () => window.close());
  helpBtn.addEventListener('click', () => console.log('Help clicked'));
  document.addEventListener('keydown', e => {
    if (e.code === 'Escape') {
      window.close();
    }
  });
  window.addEventListener('beforeunload', cleanupResources);
  if (window.electron && window.electron.onRecordingCommand) {
    window.electron.onRecordingCommand((command) => {
      if (command === 'start') {
        startListening();
      } else if (command === 'stop') {
        stopListening();
      }
    });
  }
}

function cleanupResources() {
  if (state.mediaStream) {
    state.mediaStream.getTracks().forEach(track => track.stop());
  }
  if (state.audioContext && state.audioContext.state !== 'closed') {
    state.audioContext.close();
  }
}

async function initializeApp() {
  setupEventListeners();
  await requestMicrophoneAccess();
}

window.addEventListener('DOMContentLoaded', initializeApp);