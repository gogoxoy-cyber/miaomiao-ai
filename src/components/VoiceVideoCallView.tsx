import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Globe,
  Keyboard,
  Mic,
  MicOff,
  PhoneOff,
  Salad,
  Send,
  SlidersHorizontal,
  Sparkles,
  SwitchCamera,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { AiConfig, LedgerCategory, MealType, MemoryCategory, MemoryItem, TodoPriority, TodoTag } from '../types';
import {
  buildTtsUrl,
  CALL_PERSONAS,
  CallPersonaId,
  sanitizeTtsClause,
  SPEECH_RATE_OPTIONS,
  streamVoiceCallAi,
  triggerHaptic,
  VOICE_PRESETS,
} from '../utils/standaloneAi';

export interface CallTurnLog {
  role: 'user' | 'assistant';
  content: string;
  image?: string;
  timestamp: string;
}

export interface CallExecutedActions {
  todos?: Array<{ title: string; priority: TodoPriority; tag: TodoTag; dueTime?: string }>;
  ledger?: Array<{ type: 'expense' | 'income'; amount: number; category: LedgerCategory; note: string }>;
  nutrition?: Array<{
    mealType: MealType;
    foodName: string;
    detectedItems?: string[];
    nutrients?: string[];
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    photoUrl?: string;
    aiTip?: string;
  }>;
  memories?: Array<{ category: MemoryCategory; content: string }>;
}

interface VoiceVideoCallViewProps {
  initialVideo: boolean;
  petName: string;
  userName: string;
  aiConfig: AiConfig;
  memories: MemoryItem[];
  personalContext: string;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  onExecuteActions: (actions: CallExecutedActions) => void;
  onFinishCall: (turns: CallTurnLog[], wasVideo: boolean) => void;
  onClose: () => void;
}

type CallPhase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'error';

function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VoiceVideoCallView: React.FC<VoiceVideoCallViewProps> = ({
  initialVideo,
  petName,
  userName,
  aiConfig,
  memories,
  personalContext,
  webSearchEnabled,
  onToggleWebSearch,
  onExecuteActions,
  onFinishCall,
  onClose,
}) => {
  // Persisted voice preferences
  const [voiceId, setVoiceId] = useState<string>(() => localStorage.getItem('mm_call_voice_v1') || 'zh-CN-XiaoxiaoNeural');
  const [personaId, setPersonaId] = useState<CallPersonaId>(
    () => (localStorage.getItem('mm_call_persona_v1') as CallPersonaId) || 'companion'
  );
  const [rateIdx, setRateIdx] = useState<number>(() => Number(localStorage.getItem('mm_call_rate_idx_v1') || '1'));
  const [fastLocalVoice, setFastLocalVoice] = useState<boolean>(
    () => localStorage.getItem('mm_call_fast_mode_v1') === '1'
  );

  // Live call state
  const [videoOn, setVideoOn] = useState<boolean>(initialVideo);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [nativeCameraReady, setNativeCameraReady] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [phase, setPhase] = useState<CallPhase>('connecting');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [aiLevel, setAiLevel] = useState<number>(0);
  const [userSubtitle, setUserSubtitle] = useState<string>('');
  const [aiSubtitle, setAiSubtitle] = useState<string>('正在接通语音线路...');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [actionBadges, setActionBadges] = useState<string[]>([]);
  const [showSettingsSheet, setShowSettingsSheet] = useState<boolean>(false);
  const [showTextDrawer, setShowTextDrawer] = useState<boolean>(false);
  const [typedText, setTypedText] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Mutable refs for async call loop & audio queue
  const turnsRef = useRef<CallTurnLog[]>([]);
  const wasVideoEverOnRef = useRef<boolean>(initialVideo);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortAiRef = useRef<AbortController | null>(null);
  const mutedRef = useRef<boolean>(false);
  const phaseRef = useRef<CallPhase>('connecting');
  const callClosedRef = useRef<boolean>(false);

  // Sequential clause TTS queue
  const speechQueueRef = useRef<Array<{ text: string; token: string }>>([]);
  const isPlayingQueueRef = useRef<boolean>(false);
  const aiStreamDoneRef = useRef<boolean>(true);
  const activeSpeakTokenRef = useRef<string>('');
  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const webRecRef = useRef<unknown>(null);

  const voiceIdRef = useRef(voiceId);
  const personaIdRef = useRef(personaId);
  const rateIdxRef = useRef(rateIdx);
  const fastLocalRef = useRef(fastLocalVoice);
  const webSearchRef = useRef(webSearchEnabled);
  const videoOnRef = useRef(videoOn);
  const showSettingsRef = useRef(showSettingsSheet);

  useEffect(() => {
    voiceIdRef.current = voiceId;
    localStorage.setItem('mm_call_voice_v1', voiceId);
  }, [voiceId]);
  useEffect(() => {
    personaIdRef.current = personaId;
    localStorage.setItem('mm_call_persona_v1', personaId);
    const p = CALL_PERSONAS.find((item) => item.id === personaId);
    if (p) {
      getNativeBridge()?.postMessage({ action: 'setLocale', locale: p.speechLocale });
    }
  }, [personaId]);
  useEffect(() => {
    rateIdxRef.current = rateIdx;
    localStorage.setItem('mm_call_rate_idx_v1', String(rateIdx));
  }, [rateIdx]);
  useEffect(() => {
    fastLocalRef.current = fastLocalVoice;
    localStorage.setItem('mm_call_fast_mode_v1', fastLocalVoice ? '1' : '0');
  }, [fastLocalVoice]);
  useEffect(() => {
    webSearchRef.current = webSearchEnabled;
  }, [webSearchEnabled]);
  useEffect(() => {
    videoOnRef.current = videoOn;
    if (videoOn) wasVideoEverOnRef.current = true;
  }, [videoOn]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getNativeBridge = () => (window as any)?.webkit?.messageHandlers?.voiceCall;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getNativeCameraBridge = () => (window as any)?.webkit?.messageHandlers?.nativeCamera;
  const hasNativeBridge = Boolean(getNativeBridge());
  const hasNativeCamera = Boolean(getNativeCameraBridge());

  const pendingFrameResolversRef = useRef<Map<string, (dataUrl: string | null) => void>>(new Map());

  const currentVoice = VOICE_PRESETS.find((v) => v.id === voiceId) || VOICE_PRESETS[0];
  const currentPersona = CALL_PERSONAS.find((p) => p.id === personaId) || CALL_PERSONAS[0];
  const currentRate = SPEECH_RATE_OPTIONS[rateIdx] || SPEECH_RATE_OPTIONS[1];

  // Call duration timer
  useEffect(() => {
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Capture crisp JPEG frame from either iOS Native AVCaptureSession OR web <video>
  const captureCameraFrameAsync = useCallback(async (): Promise<string | null> => {
    if (!videoOnRef.current) return null;

    const camBridge = getNativeCameraBridge();
    if (camBridge) {
      return new Promise<string | null>((resolve) => {
        const reqId = `frm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const timer = setTimeout(() => {
          pendingFrameResolversRef.current.delete(reqId);
          resolve(null);
        }, 1400);
        pendingFrameResolversRef.current.set(reqId, (url) => {
          clearTimeout(timer);
          resolve(url);
        });
        camBridge.postMessage({ action: 'captureFrame', requestId: reqId });
      });
    }

    const vid = videoElRef.current;
    if (!vid || vid.readyState < 2 || vid.videoWidth === 0) return null;
    const maxSide = 768;
    const scale = Math.min(1, maxSide / Math.max(vid.videoWidth, vid.videoHeight));
    const w = Math.max(1, Math.round(vid.videoWidth * scale));
    const h = Math.max(1, Math.round(vid.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(vid, 0, 0, w, h);
    try {
      return canvas.toDataURL('image/jpeg', 0.78);
    } catch {
      return null;
    }
  }, []);

  // Listen to native iOS AVCaptureSession camera events (`nativeCameraEvent`)
  useEffect(() => {
    const onNativeCamEvent = (ev: Event) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = (ev as CustomEvent).detail as any;
      if (!d) return;
      if (d.type === 'cameraReady') {
        setNativeCameraReady(true);
        setCameraError(null);
      } else if (d.type === 'cameraStopped') {
        setNativeCameraReady(false);
      } else if (d.type === 'cameraError') {
        setNativeCameraReady(false);
        setCameraError(String(d.message || '摄像头开启失败'));
      } else if (d.type === 'cameraFrame' && d.requestId) {
        const resolver = pendingFrameResolversRef.current.get(String(d.requestId));
        if (resolver) {
          pendingFrameResolversRef.current.delete(String(d.requestId));
          resolver(d.ok && typeof d.dataUrl === 'string' ? d.dataUrl : null);
        }
      }
    };
    window.addEventListener('nativeCameraEvent', onNativeCamEvent);
    return () => {
      window.removeEventListener('nativeCameraEvent', onNativeCamEvent);
      document.documentElement.classList.remove('native-camera-active');
      getNativeCameraBridge()?.postMessage({ action: 'stopCamera' });
    };
  }, []);

  // Manage live camera stream (Native Swift AVCaptureSession on iOS; getUserMedia on desktop web)
  useEffect(() => {
    let cancelled = false;
    const camBridge = getNativeCameraBridge();

    const stopWebStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoElRef.current) {
        videoElRef.current.srcObject = null;
      }
    };

    if (camBridge) {
      stopWebStream();
      if (!videoOn) {
        document.documentElement.classList.remove('native-camera-active');
        setNativeCameraReady(false);
        setCameraError(null);
        camBridge.postMessage({ action: 'stopCamera' });
        return;
      }
      document.documentElement.classList.add('native-camera-active');
      setCameraError(null);
      camBridge.postMessage({ action: 'startCamera', facing: facingMode });
      return () => {
        if (callClosedRef.current) {
          document.documentElement.classList.remove('native-camera-active');
          camBridge.postMessage({ action: 'stopCamera' });
        }
      };
    }

    // Desktop/web browser fallback
    if (!videoOn) {
      stopWebStream();
      setCameraError(null);
      return;
    }

    const startCam = async () => {
      stopWebStream();
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoElRef.current) {
          videoElRef.current.srcObject = stream;
          await videoElRef.current.play().catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(err instanceof Error ? err.message : '摄像头开启失败，请确认已授予相机权限');
        }
      }
    };

    startCam();
    return () => {
      cancelled = true;
      stopWebStream();
    };
  }, [videoOn, facingMode]);

  // Listening starter (native iOS Speech.framework OR web fallback)
  const beginListening = useCallback(() => {
    if (callClosedRef.current || mutedRef.current) {
      setPhase('muted');
      return;
    }
    const bridge = getNativeBridge();
    const persona = CALL_PERSONAS.find((p) => p.id === personaIdRef.current) || CALL_PERSONAS[0];
    if (bridge) {
      bridge.postMessage({ action: 'startListening', locale: persona.speechLocale });
      setPhase('listening');
      return;
    }

    // Browser preview fallback
    const SpeechRec =
      (window as unknown as { webkitSpeechRecognition?: new () => unknown; SpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition;
    if (!SpeechRec) {
      setPhase('listening');
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = persona.speechLocale;
      rec.interimResults = true;
      webRecRef.current = rec;
      setPhase('listening');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (ev: any) => {
        let finalStr = '';
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const piece = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalStr += piece;
          else interim += piece;
        }
        if (interim) setUserSubtitle(interim);
        if (finalStr.trim()) {
          rec.stop();
          handleUserUtteranceRef.current(finalStr.trim());
        }
      };
      rec.onerror = () => {};
      rec.start();
    } catch {
      setPhase('listening');
    }
  }, []);

  // Speak next queued clause sequentially
  const playNextInQueue = useCallback(() => {
    if (callClosedRef.current) return;
    const next = speechQueueRef.current.shift();
    if (!next) {
      isPlayingQueueRef.current = false;
      activeSpeakTokenRef.current = '';
      setAiLevel(0);
      if (showSettingsRef.current) {
        return;
      }
      if (aiStreamDoneRef.current && !mutedRef.current) {
        beginListening();
      } else if (aiStreamDoneRef.current && mutedRef.current) {
        setPhase('muted');
      }
      return;
    }

    isPlayingQueueRef.current = true;
    activeSpeakTokenRef.current = next.token;
    setPhase('speaking');

    const vPreset = VOICE_PRESETS.find((v) => v.id === voiceIdRef.current) || VOICE_PRESETS[0];
    const rateOpt = SPEECH_RATE_OPTIONS[rateIdxRef.current] || SPEECH_RATE_OPTIONS[1];
    const bridge = getNativeBridge();

    if (bridge) {
      if (fastLocalRef.current) {
        bridge.postMessage({
          action: 'speakLocal',
          text: next.text,
          token: next.token,
          lang: vPreset.lang,
          rate: rateOpt.iosRate,
        });
      } else {
        bridge.postMessage({
          action: 'speakUrl',
          url: buildTtsUrl(next.text, vPreset.id, rateOpt.edgeRate),
          token: next.token,
          fallbackText: next.text,
          fallbackLang: vPreset.lang,
          fallbackRate: rateOpt.iosRate,
        });
      }
      return;
    }

    // Browser fallback
    if (fastLocalRef.current && 'speechSynthesis' in window) {
      const utt = new SpeechSynthesisUtterance(next.text);
      utt.lang = vPreset.lang;
      utt.onend = () => playNextInQueue();
      utt.onerror = () => playNextInQueue();
      window.speechSynthesis.speak(utt);
    } else {
      const audio = new Audio(buildTtsUrl(next.text, vPreset.id, rateOpt.edgeRate));
      webAudioRef.current = audio;
      audio.onended = () => playNextInQueue();
      audio.onerror = () => playNextInQueue();
      audio.play().catch(() => playNextInQueue());
    }
  }, [beginListening]);

  const enqueueClause = useCallback(
    (clauseText: string) => {
      if (callClosedRef.current) return;
      const clean = sanitizeTtsClause(clauseText);
      if (!clean) return;
      const token = `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      speechQueueRef.current.push({ text: clean, token });
      if (!isPlayingQueueRef.current) {
        playNextInQueue();
      } else if (!fastLocalRef.current) {
        // Parallel pre-fetch & decode next clause in Swift while current clause plays (~0ms sentence gap!)
        const bridge = getNativeBridge();
        if (bridge) {
          const vPreset = VOICE_PRESETS.find((v) => v.id === voiceIdRef.current) || VOICE_PRESETS[0];
          const rateOpt = SPEECH_RATE_OPTIONS[rateIdxRef.current] || SPEECH_RATE_OPTIONS[1];
          bridge.postMessage({
            action: 'prefetchUrl',
            url: buildTtsUrl(clean, vPreset.id, rateOpt.edgeRate),
          });
        }
      }
    },
    [playNextInQueue]
  );

  // Instant 0ms barge-in interrupt
  const interruptNow = useCallback(
    (resumeMic: boolean) => {
      abortAiRef.current?.abort();
      abortAiRef.current = null;
      speechQueueRef.current = [];
      isPlayingQueueRef.current = false;
      aiStreamDoneRef.current = true;
      activeSpeakTokenRef.current = '';
      setAiLevel(0);

      const bridge = getNativeBridge();
      if (bridge) {
        bridge.postMessage({ action: 'interrupt' });
      } else {
        if (webAudioRef.current) {
          webAudioRef.current.pause();
          webAudioRef.current = null;
        }
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }

      if (resumeMic && !mutedRef.current) {
        beginListening();
      }
    },
    [beginListening]
  );

  // Core turn handler: User finished speaking (or sent typed text / look-at-camera prompt)
  const handleUserUtterance = useCallback(
    async (spokenText: string) => {
      const clean = spokenText.trim();
      if (!clean || callClosedRef.current) return;

      interruptNow(false);
      const bridge = getNativeBridge();
      if (bridge) {
        // Pause recognition while AI thinks WITHOUT marking user muted (preserves hands-free auto barge-in!)
        bridge.postMessage({ action: 'pauseListening' });
      }

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const frameUrl = await captureCameraFrameAsync();

      setUserSubtitle(clean);
      setAiSubtitle(
        frameUrl
          ? '👁️ 已看到你的画面，正在组织回复...'
          : webSearchRef.current
          ? '正在极速思考 / 联网查询...'
          : '正在极速思考...'
      );
      setActionBadges(frameUrl ? ['👁️ 已将实时镜头画面发给 AI'] : []);
      setPhase('thinking');

      turnsRef.current = [
        ...turnsRef.current,
        { role: 'user', content: clean, image: frameUrl || undefined, timestamp: timeStr },
      ];

      const controller = new AbortController();
      abortAiRef.current = controller;
      aiStreamDoneRef.current = false;

      try {
        const result = await streamVoiceCallAi({
          messages: turnsRef.current.map((t) => ({ role: t.role, content: t.content })),
          aiConfig,
          memories,
          petName,
          userName,
          personaId: personaIdRef.current,
          personalContext,
          cameraFrameDataUrl: frameUrl,
          webSearchEnabled: webSearchRef.current,
          signal: controller.signal,
          onPartialText: (soFar) => {
            if (!controller.signal.aborted) {
              setAiSubtitle(soFar);
            }
          },
          onSpeakableClause: (clause) => {
            if (!controller.signal.aborted) {
              enqueueClause(clause);
            }
          },
        });

        aiStreamDoneRef.current = true;
        if (controller.signal.aborted || callClosedRef.current) return;

        if (result.reply) {
          setAiSubtitle(result.reply);
          turnsRef.current = [
            ...turnsRef.current,
            { role: 'assistant', content: result.reply, timestamp: timeStr },
          ];
        }

        // Execute any AI-triggered real App actions (Todos / Ledger / Nutrition / Memories) live!
        const badges: string[] = [];
        const hasTodos = Array.isArray(result.todoItems) && result.todoItems.length > 0;
        const hasLedger = Array.isArray(result.ledgerEntries) && result.ledgerEntries.length > 0;
        const hasNut = Array.isArray(result.nutritionEntries) && result.nutritionEntries.length > 0;
        const hasMem = Array.isArray(result.extractedMemories) && result.extractedMemories.length > 0;

        if (hasTodos || hasLedger || hasNut || hasMem) {
          onExecuteActions({
            todos: hasTodos ? result.todoItems : undefined,
            ledger: hasLedger ? result.ledgerEntries : undefined,
            nutrition: hasNut
              ? result.nutritionEntries.map((n: NonNullable<CallExecutedActions['nutrition']>[number]) => ({
                  ...n,
                  photoUrl: frameUrl || undefined,
                }))
              : undefined,
            memories: hasMem ? result.extractedMemories : undefined,
          });
          if (hasTodos) {
            badges.push(
              `✅ 已加待办：${result.todoItems
                .map((t: NonNullable<CallExecutedActions['todos']>[number]) => t.title)
                .join('、')}`
            );
          }
          if (hasLedger) badges.push(`💰 已记账：¥${result.ledgerEntries[0].amount}`);
          if (hasNut) badges.push(`🥗 已记营养：${result.nutritionEntries[0].foodName}`);
        }
        if (Array.isArray(result.webSources) && result.webSources.length > 0) {
          badges.push(`🌐 已实时联网查阅 ${result.webSources.length} 条资料`);
        }
        if (badges.length > 0) {
          setActionBadges(frameUrl ? ['👁️ 已看实时画面', ...badges] : badges);
        }

        // If nothing was queued to speak (e.g. empty reply), resume listening immediately
        if (!isPlayingQueueRef.current && speechQueueRef.current.length === 0) {
          if (!mutedRef.current) beginListening();
          else setPhase('muted');
        }
      } catch {
        aiStreamDoneRef.current = true;
        if (!controller.signal.aborted && !callClosedRef.current) {
          setAiSubtitle('网络稍微卡了一下，你可以再说一遍哦~');
          if (!mutedRef.current) beginListening();
        }
      }
    },
    [
      aiConfig,
      beginListening,
      captureCameraFrameAsync,
      enqueueClause,
      interruptNow,
      memories,
      onExecuteActions,
      personalContext,
      petName,
      userName,
    ]
  );

  const handleUserUtteranceRef = useRef(handleUserUtterance);
  useEffect(() => {
    handleUserUtteranceRef.current = handleUserUtterance;
  }, [handleUserUtterance]);

  // Listen to native Swift `nativeVoiceEvent` bridge
  useEffect(() => {
    const onNativeEvent = (ev: Event) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = (ev as CustomEvent).detail as any;
      if (!d || callClosedRef.current) return;

      switch (d.type) {
        case 'ready': {
          setStatusError(null);
          const greeting = videoOnRef.current
            ? `嗨，视频接通啦！我可以看见你的画面，直接说话就行哦。`
            : `嗨，我接电话啦！有什么事直接跟我说吧。`;
          setAiSubtitle(greeting);
          aiStreamDoneRef.current = true;
          enqueueClause(greeting);
          break;
        }
        case 'listening':
          setPhase('listening');
          setMicLevel(0.08);
          break;
        case 'level':
          setMicLevel(Number(d.value) || 0);
          break;
        case 'aiLevel':
          setAiLevel(Number(d.value) || 0);
          break;
        case 'autoInterrupt':
          // User started speaking while AI was talking -> immediately cancel AI stream & TTS queue, keep listening!
          triggerHaptic('light');
          abortAiRef.current?.abort();
          abortAiRef.current = null;
          speechQueueRef.current = [];
          isPlayingQueueRef.current = false;
          aiStreamDoneRef.current = true;
          activeSpeakTokenRef.current = '';
          setAiLevel(0);
          setPhase('listening');
          if (typeof d.text === 'string' && d.text.trim()) {
            setUserSubtitle(d.text.trim());
          }
          setAiSubtitle('（已自动停声，正在听你说...）');
          break;
        case 'partial':
          if (typeof d.text === 'string' && d.text.trim()) {
            setUserSubtitle(d.text.trim());
          }
          break;
        case 'final':
          if (typeof d.text === 'string' && d.text.trim()) {
            handleUserUtteranceRef.current(d.text.trim());
          } else if (!mutedRef.current) {
            beginListening();
          }
          break;
        case 'idle':
          if (phaseRef.current === 'listening' && !mutedRef.current && !isPlayingQueueRef.current) {
            // Auto-restart continuous listening after Apple's 60s recognizer timeout
            setTimeout(() => {
              if (!callClosedRef.current && phaseRef.current === 'listening' && !mutedRef.current) {
                beginListening();
              }
            }, 350);
          }
          break;
        case 'speakStart':
          setPhase('speaking');
          break;
        case 'speakEnd':
          if (!d.token || d.token === activeSpeakTokenRef.current) {
            playNextInQueue();
          }
          break;
        case 'error':
          setStatusError(String(d.message || '语音引擎出错'));
          setPhase('error');
          break;
      }
    };

    window.addEventListener('nativeVoiceEvent', onNativeEvent);

    const bridge = getNativeBridge();
    if (bridge) {
      bridge.postMessage({ action: 'startCall', locale: currentPersona.speechLocale });
    } else {
      // Web preview mode startup
      const greeting = initialVideo
        ? '视频预览已就绪！你可以直接说话或点下方键盘输入体验。'
        : '语音通话已接通！你可以直接说话或点下方键盘输入体验。';
      setAiSubtitle(greeting);
      setTimeout(() => {
        if (!callClosedRef.current) beginListening();
      }, 600);
    }

    return () => {
      callClosedRef.current = true;
      window.removeEventListener('nativeVoiceEvent', onNativeEvent);
      abortAiRef.current?.abort();
      if (webAudioRef.current) {
        webAudioRef.current.pause();
        webAudioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      try { (webRecRef.current as any)?.stop?.(); } catch {}
      const b = getNativeBridge();
      if (b) b.postMessage({ action: 'endCall' });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause mic while browsing voices/personas so background noise doesn't trigger AI turns
  useEffect(() => {
    showSettingsRef.current = showSettingsSheet;
    const b = getNativeBridge();
    if (showSettingsSheet) {
      b?.postMessage({ action: 'pauseListening' });
    } else if (!callClosedRef.current && !mutedRef.current && !isPlayingQueueRef.current && phaseRef.current !== 'thinking') {
      beginListening();
    }
  }, [showSettingsSheet, beginListening]);

  const handleHangUp = () => {
    triggerHaptic('medium');
    callClosedRef.current = true;
    interruptNow(false);
    document.documentElement.classList.remove('native-camera-active');
    getNativeCameraBridge()?.postMessage({ action: 'stopCamera' });
    const b = getNativeBridge();
    if (b) b.postMessage({ action: 'endCall' });
    if (turnsRef.current.length > 0) {
      onFinishCall(turnsRef.current, wasVideoEverOnRef.current);
    }
    onClose();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    const b = getNativeBridge();
    if (next) {
      if (b) b.postMessage({ action: 'stopListening' });
      setPhase('muted');
      setMicLevel(0);
    } else {
      beginListening();
    }
  };

  const handleOrbTap = () => {
    triggerHaptic('light');
    if (phase === 'speaking' || phase === 'thinking') {
      interruptNow(true);
      setAiSubtitle('已打断，你说我在听~');
      return;
    }
    if (phase === 'listening' && userSubtitle.trim()) {
      // Immediately commit what user just spoke without waiting for silence timer
      const b = getNativeBridge();
      if (b) b.postMessage({ action: 'commitListening' });
      return;
    }
    if (muted) {
      handleToggleMute();
    } else {
      beginListening();
    }
  };

  const handlePreviewVoice = (presetId: string, sampleText: string, lang: string) => {
    setVoiceId(presetId);
    voiceIdRef.current = presetId;
    // Selecting any of the 12 Neural voices explicitly guarantees Neural HD mode stays active
    setFastLocalVoice(false);
    fastLocalRef.current = false;
    const b = getNativeBridge();
    const rateOpt = SPEECH_RATE_OPTIONS[rateIdx] || SPEECH_RATE_OPTIONS[1];
    interruptNow(false);
    const token = `preview-${Date.now()}`;
    activeSpeakTokenRef.current = token;
    isPlayingQueueRef.current = true;
    aiStreamDoneRef.current = true;
    if (b) {
      b.postMessage({
        action: 'speakUrl',
        url: buildTtsUrl(sampleText, presetId, rateOpt.edgeRate),
        token,
        fallbackText: sampleText,
        fallbackLang: lang,
        fallbackRate: rateOpt.iosRate,
        allowBargeIn: false,
      });
    } else {
      const a = new Audio(buildTtsUrl(sampleText, presetId, rateOpt.edgeRate));
      webAudioRef.current = a;
      a.onended = () => {
        isPlayingQueueRef.current = false;
      };
      a.play().catch(() => {});
    }
  };

  const handleSaveLiveSnapshot = async () => {
    triggerHaptic('medium');
    const frame = await captureCameraFrameAsync();
    if (!frame) {
      setActionBadges(['⚠️ 镜头画面尚未就绪，稍后再拍']);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const saveBridge = (window as any)?.webkit?.messageHandlers?.saveMedia;
    if (saveBridge) {
      saveBridge.postMessage({ type: 'image', dataUrl: frame });
      setActionBadges(['📸 画面已保存到 iPhone 相册']);
    } else {
      const a = document.createElement('a');
      a.href = frame;
      a.download = `miaomiao-call-snap-${Date.now()}.jpg`;
      a.click();
      setActionBadges(['📸 画面截图已下载']);
    }
  };

  const handleSendTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedText.trim()) return;
    const msg = typedText.trim();
    setTypedText('');
    setShowTextDrawer(false);
    handleUserUtterance(msg);
  };

  const activePulse = phase === 'speaking' ? Math.max(0.25, aiLevel) : phase === 'listening' ? Math.max(0.15, micLevel) : 0.1;
  const orbScale = 1 + activePulse * 0.24;

  const phaseText =
    phase === 'connecting'
      ? '正在接通...'
      : phase === 'listening'
      ? '正在聆听 · 直接开口说话'
      : phase === 'thinking'
      ? '极速思考中...'
      : phase === 'speaking'
      ? `${currentVoice.name}正在回复 · 你直接开口就能打断`
      : phase === 'muted'
      ? '麦克风已静音'
      : '请检查权限';

  const usingNativeCamLayer = videoOn && hasNativeCamera;

  return (
    <div
      className={`fixed inset-0 z-[65] ${
        usingNativeCamLayer ? 'bg-transparent' : 'bg-[#120F21]'
      } text-white flex justify-center overflow-hidden select-none`}
    >
      <div className="w-full max-w-md h-dvh relative flex flex-col justify-between overflow-hidden">
        {/* Background: Native AVCaptureVideoPreviewLayer (transparent) OR Web <video> OR Cosmic Sakura Aurora */}
        {videoOn ? (
          usingNativeCamLayer ? (
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/80" />
            </div>
          ) : (
            <div className="absolute inset-0 bg-black">
              <video
                ref={videoElRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/80 pointer-events-none" />
            </div>
          )
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-[#16112B] via-[#26163B] to-[#11172B]">
            <div
              className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl opacity-35 transition-transform duration-150 pointer-events-none"
              style={{
                background:
                  phase === 'speaking'
                    ? 'radial-gradient(circle, #FF7EA3 0%, #8B6CE8 55%, transparent 75%)'
                    : 'radial-gradient(circle, #5BC8FF 0%, #9B7EF5 55%, transparent 75%)',
                transform: `translate(-50%, 0) scale(${1 + activePulse * 0.35})`,
              }}
            />
          </div>
        )}

        {/* Top Bar */}
        <header className="relative z-10 px-4 pt-safe flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold truncate">
                  {videoOn ? 'AI 视频电话' : 'AI 语音电话'}
                </span>
                <span className="text-[11px] font-mono text-white/75">{fmtDuration(elapsedSec)}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(true)}
                className="text-[10px] text-white/80 bg-white/10 backdrop-blur-md px-2 py-0.5 rounded-full mt-0.5 inline-flex items-center gap-1"
              >
                {currentVoice.emoji} {currentVoice.name} · {currentPersona.emoji} {currentPersona.label} ·{' '}
                {fastLocalVoice ? '极速' : '真人声'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleWebSearch}
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold backdrop-blur-md border flex items-center gap-1 ${
                webSearchEnabled
                  ? 'bg-sky-400/25 border-sky-300/50 text-sky-100'
                  : 'bg-white/10 border-white/15 text-white/60'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {webSearchEnabled ? '联网开' : '联网关'}
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              className="px-2.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-bold flex items-center gap-1"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              音色
            </button>
          </div>
        </header>

        {/* Video Camera Floating Controls */}
        {videoOn && (
          <div className="relative z-10 px-4 pt-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-emerald-300/40 text-[10px] font-bold text-emerald-200 flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${nativeCameraReady || !hasNativeCamera ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
                {nativeCameraReady || !hasNativeCamera ? '👁️ 画面已连接 · AI 可见' : '正在打开原生镜头...'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="px-2.5 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-xs font-semibold flex items-center gap-1"
                >
                  <SwitchCamera className="w-4 h-4" />
                  {facingMode === 'environment' ? '后置' : '前置'}
                </button>
                <button
                  type="button"
                  onClick={() => handleUserUtterance('帮我仔细看看当前镜头里的画面，告诉我你看到了什么')}
                  className="px-2.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF7E97] to-[#8B6CE8] text-xs font-bold flex items-center gap-1 shadow-md"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  看画面
                </button>
              </div>
            </div>
            {/* Live Vision Quick Superpower Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => handleUserUtterance('帮我识别镜头里这顿食物的热量和营养，并自动记录到营养记录')}
                className="shrink-0 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-emerald-300/35 text-[11px] font-semibold text-emerald-100 flex items-center gap-1"
              >
                <Salad className="w-3 h-3 text-emerald-300" /> 识餐记营养
              </button>
              <button
                type="button"
                onClick={() => handleUserUtterance('帮我看一下镜头里的消费小票或商品价格，自动帮我记一笔账')}
                className="shrink-0 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-amber-300/35 text-[11px] font-semibold text-amber-100 flex items-center gap-1"
              >
                <Wallet className="w-3 h-3 text-amber-300" /> 看小票记账
              </button>
              <button
                type="button"
                onClick={handleSaveLiveSnapshot}
                className="shrink-0 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-[11px] font-semibold text-white/90 flex items-center gap-1"
              >
                <Camera className="w-3 h-3 text-pink-300" /> 抓拍存相册
              </button>
            </div>
          </div>
        )}

        {/* Center Orb Stage */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6">
          {cameraError && videoOn && (
            <div className="mb-4 px-3.5 py-2 rounded-2xl bg-amber-500/20 border border-amber-300/40 text-xs text-amber-100 text-center">
              {cameraError}
            </div>
          )}

          {statusError && (
            <div className="mb-4 px-4 py-2.5 rounded-2xl bg-rose-500/25 border border-rose-300/40 text-xs text-rose-100 text-center leading-relaxed">
              {statusError}
            </div>
          )}

          {!videoOn ? (
            <button
              type="button"
              onClick={handleOrbTap}
              className="relative flex items-center justify-center focus:outline-none"
              aria-label="点击打断或继续说话"
            >
              {/* Outer Reactive Glow Ring */}
              <div
                className="w-52 h-52 rounded-full transition-transform duration-100 flex items-center justify-center"
                style={{
                  transform: `scale(${orbScale})`,
                  background:
                    phase === 'speaking'
                      ? 'radial-gradient(circle, rgba(255,141,161,0.45) 0%, rgba(139,108,232,0.22) 60%, transparent 75%)'
                      : phase === 'listening'
                      ? 'radial-gradient(circle, rgba(91,200,255,0.45) 0%, rgba(155,126,245,0.22) 60%, transparent 75%)'
                      : 'radial-gradient(circle, rgba(255,255,255,0.18) 0%, transparent 70%)',
                }}
              >
                {/* Inner Glowing Sphere */}
                <div
                  className={`w-36 h-36 rounded-full p-1.5 shadow-[0_0_50px_rgba(244,93,125,0.45)] transition-all duration-200 ${
                    phase === 'speaking'
                      ? 'bg-gradient-to-tr from-[#FF6B93] via-[#B46CE8] to-[#FFD2DC]'
                      : phase === 'listening'
                      ? 'bg-gradient-to-tr from-[#38BDF8] via-[#8B6CE8] to-[#F472B6]'
                      : 'bg-gradient-to-tr from-white/30 to-white/10'
                  }`}
                >
                  <img
                    src="./images/cat-avatar.jpg"
                    alt={petName}
                    className="w-full h-full rounded-full object-cover border-2 border-white/60"
                  />
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOrbTap}
              className="mt-auto mb-3 px-4 py-2 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center gap-2 text-xs font-bold"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  phase === 'speaking'
                    ? 'bg-pink-400 animate-ping'
                    : phase === 'listening'
                    ? 'bg-sky-400 animate-pulse'
                    : 'bg-amber-300'
                }`}
              />
              {phaseText}
            </button>
          )}

          {!videoOn && (
            <div className="mt-5 text-center space-y-1">
              <p className="text-base font-extrabold tracking-wide">{petName}</p>
              <p className="text-xs text-white/75 flex items-center justify-center gap-1.5">
                {phase === 'thinking' && <Sparkles className="w-3.5 h-3.5 text-pink-300 animate-spin" />}
                {phaseText}
              </p>
              {!hasNativeBridge && (
                <p className="text-[10px] text-white/45 pt-1">
                  网页预览可点右下角键盘体验；iPhone 端自动启用原生实时语音连麦
                </p>
              )}
            </div>
          )}
        </div>

        {/* Live Subtitle & Executed Action Badges */}
        <div className="relative z-10 px-4 pb-3 space-y-2">
          {actionBadges.length > 0 && (
            <div className="flex flex-wrap gap-1.5 justify-center">
              {actionBadges.map((b, i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/40 backdrop-blur-md text-[11px] font-bold text-emerald-100 flex items-center gap-1"
                >
                  {b.startsWith('✅') ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : b.startsWith('💰') ? (
                    <Wallet className="w-3 h-3" />
                  ) : b.startsWith('🥗') ? (
                    <Salad className="w-3 h-3" />
                  ) : (
                    <Globe className="w-3 h-3" />
                  )}
                  {b.replace(/^[✅💰🥗🌐]\s*/, '')}
                </span>
              ))}
            </div>
          )}

          <div className="rounded-3xl bg-black/45 backdrop-blur-xl border border-white/15 px-4 py-3 space-y-1.5 max-h-36 overflow-y-auto">
            {userSubtitle && (
              <p className="text-[11px] text-sky-200/90 leading-snug">
                <span className="font-bold text-sky-300">你：</span>
                {userSubtitle}
              </p>
            )}
            <p className="text-xs text-white/95 leading-relaxed">
              <span className="font-bold text-pink-300">{currentVoice.name}：</span>
              {aiSubtitle}
            </p>
          </div>
        </div>

        {/* Optional Quick Text Input Drawer (for noisy places) */}
        {showTextDrawer && (
          <form
            onSubmit={handleSendTyped}
            className="relative z-20 mx-4 mb-2 flex items-center gap-2 bg-white/15 backdrop-blur-xl border border-white/25 rounded-2xl p-1.5"
          >
            <input
              type="text"
              autoFocus
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder="打字插话（同样会语音回复你）..."
              className="flex-1 bg-transparent px-2.5 text-sm text-white placeholder:text-white/55 focus:outline-none"
            />
            <button
              type="submit"
              className="w-9 h-9 rounded-xl bg-gradient-to-r from-[#FF7E97] to-[#8B6CE8] text-white flex items-center justify-center"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Bottom FaceTime / Doubao Control Dock */}
        <footer className="relative z-10 px-5 pt-2 pb-safe pb-5">
          <div className="grid grid-cols-5 items-center justify-items-center gap-2">
            {/* Mute */}
            <button type="button" onClick={handleToggleMute} className="flex flex-col items-center gap-1">
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md border transition ${
                  muted
                    ? 'bg-white text-[#1A1528] border-white'
                    : 'bg-white/15 text-white border-white/20'
                }`}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </span>
              <span className="text-[10px] text-white/75">{muted ? '已静音' : '麦克风'}</span>
            </button>

            {/* Video Toggle */}
            <button
              type="button"
              onClick={() => setVideoOn((v) => !v)}
              className="flex flex-col items-center gap-1"
            >
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md border transition ${
                  videoOn
                    ? 'bg-white text-[#1A1528] border-white'
                    : 'bg-white/15 text-white border-white/20'
                }`}
              >
                {videoOn ? <Camera className="w-5 h-5" /> : <CameraOff className="w-5 h-5" />}
              </span>
              <span className="text-[10px] text-white/75">{videoOn ? '关视频' : '开视频'}</span>
            </button>

            {/* Hang Up */}
            <button type="button" onClick={handleHangUp} className="flex flex-col items-center gap-1">
              <span className="w-16 h-16 rounded-full bg-gradient-to-br from-[#FF4D6D] to-[#E11D48] text-white flex items-center justify-center shadow-[0_6px_25px_rgba(244,63,94,0.55)] active:scale-90 transition">
                <PhoneOff className="w-7 h-7" />
              </span>
              <span className="text-[10px] text-rose-200 font-semibold">挂断</span>
            </button>

            {/* Voice & Persona Settings (replaces accidental fast-mode thumb toggle next to Hang Up) */}
            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              className="flex flex-col items-center gap-1"
            >
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md border transition ${
                  showSettingsSheet
                    ? 'bg-white text-[#1A1528] border-white'
                    : 'bg-white/15 text-white border-white/20'
                }`}
              >
                <Volume2 className="w-5 h-5" />
              </span>
              <span className="text-[10px] text-white/75">{currentVoice.name}</span>
            </button>

            {/* Keyboard Input Drawer */}
            <button
              type="button"
              onClick={() => setShowTextDrawer((v) => !v)}
              className="flex flex-col items-center gap-1"
            >
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md border transition ${
                  showTextDrawer
                    ? 'bg-white text-[#1A1528] border-white'
                    : 'bg-white/15 text-white border-white/20'
                }`}
              >
                <Keyboard className="w-5 h-5" />
              </span>
              <span className="text-[10px] text-white/75">打字</span>
            </button>
          </div>
        </footer>

        {/* 12-Voice & Persona & Speed Settings Sheet */}
        {showSettingsSheet && (
          <div className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-end justify-center">
            <div className="w-full max-w-md bg-[#1D1731] text-white rounded-t-3xl p-5 pb-safe space-y-4 max-h-[82vh] overflow-y-auto border-t border-white/15 animate-pop-in">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-pink-300" /> 通话音色 · 人设 · 速度设置
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSettingsSheet(false)}
                  className="p-1.5 rounded-full bg-white/10 text-white/80"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Speed Mode Toggle */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-white/75">响应模式</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFastLocalVoice(false)}
                    className={`p-2.5 rounded-2xl border text-left transition ${
                      !fastLocalVoice
                        ? 'bg-pink-500/25 border-pink-400 text-white'
                        : 'bg-white/5 border-white/10 text-white/70'
                    }`}
                  >
                    <p className="text-xs font-extrabold">🎙️ 真人音色（推荐）</p>
                    <p className="text-[10px] text-white/65 mt-0.5">12 种神经拟真音色 · 首句抢跑 ~1.1s</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFastLocalVoice(true)}
                    className={`p-2.5 rounded-2xl border text-left transition ${
                      fastLocalVoice
                        ? 'bg-amber-400/25 border-amber-300 text-white'
                        : 'bg-white/5 border-white/10 text-white/70'
                    }`}
                  >
                    <p className="text-xs font-extrabold">⚡ 极速秒回</p>
                    <p className="text-[10px] text-white/65 mt-0.5">本机零延迟播报 · ~0.6–0.8s 开口</p>
                  </button>
                </div>
              </div>

              {/* Speech Rate */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-white/75">说话语速</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {SPEECH_RATE_OPTIONS.map((opt, idx) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setRateIdx(idx)}
                      className={`py-2 rounded-xl text-[11px] font-bold border ${
                        rateIdx === idx
                          ? 'bg-white text-[#1A1528] border-white'
                          : 'bg-white/5 text-white/75 border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 Call Personas */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-white/75">通话角色人设</p>
                <div className="grid grid-cols-2 gap-2">
                  {CALL_PERSONAS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPersonaId(p.id)}
                      className={`p-2.5 rounded-2xl border text-left transition ${
                        personaId === p.id
                          ? 'bg-purple-500/30 border-purple-300 text-white'
                          : 'bg-white/5 border-white/10 text-white/75'
                      }`}
                    >
                      <p className="text-xs font-extrabold">
                        {p.emoji} {p.label}
                      </p>
                      <p className="text-[10px] text-white/60 mt-0.5 line-clamp-1">{p.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* 12 Neural Human Voices grouped */}
              {(['女声', '男声', '方言与英语'] as const).map((grp) => (
                <div key={grp} className="space-y-1.5">
                  <p className="text-xs font-bold text-white/75">
                    {grp}（点击即可切换并试听）
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {VOICE_PRESETS.filter((v) => v.group === grp).map((v) => {
                      const selected = v.id === voiceId;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handlePreviewVoice(v.id, v.sampleText, v.lang)}
                          className={`p-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition ${
                            selected
                              ? 'bg-gradient-to-r from-[#FF7E97]/35 to-[#8B6CE8]/35 border-pink-300 text-white'
                              : 'bg-white/5 border-white/10 text-white/80'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold truncate">
                              {v.emoji} {v.name}
                            </p>
                            <p className="text-[10px] text-white/60 truncate">{v.tag}</p>
                          </div>
                          <Volume2 className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-pink-300' : 'text-white/40'}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
