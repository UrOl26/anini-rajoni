// Live camera for computers. Phones use their own camera app instead (sharper photos, better focus).
import { useEffect, useRef, useState } from 'preact/hooks';
import { openCamera, closeCamera } from '../src/lib/camera.js';
import { canvasToJpegBase64 } from '../src/lib/cloudReader.js';
import { toCanvas } from './image.js';

export function CameraDialog({ onShot, onClose }) {
  const videoRef = useRef();
  const [state, setState] = useState('opening'); // 'opening' | 'ready' | 'failed'

  useEffect(() => {
    let stream;
    let closed = false;
    const video = videoRef.current;
    (async () => openCamera(video))()
      .then((s) => {
        if (closed) return closeCamera(s, video);
        stream = s;
        setState('ready');
      })
      .catch(() => !closed && setState('failed'));
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      closed = true;
      closeCamera(stream, video);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const shoot = () => {
    const v = videoRef.current;
    onShot(canvasToJpegBase64(toCanvas(v, v.videoWidth, v.videoHeight), 0.85));
  };

  return (
    <div class="cam" role="dialog" aria-modal="true" aria-label="Kamera">
      <video ref={videoRef} playsInline muted />
      {state === 'failed' && (
        <p class="cam-msg" role="alert">
          Kamere ni mogoče odpreti. Dovoli uporabo kamere v brskalniku ali naloži sliko.
        </p>
      )}
      <div class="cam-bar">
        <button class="btn btn-secondary" type="button" onClick={onClose}>
          Prekliči
        </button>
        <button class="btn btn-shoot" type="button" disabled={state !== 'ready'} onClick={shoot}>
          Slikaj
        </button>
      </div>
    </div>
  );
}
