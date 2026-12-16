import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
  ZoomIn,
} from 'lucide-react';
import { DEFAULT_PILOT_AVATAR_URL } from '../game/config';
import { PilotAvatar, VsmCollegeLogo } from './VsmBrandMark';

interface FaceScannerScreenProps {
  currentFaceUrl: string | null;
  customLogoUrl: string | null;
  onSaveFace: (dataUrl: string | null) => void;
  onBack: () => void;
  onPlayNow: () => void;
}

export const FaceScannerScreen: React.FC<FaceScannerScreenProps> = ({
  currentFaceUrl,
  customLogoUrl,
  onSaveFace,
  onBack,
  onPlayNow,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [cameraState, setCameraState] = useState<
    'idle' | 'starting' | 'live' | 'unavailable'
  >('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Source image awaiting circular crop (either camera capture or uploaded photo)
  const [sourceImageUrl, setSourceImageUrl] = useState<string | null>(null);
  const sourceImageElRef = useRef<HTMLImageElement | null>(null);

  const [zoom, setZoom] = useState(1.15);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setStatusMessage(null);
    setSourceImageUrl(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('unavailable');
      setCameraError(
        'Camera access is not supported in this browser. Upload an existing photo below instead.',
      );
      return;
    }

    setCameraState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraState('live');
      // Attach stream once video element renders
      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play().catch(() => {
            // Autoplay fallback handled by user tap
          });
        }
      }, 30);
    } catch (err) {
      setCameraState('unavailable');
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. You can upload a photo from your device or use the default SKYFACE SAGA Pilot mascot.'
          : 'Front camera is unavailable on this device. Upload an existing photo below to create your circular avatar.';
      setCameraError(msg);
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const captureCanvas = document.createElement('canvas');
    captureCanvas.width = video.videoWidth;
    captureCanvas.height = video.videoHeight;
    const ctx = captureCanvas.getContext('2d');
    if (!ctx) return;

    // Mirror selfie horizontally so it matches natural front-camera preview
    ctx.translate(captureCanvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);

    const rawDataUrl = captureCanvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    setCameraState('idle');
    setZoom(1.15);
    setOffsetX(0);
    setOffsetY(0);
    setSourceImageUrl(rawDataUrl);
    setStatusMessage('Selfie captured. Adjust zoom and position, then save.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCameraError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }

    stopCamera();
    setCameraState('idle');
    setCameraError(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setZoom(1.1);
        setOffsetX(0);
        setOffsetY(0);
        setSourceImageUrl(reader.result);
        setStatusMessage('Photo loaded. Center your face inside the circle and save.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Load source image element when sourceImageUrl changes
  useEffect(() => {
    if (!sourceImageUrl) {
      sourceImageElRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      sourceImageElRef.current = img;
      renderCircularPreview();
    };
    img.src = sourceImageUrl;
  }, [sourceImageUrl]);

  const renderCircularPreview = () => {
    const canvas = previewCanvasRef.current;
    const img = sourceImageElRef.current;
    if (!canvas || !img) return;

    const size = 256;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const baseScale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const drawW = img.naturalWidth * baseScale * zoom;
    const drawH = img.naturalHeight * baseScale * zoom;
    const dx = (size - drawW) / 2 + (offsetX / 100) * (size * 0.45);
    const dy = (size - drawH) / 2 + (offsetY / 100) * (size * 0.45);

    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();
  };

  useEffect(() => {
    renderCircularPreview();
  }, [zoom, offsetX, offsetY, sourceImageUrl]);

  const handleSaveCroppedAvatar = () => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceImageElRef.current) return;
    renderCircularPreview();
    const croppedPng = canvas.toDataURL('image/png');
    onSaveFace(croppedPng);
    setSourceImageUrl(null);
    setStatusMessage('Circular face avatar saved locally! Ready to fly.');
  };

  const handleUseDefaultMascot = () => {
    stopCamera();
    setCameraState('idle');
    setSourceImageUrl(null);
    onSaveFace(null);
    setStatusMessage('Switched back to the official SKYFACE SAGA Pilot Mascot avatar.');
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-5 neo-dot-grid overflow-y-auto vsm-scroll">
      <div className="w-full max-w-4xl arcade-card rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#38BDF8]/20 bg-[#071126]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onBack();
              }}
              aria-label="Back to main menu"
              className="w-10 h-10 rounded-xl bg-[#122340] hover:bg-[#17326A] border border-white/10 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                Face Scanner &amp; Avatar Studio
              </h1>
              <p className="text-xs text-slate-300 truncate">
                Capture a selfie or upload a photo to fly as yourself
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onPlayNow();
            }}
            className="px-4 py-2 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#0C1936] font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Play Now
          </button>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="p-5 sm:p-7 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-start">
          {/* Left: Camera / Circular Crop Stage */}
          <div className="flex flex-col items-center">
            <div className="relative w-60 h-60 sm:w-64 sm:h-64 rounded-2xl bg-[#07101F] border border-white/15 flex items-center justify-center overflow-hidden">
              {cameraState === 'live' ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  {/* Circular Face Alignment Reticle */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-4 rounded-full border-2 border-dashed border-[#F5B700] shadow-[0_0_0_999px_rgba(7,16,31,0.52)]"
                  />
                </>
              ) : sourceImageUrl ? (
                <canvas
                  ref={previewCanvasRef}
                  aria-label="Circular cropped face preview"
                  className="w-56 h-56 rounded-full border-4 border-[#F5B700] shadow-lg"
                />
              ) : (
                <div className="flex flex-col items-center text-center p-4">
                  <PilotAvatar
                    faceUrl={currentFaceUrl}
                    alt="Current active pilot avatar"
                    sizeClass="w-36 h-36"
                    ringClass="border-4 border-[#F5B700] shadow-xl"
                  />
                  <span className="mt-3 text-xs font-medium text-slate-300">
                    {currentFaceUrl
                      ? 'Active Custom Face Avatar'
                      : 'Active SKYFACE SAGA Mascot'}
                  </span>
                </div>
              )}
            </div>

            {/* Capture / Upload Controls */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3 w-full">
              {cameraState === 'live' ? (
                <>
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    className="flex-1 min-w-[140px] px-4 py-2.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#0C1936] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" />
                    Capture Selfie
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      setCameraState('idle');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#122340] hover:bg-[#17326A] text-white text-sm font-medium border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Cancel Camera
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={cameraState === 'starting'}
                    className="flex-1 min-w-[140px] px-4 py-2.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] disabled:opacity-60 text-[#0C1936] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" />
                    {cameraState === 'starting' ? 'Opening Camera...' : 'Open Front Camera'}
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 min-w-[140px] px-4 py-2.5 rounded-xl bg-[#122340] hover:bg-[#17326A] text-white font-semibold text-sm border border-[#F5B700]/35 flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4 text-[#F5B700]" />
                    Upload Photo
                  </button>
                </>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Upload existing face photograph"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {cameraError && (
              <div
                role="alert"
                className="mt-4 w-full rounded-xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 text-xs text-amber-100 leading-relaxed"
              >
                {cameraError}
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="mt-4 w-full rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>

          {/* Right: Circular Crop Controls & Privacy Guarantee */}
          <div className="space-y-5">
            {sourceImageUrl ? (
              <div className="rounded-xl bg-[#122340] border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                    <ZoomIn className="w-4 h-4 text-[#F5B700]" />
                    Crop &amp; Center Face
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1.15);
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className="text-xs text-[#F5B700] hover:underline cursor-pointer"
                  >
                    Reset Crop
                  </button>
                </div>

                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                    <span>Zoom</span>
                    <span className="font-mono-score">{Math.round(zoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.6}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    className="w-full accent-[#F5B700]"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                    <span>Horizontal Position</span>
                    <span className="font-mono-score">{offsetX}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={2}
                    value={offsetX}
                    onChange={(e) => setOffsetX(parseInt(e.target.value, 10))}
                    className="w-full accent-[#F5B700]"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                    <span>Vertical Position</span>
                    <span className="font-mono-score">{offsetY}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={2}
                    value={offsetY}
                    onChange={(e) => setOffsetY(parseInt(e.target.value, 10))}
                    className="w-full accent-[#F5B700]"
                  />
                </label>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveCroppedAvatar}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#0C1936] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    Save Circular Avatar
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceImageUrl(null)}
                    className="px-4 py-2.5 rounded-xl bg-[#0C1936] hover:bg-[#17326A] text-slate-200 text-sm font-medium border border-white/10 transition-colors cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#122340] border border-white/10 p-5 space-y-3">
                <h2 className="font-display font-bold text-base text-white">
                  How Face Flying Works
                </h2>
                <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside">
                  <li>Open your front camera or upload any portrait photo.</li>
                  <li>Zoom and center your face inside the circular frame.</li>
                  <li>Save to immediately fly your circular avatar across SKYFACE SAGA skies.</li>
                </ol>
              </div>
            )}

            {/* Quick Switch Back to Default Mascot */}
            <div className="rounded-xl bg-[#122340]/70 border border-white/10 p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={DEFAULT_PILOT_AVATAR_URL}
                  alt="SKYFACE SAGA Pilot Mascot"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-[#F5B700]/60 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    SKYFACE SAGA Pilot Mascot
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    Default official arcade flyer
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleUseDefaultMascot}
                className="px-3.5 py-2 rounded-lg bg-[#0C1936] hover:bg-[#17326A] text-xs font-semibold text-[#F5B700] border border-[#F5B700]/30 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Use Default
              </button>
            </div>

            {/* Privacy Guarantee */}
            <div className="rounded-xl bg-[#0E1E38] border border-white/10 p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#F5B700] shrink-0 mt-0.5" />
              <p className="text-xs text-slate-300 leading-relaxed">
                <strong className="text-white">Device-Only Privacy:</strong> Your
                captured selfie or uploaded photo is cropped locally in your browser
                and saved strictly in device storage. It is never uploaded to external
                servers.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
