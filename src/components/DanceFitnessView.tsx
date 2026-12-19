import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  FlipHorizontal2,
  FolderPlus,
  Gauge,
  Heart,
  Maximize2,
  Music,
  Pause,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FilesetResolver, PoseLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { WorkoutRecord } from '../types';
import { getLocalDateStr, triggerHaptic } from '../utils/standaloneAi';
import {
  DANCE_CATALOG_URL,
  DEFAULT_DANCE_CATEGORIES,
  DEFAULT_DANCE_VIDEOS,
  DanceCategory,
  DanceVideoItem,
  TargetPose,
  formatDuration,
} from '../data/danceCatalog';

interface DanceFitnessViewProps {
  records: WorkoutRecord[];
  onSaveWorkout: (rec: Omit<WorkoutRecord, 'id'>) => void;
  onClose: () => void;
}

interface PoseCue {
  name: string;
  tip: string;
  targetPose: TargetPose;
}

const POSE_CUES_MAP: Record<TargetPose, PoseCue[]> = {
  'shan-bang': [
    { name: '双山膀', tip: '沉肩垂肘，双臂如抱满月般向两侧撑圆~', targetPose: 'shan-bang' },
    { name: '左托按掌', tip: '左手弧形托举过眉梢，右手轻按胯旁！', targetPose: 'tuo-zhang' },
    { name: '顺风旗', tip: '一臂斜上托举，另一臂平展拉长颈肩线条~', targetPose: 'shun-feng-qi' },
  ],
  'tuo-zhang': [
    { name: '斜托掌', tip: '手腕放松微提，切忌耸肩，呼吸均匀绵长', targetPose: 'tuo-zhang' },
    { name: '双山膀抱圆', tip: '肘部微弯不要夹紧腋下，保持柔和韵律', targetPose: 'shan-bang' },
  ],
  'shun-feng-qi': [
    { name: '顺风旗', tip: '一手斜上举、另一手侧平展，眼神追随指尖~', targetPose: 'shun-feng-qi' },
    { name: '正按掌', tip: '气息下沉，双肩放松往下压，立稳身体中轴！', targetPose: 'an-zhang' },
  ],
  'an-zhang': [
    { name: '沉肩立身', tip: '双肩下沉，头顶向上延伸，核心收紧！', targetPose: 'an-zhang' },
    { name: '开肩舒展', tip: '打开胸腔，拒绝含胸驼背~', targetPose: 'open-chest' },
  ],
  'kpop-frame': [
    { name: '甜酷框手', tip: '双手举至肩前左右对称架起，卡住重拍！', targetPose: 'kpop-frame' },
    { name: '左臂 Wave', tip: '左臂干脆展开，右手收腰卡点！', targetPose: 'kpop-wave-l' },
    { name: '右臂 Wave', tip: '换右臂快速展开伸直，自信看镜头~', targetPose: 'kpop-wave-r' },
  ],
  'kpop-wave-l': [
    { name: '左臂延伸', tip: '左臂向侧上方干脆打开，带出律动感~', targetPose: 'kpop-wave-l' },
    { name: '右臂切换', tip: '紧接右臂切换，保持上身稳定不晃！', targetPose: 'kpop-wave-r' },
  ],
  'kpop-wave-r': [
    { name: '副歌右甩臂', tip: '动作干脆利落，踩准重低音鼓点！', targetPose: 'kpop-wave-r' },
    { name: '框手定格', tip: '双臂架起定格一秒，帅气收尾！', targetPose: 'kpop-frame' },
  ],
  'squat-down': [
    { name: '标准下蹲', tip: '膝盖柔和弯曲下沉，上身挺拔不前趴！', targetPose: 'squat-down' },
    { name: '立身起势', tip: '臀腿发力平稳起身，核心收紧~', targetPose: 'squat-up' },
  ],
  'squat-up': [
    { name: '舒展站姿', tip: '双脚站稳，呼吸放缓，充分延展身体线条', targetPose: 'squat-up' },
    { name: '柔和屈膝', tip: '膝盖微屈缓冲，放松下肢肌肉~', targetPose: 'squat-down' },
  ],
  'open-chest': [
    { name: '双臂扩胸', tip: '双臂向两侧充分打开，舒展肩颈与胸腔~', targetPose: 'open-chest' },
    { name: '沉肩稳态', tip: '双肩自然下沉，感受全身舒展轻盈！', targetPose: 'an-zhang' },
  ],
};

const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

const PLAYBACK_RATES = [0.5, 0.75, 1.0, 1.25];

function calcAngle(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag1 = Math.hypot(abx, aby);
  const mag2 = Math.hypot(cbx, cby);
  if (mag1 === 0 || mag2 === 0) return 180;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export const DanceFitnessView: React.FC<DanceFitnessViewProps> = ({
  records,
  onSaveWorkout,
  onClose,
}) => {
  // Video library state (real human dance videos with audio)
  const [categories, setCategories] = useState<DanceCategory[]>(DEFAULT_DANCE_CATEGORIES);
  const [videos, setVideos] = useState<DanceVideoItem[]>(DEFAULT_DANCE_VIDEOS);
  const [importedVideos, setImportedVideos] = useState<DanceVideoItem[]>([]);
  const [danceQuery, setDanceQuery] = useState('');
  const [showAllWorkouts, setShowAllWorkouts] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mm_dance_favs_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({
    favorites: true,
    classical: true,
    kpop: true,
    jazz: false,
    cardio: false,
    ballet: false,
    stretch: false,
    imported: true,
  });

  const toggleFavoriteDance = (videoId: string) => {
    triggerHaptic('light');
    setFavoriteIds((prev) => {
      const next = prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [videoId, ...prev];
      try {
        localStorage.setItem('mm_dance_favs_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  // Active video & fullscreen player state
  const [selectedVideo, setSelectedVideo] = useState<DanceVideoItem>(DEFAULT_DANCE_VIDEOS[0]);
  const [fullscreenVideo, setFullscreenVideo] = useState<DanceVideoItem | null>(null);
  const [fsPlaying, setFsPlaying] = useState(true);
  const [fsMuted, setFsMuted] = useState(false); // Sound ON by default!
  const [fsMirrored, setFsMirrored] = useState(false);
  const [fsLoop, setFsLoop] = useState(true);
  const [fsRate, setFsRate] = useState(1.0);
  const [fsTime, setFsTime] = useState(0);
  const [fsDuration, setFsDuration] = useState(0);
  const [fsLoading, setFsLoading] = useState(true);
  const [fsError, setFsError] = useState<string | null>(null);
  const [fsReloadSeq, setFsReloadSeq] = useState(0);

  // AI Camera Pose Coach panel state (collapsible)
  const [showAiCoach, setShowAiCoach] = useState(false);
  const [useCamera, setUseCamera] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [cueIndex, setCueIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [score, setScore] = useState(92);
  const [reps, setReps] = useState(0);
  const [coachText, setCoachText] = useState('选好真人视频后点击「开始跟练」，可开启摄像头实时纠错~');
  const [poseStatus, setPoseStatus] = useState<'good' | 'adjust' | 'idle'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [recordedExt, setRecordedExt] = useState<'mp4' | 'webm'>('mp4');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const fsVideoRef = useRef<HTMLVideoElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const squatStageRef = useRef<'up' | 'down'>('up');
  const lastSpokenRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const videoInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const aiPanelRef = useRef<HTMLDivElement>(null);
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Sync latest live catalog from HK HTTPS server (non-blocking)
  useEffect(() => {
    fetch(DANCE_CATALOG_URL, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.categories) && data.categories.length > 0 && Array.isArray(data.videos) && data.videos.length > 0) {
          setCategories(data.categories);
          setVideos(data.videos);
        }
      })
      .catch(() => {
        // Fallback smoothly to built-in catalog metadata
      });
  }, []);

  // Listen for native iOS save-to-Photos result
  useEffect(() => {
    const onSaveResult = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.message) {
        setSaveNotice(String(detail.message));
        setTimeout(() => setSaveNotice(null), 3500);
      }
    };
    window.addEventListener('saveMediaResult', onSaveResult);
    return () => window.removeEventListener('saveMediaResult', onSaveResult);
  }, []);

  const allVideos = useMemo(() => [...importedVideos, ...videos], [importedVideos, videos]);

  const filteredVideos = useMemo(() => {
    const q = danceQuery.trim().toLowerCase();
    if (!q) return allVideos;
    return allVideos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.tag.toLowerCase().includes(q) ||
        v.level.toLowerCase().includes(q) ||
        v.desc.toLowerCase().includes(q)
    );
  }, [allVideos, danceQuery]);

  const favoriteVideos = useMemo(
    () => filteredVideos.filter((v) => favoriteIds.includes(v.id)),
    [filteredVideos, favoriteIds]
  );

  const allCategories = useMemo(() => {
    const extra: DanceCategory[] = [];
    if (favoriteVideos.length > 0) {
      extra.push({
        id: 'favorites',
        name: '我的收藏舞曲',
        emoji: '❤️',
        color: '#F45D7D',
        bg: '#FFF0F4',
        desc: '点亮爱心收藏的常跳舞曲，随时一键跟练',
      });
    }
    if (importedVideos.length > 0) {
      extra.push({
        id: 'imported',
        name: '我的导入视频',
        emoji: '🎬',
        color: '#F45D7D',
        bg: '#FFF0F4',
        desc: '从手机相册导入的专属舞蹈视频，支持全屏、有声与镜像慢放',
      });
    }
    return [...extra, ...categories];
  }, [categories, importedVideos.length, favoriteVideos.length]);

  const videosByCategory = useMemo(() => {
    const map: Record<string, DanceVideoItem[]> = {};
    for (const c of allCategories) map[c.id] = [];
    if (favoriteVideos.length > 0) {
      map['favorites'] = favoriteVideos;
    }
    for (const v of filteredVideos) {
      if (!map[v.category]) map[v.category] = [];
      map[v.category].push(v);
    }
    return map;
  }, [allCategories, filteredVideos, favoriteVideos]);

  const allExpanded = useMemo(
    () => allCategories.every((c) => Boolean(expandedMap[c.id])),
    [allCategories, expandedMap]
  );

  const toggleAllCategories = () => {
    const nextVal = !allExpanded;
    const next: Record<string, boolean> = {};
    for (const c of allCategories) next[c.id] = nextVal;
    setExpandedMap(next);
  };

  const toggleCategory = (catId: string) => {
    setExpandedMap((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const jumpAndExpandCategory = (catId: string) => {
    setExpandedMap((prev) => ({ ...prev, [catId]: true }));
    setTimeout(() => {
      categoryRefs.current[catId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const openFullscreenVideo = (item: DanceVideoItem) => {
    setSelectedVideo(item);
    setFullscreenVideo(item);
    setFsPlaying(true);
    setFsMuted(false);
    setFsLoading(true);
    setFsError(null);
    setFsReloadSeq((n) => n + 1);
    setFsTime(0);
    setFsDuration(item.durationSec || 0);
  };

  // Sync playback rate & sound when fullscreen video changes
  useEffect(() => {
    const el = fsVideoRef.current;
    if (!el || !fullscreenVideo) return;
    el.muted = fsMuted;
    el.volume = 1.0;
    el.playbackRate = fsRate;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // If browser policy blocks unmuted autoplay on desktop, let user tap play
        setFsPlaying(false);
      });
    }
  }, [fullscreenVideo]);

  useEffect(() => {
    const el = fsVideoRef.current;
    if (!el) return;
    el.muted = fsMuted;
    if (!fsMuted) el.volume = 1.0;
  }, [fsMuted]);

  useEffect(() => {
    const el = fsVideoRef.current;
    if (!el) return;
    el.playbackRate = fsRate;
  }, [fsRate]);

  const toggleFsPlay = () => {
    const el = fsVideoRef.current;
    if (!el) return;
    if (el.paused) {
      el.muted = fsMuted;
      el.play().then(() => setFsPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setFsPlaying(false);
    }
  };

  const enterNativeFullscreen = () => {
    const el = fsVideoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    try {
      if (typeof el.webkitEnterFullscreen === 'function') {
        el.webkitEnterFullscreen();
      } else if (typeof el.requestFullscreen === 'function') {
        el.requestFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  const switchFullscreenSibling = (delta: number) => {
    if (!fullscreenVideo) return;
    const list = videosByCategory[fullscreenVideo.category] || allVideos;
    if (list.length <= 1) return;
    const idx = list.findIndex((v) => v.id === fullscreenVideo.id);
    const next = list[(idx + delta + list.length) % list.length];
    openFullscreenVideo(next);
  };

  const cycleRate = () => {
    const idx = PLAYBACK_RATES.indexOf(fsRate);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setFsRate(next);
  };

  const handleSaveVideoToPhone = (item: DanceVideoItem) => {
    if (item.isLocalImport) {
      setSaveNotice('该视频来自你的手机相册，无需重复保存 ✨');
      setTimeout(() => setSaveNotice(null), 2600);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const saveBridge = (window as any)?.webkit?.messageHandlers?.saveMedia;
    if (saveBridge) {
      saveBridge.postMessage({ url: item.videoUrl, path: item.videoUrl });
      return;
    }
    const a = document.createElement('a');
    a.href = item.videoUrl;
    a.download = `${item.title}.mp4`;
    a.target = '_blank';
    a.click();
    setSaveNotice('已开始下载高清真人有声舞蹈视频 ✨');
    setTimeout(() => setSaveNotice(null), 2600);
  };

  const handleImportMyVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    const cleanTitle = file.name.replace(/\.[^.]+$/, '') || '我的相册舞蹈视频';
    const newItem: DanceVideoItem = {
      id: `local-${Date.now()}`,
      category: 'imported',
      title: cleanTitle,
      tag: '相册导入',
      level: '自定义',
      bpm: 100,
      kcalPerMin: 7.5,
      targetPose: 'open-chest',
      desc: '从手机相册导入的高清真人视频，支持全屏、有声、镜像与慢放跟跳',
      durationSec: 60,
      hasAudio: true,
      videoUrl: blobUrl,
      thumbUrl: '',
      isLocalImport: true,
    };
    setImportedVideos((prev) => [newItem, ...prev]);
    setExpandedMap((prev) => ({ ...prev, imported: true }));
    openFullscreenVideo(newItem);
    e.target.value = '';
  };

  // --- MediaPipe AI Camera Pose Coaching (kept intact) ---
  const activeCues = POSE_CUES_MAP[selectedVideo.targetPose] || POSE_CUES_MAP['shan-bang'];
  const currentCue = activeCues[cueIndex % activeCues.length];
  const cueRef = useRef<PoseCue>(currentCue);
  const selectedVideoRef = useRef<DanceVideoItem>(selectedVideo);
  const poseStatusRef = useRef<'good' | 'adjust' | 'idle'>('idle');
  cueRef.current = currentCue;
  selectedVideoRef.current = selectedVideo;

  const speakGuide = (text: string) => {
    if (!voiceOn || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = Date.now();
    if (lastSpokenRef.current.text === text && now - lastSpokenRef.current.at < 4500) return;
    lastSpokenRef.current = { text, at: now };
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  };

  const ensureLandmarker = async () => {
    if (landmarkerRef.current) {
      setModelReady(true);
      return landmarkerRef.current;
    }
    setModelLoading(true);
    try {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: './mediapipe/pose_landmarker_lite.task', delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
      landmarkerRef.current = landmarker;
      setModelReady(true);
      return landmarker;
    } catch {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: './mediapipe/pose_landmarker_lite.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
      landmarkerRef.current = landmarker;
      setModelReady(true);
      return landmarker;
    } finally {
      setModelLoading(false);
    }
  };

  const stopCameraAndLoop = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraAndLoop();
    };
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    const beatMs = Math.round((60 / Math.max(60, selectedVideo.bpm)) * 1000 * 6);
    const beatTimer = setInterval(() => setCueIndex((i) => (i + 1) % activeCues.length), beatMs);
    return () => {
      clearInterval(timer);
      clearInterval(beatTimer);
    };
  }, [isRunning, selectedVideo, activeCues.length]);

  const evaluatePose = (landmarks: NormalizedLandmark[]) => {
    const nose = landmarks[0];
    const lEar = landmarks[7];
    const rEar = landmarks[8];
    const lShoulder = landmarks[11];
    const rShoulder = landmarks[12];
    const lElbow = landmarks[13];
    const rElbow = landmarks[14];
    const lWrist = landmarks[15];
    const rWrist = landmarks[16];
    const lHip = landmarks[23];
    const rHip = landmarks[24];
    const lKnee = landmarks[25];
    const rKnee = landmarks[26];
    const lAnkle = landmarks[27];
    const rAnkle = landmarks[28];

    if (!lShoulder || !rShoulder || !lWrist || !rWrist) {
      setPoseStatus('adjust');
      setCoachText('再往后退半步，让镜头完整拍到你的双肩与手臂~');
      return;
    }

    const shoulderWidth = Math.max(0.08, Math.abs(lShoulder.x - rShoulder.x));
    const neckLeft = lEar ? lShoulder.y - lEar.y : 0.14;
    const neckRight = rEar ? rShoulder.y - rEar.y : 0.14;
    const avgNeck = (neckLeft + neckRight) / 2;

    const activeCue = cueRef.current;

    if (
      (activeCue.targetPose === 'squat-down' || activeCue.targetPose === 'squat-up') &&
      lHip &&
      lKnee &&
      lAnkle &&
      rHip &&
      rKnee &&
      rAnkle
    ) {
      const avgAngle = (calcAngle(lHip, lKnee, lAnkle) + calcAngle(rHip, rKnee, rAnkle)) / 2;
      if (avgAngle < 130 && squatStageRef.current === 'up') {
        squatStageRef.current = 'down';
        poseStatusRef.current = 'good';
        setPoseStatus('good');
        setScore((s) => Math.min(99, Math.round(s * 0.7 + 96 * 0.3)));
        setCoachText('下沉控制很稳！保持上身挺拔，不要含胸驼背~');
      } else if (avgAngle > 158 && squatStageRef.current === 'down') {
        squatStageRef.current = 'up';
        setReps((r) => {
          const next = r + 1;
          speakGuide(`完成第${next}次，动作很标准`);
          return next;
        });
        poseStatusRef.current = 'good';
        setPoseStatus('good');
        setCoachText('完成 1 次标准动作 ✨');
      }
      return;
    }

    if (avgNeck < shoulderWidth * 0.32) {
      poseStatusRef.current = 'adjust';
      setPoseStatus('adjust');
      setScore((s) => Math.max(72, s - 1));
      setCoachText('有点耸肩啦，把双肩轻轻往下沉，把脖子拉长会更有气质~');
      return;
    }

    const lElbowAngle = lElbow ? calcAngle(lShoulder, lElbow, lWrist) : 160;
    const rElbowAngle = rElbow ? calcAngle(rShoulder, rElbow, rWrist) : 160;
    const leftUp = nose ? lWrist.y < nose.y + 0.03 : lWrist.y < lShoulder.y - 0.1;
    const rightUp = nose ? rWrist.y < nose.y + 0.03 : rWrist.y < rShoulder.y - 0.1;
    const leftOut = Math.abs(lWrist.x - lShoulder.x) > shoulderWidth * 0.6;
    const rightOut = Math.abs(rWrist.x - rShoulder.x) > shoulderWidth * 0.6;

    let ok = false;
    if (activeCue.targetPose === 'shan-bang') {
      ok = leftOut && rightOut && lElbowAngle > 85 && lElbowAngle < 165 && rElbowAngle > 85 && rElbowAngle < 165;
    } else if (activeCue.targetPose === 'tuo-zhang') {
      ok = (leftUp && !rightUp) || (rightUp && !leftUp);
    } else if (activeCue.targetPose === 'shun-feng-qi') {
      ok = (leftUp && rightOut) || (rightUp && leftOut);
    } else if (activeCue.targetPose === 'kpop-frame') {
      ok = lElbowAngle < 120 && rElbowAngle < 120 && lWrist.y < lShoulder.y + 0.05 && rWrist.y < rShoulder.y + 0.05;
    } else if (activeCue.targetPose === 'kpop-wave-l') {
      ok = leftOut || leftUp;
    } else if (activeCue.targetPose === 'kpop-wave-r') {
      ok = rightOut || rightUp;
    } else if (activeCue.targetPose === 'open-chest') {
      ok = leftOut && rightOut;
    } else {
      ok = lWrist.y > lShoulder.y + 0.08 && rWrist.y > rShoulder.y + 0.08;
    }

    if (ok) {
      poseStatusRef.current = 'good';
      setPoseStatus('good');
      setScore((s) => Math.min(99, Math.round(s * 0.78 + 98 * 0.22)));
      setCoachText(`「${activeCue.name}」身段非常标准！继续保持 ✨`);
    } else {
      poseStatusRef.current = 'adjust';
      setPoseStatus('adjust');
      setScore((s) => Math.max(72, Math.round(s * 0.93 + 80 * 0.07)));
      setCoachText(activeCue.tip);
    }
  };

  const startDetectionLoop = (landmarker: PoseLandmarker) => {
    let lastVideoTime = -1;
    const renderFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;

      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const result = landmarker.detectForVideo(video, performance.now());
          const landmarks = result.landmarks?.[0];
          if (landmarks) {
            evaluatePose(landmarks);
            const isGood = poseStatusRef.current !== 'adjust';
            ctx.strokeStyle = isGood ? '#35D08A' : '#FF6B8B';
            ctx.lineWidth = 4;
            for (const [a, b] of POSE_CONNECTIONS) {
              const p1 = landmarks[a];
              const p2 = landmarks[b];
              if (p1 && p2) {
                ctx.beginPath();
                ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
                ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
                ctx.stroke();
              }
            }
            for (let i = 11; i <= 28; i++) {
              const pt = landmarks[i];
              if (!pt) continue;
              ctx.beginPath();
              ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 5, 0, Math.PI * 2);
              ctx.fillStyle = '#FFFFFF';
              ctx.fill();
              ctx.lineWidth = 2.5;
              ctx.strokeStyle = isGood ? '#35D08A' : '#FF6B8B';
              ctx.stroke();
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(renderFrame);
    };
    rafRef.current = requestAnimationFrame(renderFrame);
  };

  const startRecordingStream = (stream: MediaStream) => {
    try {
      if (typeof MediaRecorder === 'undefined') return;
      const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
        { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ];
      const picked = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || { mime: '', ext: 'webm' as const };
      setRecordedExt(picked.ext);
      chunksRef.current = [];
      const rec = new MediaRecorder(stream, {
        ...(picked.mime ? { mimeType: picked.mime } : {}),
        videoBitsPerSecond: 2500000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: picked.mime || 'video/webm' });
          const url = URL.createObjectURL(blob);
          setRecordedVideoUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
          });
        }
      };
      rec.start(500);
      recorderRef.current = rec;
    } catch {
      // ignore
    }
  };

  const handleStartAiCoach = async () => {
    setCameraError(null);
    setElapsedSec(0);
    setReps(0);
    setScore(92);
    setCueIndex(0);
    setIsRunning(true);

    if (!useCamera) {
      setPoseStatus('good');
      setCoachText(`纯节拍练习中：${activeCues[0].tip}`);
      speakGuide(`开始${selectedVideo.title}，${activeCues[0].tip}`);
      return;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('当前环境限制摄像头开启，可点「测视频」上传一段练舞视频进行 AI 姿态检测~');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      startRecordingStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const landmarker = await ensureLandmarker();
      setCoachText('AI 骨骼教练已就位！先沉肩立腰，跟着节拍起舞吧~');
      speakGuide(`开始${selectedVideo.title}`);
      startDetectionLoop(landmarker);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '摄像头开启失败';
      setCameraError(msg);
      setCoachText('已切换节拍提示模式，也可上传练舞视频进行 AI 姿态检测~');
    }
  };

  const handleVideoFileAnalyze = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    stopCameraAndLoop();
    setUseCamera(true);
    setIsRunning(true);
    const url = URL.createObjectURL(file);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.src = url;
      videoRef.current.loop = true;
      await videoRef.current.play();
      const landmarker = await ensureLandmarker();
      setCoachText('正在用 AI 骨骼模型逐帧检查你的舞蹈身段与肩线...');
      startDetectionLoop(landmarker);
    }
    e.target.value = '';
  };

  const handleStopAndSave = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    stopCameraAndLoop();
    setIsRunning(false);
    if (elapsedSec >= 3) {
      const calories = Math.max(1, Math.round((elapsedSec / 60) * selectedVideo.kcalPerMin));
      onSaveWorkout({
        courseTitle: selectedVideo.title,
        durationSec: elapsedSec,
        score,
        reps,
        calories,
        date: getLocalDateStr(),
      });
    }
    setPoseStatus('idle');
    setCoachText(`辛苦啦！这次「${selectedVideo.title}」练习已保存，记得喝水拉伸~`);
  };

  const handleFullscreenCheckIn = () => {
    if (!fullscreenVideo) return;
    const practicedSec = Math.max(30, Math.round(fsTime > 15 ? fsTime : fullscreenVideo.durationSec || 45));
    const calories = Math.max(3, Math.round((practicedSec / 60) * fullscreenVideo.kcalPerMin));
    triggerHaptic('success');
    onSaveWorkout({
      courseTitle: fullscreenVideo.title,
      durationSec: practicedSec,
      score: 95,
      reps: Math.max(1, Math.round(practicedSec / 15)),
      calories,
      date: getLocalDateStr(),
    });
    setSaveNotice(`已完成「${fullscreenVideo.title}」跟练打卡（燃脂 ${calories} kcal）✓`);
    setTimeout(() => setSaveNotice(null), 2600);
  };

  const jumpToAiCoachFromPlayer = () => {
    if (fullscreenVideo) setSelectedVideo(fullscreenVideo);
    setFullscreenVideo(null);
    setShowAiCoach(true);
    setTimeout(() => {
      aiPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const totalMins = Math.round(records.reduce((s, r) => s + r.durationSec, 0) / 60);
  const totalKcal = records.reduce((s, r) => s + r.calories, 0);

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#FFF9F7] to-[#FFF0F4] overflow-y-auto animate-pop-in">
      <div className="max-w-md mx-auto px-4 pt-safe pb-16 space-y-3.5">
        {/* Top Header */}
        <div className="flex items-center justify-between pt-2 gap-2">
          <button
            onClick={() => {
              stopCameraAndLoop();
              onClose();
            }}
            className="flex items-center gap-1.5 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white border border-pink-100 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            真人舞蹈视频馆
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => importInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-pink-100 text-[11px] font-semibold text-[#F45D7D] shadow-xs"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              导入视频
            </button>
            <button
              onClick={toggleAllCategories}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-[11px] font-bold shadow-xs"
            >
              {allExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {allExpanded ? '全部收起' : '全部展开'}
            </button>
          </div>
          <input
            ref={importInputRef}
            type="file"
            accept="video/*"
            onChange={handleImportMyVideo}
            className="hidden"
          />
        </div>

        {/* Summary Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#262235] via-[#3A304A] to-[#4D344E] text-white p-3.5 flex items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold text-[#FCE3A6] flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5" />
              {allCategories.length} 大舞种分类 · {allVideos.length} 条高清真人有声视频
            </p>
            <p className="text-[11px] text-white/80 leading-relaxed">
              点击任意视频即享 <span className="text-[#FF9BB3] font-bold">全屏有声跟跳</span>、镜像翻转与 0.5x 慢速分解
            </p>
          </div>
          <button
            onClick={() => openFullscreenVideo(selectedVideo)}
            className="shrink-0 px-3 py-2 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-bold flex items-center gap-1 shadow-md"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            全屏看
          </button>
        </div>

        {saveNotice && (
          <div className="rounded-2xl bg-[#EEFDF5] border border-[#28A066]/30 px-3.5 py-2 text-xs text-[#1E7A4D] font-semibold animate-pop-in">
            {saveNotice}
          </div>
        )}

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#9A8990] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={danceQuery}
            onChange={(e) => setDanceQuery(e.target.value)}
            placeholder="搜索古典舞、女团舞、爵士、燃脂、入门..."
            className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-white border border-pink-100 text-xs text-[#3A2E33] focus:outline-none focus:border-[#FF7E97] shadow-2xs"
          />
          {danceQuery && (
            <button
              onClick={() => setDanceQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9A8990]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Multi-row Category Quick Jump Grid (NO horizontal scroll!) */}
        <div className="soft-card p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#3A2E33]">全部分类（点击直接展开定位）</span>
            <span className="text-[10px] text-[#8E7F85]">免 VPN 极速播放</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {allCategories.map((cat) => {
              const count = (videosByCategory[cat.id] || []).length;
              const isOpen = Boolean(danceQuery.trim()) || Boolean(expandedMap[cat.id]);
              return (
                <button
                  key={cat.id}
                  onClick={() => jumpAndExpandCategory(cat.id)}
                  style={{ backgroundColor: isOpen ? cat.bg : '#FFF9FA', borderColor: isOpen ? `${cat.color}55` : '#FCE7F3' }}
                  className="rounded-2xl border p-2.5 text-left flex flex-col justify-between gap-1 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg leading-none">{cat.emoji}</span>
                    <span
                      style={{ color: cat.color, backgroundColor: '#FFFFFF' }}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-2xs"
                    >
                      {count}条
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-[#3A2E33] leading-tight line-clamp-1">
                    {cat.name.split('·')[0].trim()}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Expandable Category Accordions with 2-Column Real Human Video Cards */}
        <div className="space-y-3">
          {allCategories.map((cat) => {
            const list = videosByCategory[cat.id] || [];
            if (list.length === 0) return null;
            const isOpen = Boolean(danceQuery.trim()) || Boolean(expandedMap[cat.id]);
            return (
              <div
                key={cat.id}
                ref={(el) => {
                  categoryRefs.current[cat.id] = el;
                }}
                className="soft-card overflow-hidden"
              >
                {/* Accordion Header */}
                <button
                  onClick={() => toggleCategory(cat.id)}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left"
                  style={{ backgroundColor: isOpen ? cat.bg : '#FFFFFF' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-2xl bg-white flex items-center justify-center text-lg shadow-2xs shrink-0">
                      {cat.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-[#3A2E33] truncate">{cat.name}</h3>
                        <span
                          style={{ color: cat.color }}
                          className="text-[10px] font-bold bg-white/90 px-2 py-0.5 rounded-full shrink-0"
                        >
                          {list.length} 个真人视频
                        </span>
                      </div>
                      <p className="text-[11px] text-[#7A6B70] truncate mt-0.5">{cat.desc}</p>
                    </div>
                  </div>
                  <span
                    className={`w-7 h-7 rounded-full bg-white/90 flex items-center justify-center text-[#7A6B70] shrink-0 transition-transform duration-300 ${
                      isOpen ? 'rotate-180 text-[#F45D7D]' : ''
                    }`}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </span>
                </button>

                {/* Expanded 2-Column Real Dancer Grid */}
                {isOpen && (
                  <div className="p-3 pt-2.5 bg-white grid grid-cols-2 gap-2.5 animate-pop-in">
                    {list.map((item) => {
                      const isSelected = selectedVideo.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl overflow-hidden border flex flex-col bg-[#FFFBFB] transition ${
                            isSelected ? 'border-[#FF7E97] ring-2 ring-[#FFE0E8]' : 'border-pink-100/90'
                          }`}
                        >
                          {/* Video Real Cover Thumbnail -> Click to Watch Fullscreen With Sound */}
                          <button
                            onClick={() => openFullscreenVideo(item)}
                            className="relative aspect-[16/10] w-full bg-[#241E2B] overflow-hidden group text-left"
                          >
                            {item.thumbUrl ? (
                              <img
                                src={item.thumbUrl}
                                alt={item.title}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#3A2D46] to-[#F45D7D] text-white text-xs font-bold">
                                🎬 相册视频
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                            {/* Top-left difficulty pill */}
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-[9px] font-bold text-white">
                              {item.level}
                            </span>

                            {/* Top-right Fullscreen badge */}
                            <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 backdrop-blur-xs text-white flex items-center justify-center">
                              <Maximize2 className="w-3 h-3" />
                            </span>

                            {/* Center Play Icon */}
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="w-9 h-9 rounded-full bg-white/90 text-[#F45D7D] flex items-center justify-center shadow-md">
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </span>
                            </span>

                            {/* Bottom-right Audio + Duration */}
                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/65 text-[9px] font-semibold text-white flex items-center gap-1">
                              <Volume2 className="w-2.5 h-2.5 text-[#FCE3A6]" />
                              {formatDuration(item.durationSec)}
                            </span>
                          </button>

                          {/* Card Footer */}
                          <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                            <button
                              onClick={() => openFullscreenVideo(item)}
                              className="text-left"
                            >
                              <p className="text-[11px] font-bold text-[#3A2E33] leading-snug line-clamp-2">
                                {item.title}
                              </p>
                            </button>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9px] text-[#8E7F85] truncate">
                                {item.tag} · {item.bpm} BPM
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => toggleFavoriteDance(item.id)}
                                  className={`p-1 rounded-full transition ${
                                    favoriteIds.includes(item.id)
                                      ? 'bg-[#FFEAF0] text-[#F45D7D]'
                                      : 'bg-[#FFF7F9] text-[#C5B3BA]'
                                  }`}
                                  title={favoriteIds.includes(item.id) ? '取消收藏' : '收藏舞曲'}
                                >
                                  <Heart className={`w-3 h-3 ${favoriteIds.includes(item.id) ? 'fill-current' : ''}`} />
                                </button>
                                <button
                                  onClick={() => handleSaveVideoToPhone(item)}
                                  className="p-1 rounded-full bg-[#FFF2F5] text-[#F45D7D]"
                                  title="保存到手机相册"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Collapsible AI Camera Pose Coach Section */}
        <div ref={aiPanelRef} className="soft-card overflow-hidden">
          <button
            onClick={() => setShowAiCoach((v) => !v)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left bg-gradient-to-r from-[#FFF7FA] to-[#FFF0F5]"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-[#24293E] text-[#5CE0A0] flex items-center justify-center">
                <Camera className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#3A2E33]">AI 摄像头实时姿态纠错</p>
                <p className="text-[11px] text-[#8E7F85]">当前课程：{selectedVideo.title}</p>
              </div>
            </div>
            <span className={`transition-transform duration-300 text-[#F45D7D] ${showAiCoach ? 'rotate-180' : ''}`}>
              <ChevronDown className="w-5 h-5" />
            </span>
          </button>

          {showAiCoach && (
            <div className="p-3.5 space-y-3 bg-white animate-pop-in">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setVoiceOn((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-full border text-xs flex items-center gap-1 ${
                      voiceOn ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]' : 'bg-white border-pink-100 text-[#8E7F85]'
                    }`}
                  >
                    {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    {voiceOn ? '口令：开' : '口令：关'}
                  </button>
                  <button
                    onClick={() => {
                      if (isRunning) stopCameraAndLoop();
                      setUseCamera((c) => !c);
                    }}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1 ${
                      useCamera ? 'bg-[#24293E] text-white border-[#24293E]' : 'bg-white text-[#6B5B61] border-pink-100'
                    }`}
                  >
                    {useCamera ? <Camera className="w-3.5 h-3.5 text-[#5CE0A0]" /> : <CameraOff className="w-3.5 h-3.5" />}
                    {useCamera ? '摄像头：开' : '摄像头：关'}
                  </button>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#8E7F85] mr-1">仪态评分</span>
                  <span className="text-base font-black text-[#35B378]">{score}%</span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FFF6F8] border border-pink-100 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-[#F45D7D]">{currentCue.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-[#8B6CE8] font-medium">
                      <Music className="w-2.5 h-2.5 inline mr-0.5" />
                      {selectedVideo.bpm} BPM
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5A4B50] mt-0.5">{currentCue.tip}</p>
                </div>
              </div>

              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#231F29] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${useCamera ? 'block' : 'hidden'} -scale-x-100`}
                />
                <canvas
                  ref={canvasRef}
                  className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
                    useCamera ? 'block' : 'hidden'
                  } -scale-x-100`}
                />

                {!useCamera && (
                  <div className="text-center text-white/90 space-y-2 px-6">
                    <img
                      src="./images/cat-avatar.jpg"
                      alt="贝和团陪练"
                      className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-pink-200 animate-float"
                    />
                    <p className="text-sm font-bold">纯口令跟练模式</p>
                    <p className="text-xs text-white/70">可随时打开摄像头启用 AI 实时骨骼姿态评分~</p>
                  </div>
                )}

                {useCamera && !isRunning && (
                  <div className="absolute inset-0 bg-[#231F29]/80 flex flex-col items-center justify-center text-white text-center px-6 space-y-2">
                    <Camera className="w-8 h-8 text-[#FF8DA1]" />
                    <p className="text-sm font-bold">AI 骨骼检测已就绪</p>
                    <p className="text-[11px] text-white/75">本地实时检测沉肩、手臂角度与重心平衡，视频不上传</p>
                  </div>
                )}

                {modelLoading && (
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/65 text-white text-[10px]">
                    加载本地姿态模型中...
                  </div>
                )}

                {modelReady && isRunning && useCamera && (
                  <div
                    className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                      poseStatus === 'good' ? 'bg-[#35B378] text-white' : 'bg-[#FF6B8B] text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {poseStatus === 'good' ? '身段标准' : '微调姿势'}
                  </div>
                )}

                {isRunning && (
                  <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-semibold">
                    {formatDuration(elapsedSec)} · 计数 {reps}
                  </div>
                )}
              </div>

              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border ${
                  poseStatus === 'adjust'
                    ? 'bg-[#FFF1F4] border-pink-200 text-[#D93B5C]'
                    : 'bg-[#E9F9F1] border-emerald-200 text-[#238758]'
                }`}
              >
                <Activity className="w-4 h-4 shrink-0" />
                <span>{coachText}</span>
              </div>

              {cameraError && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800">
                  {cameraError}
                </div>
              )}

              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={handleVideoFileAnalyze}
                className="hidden"
              />

              <div className="flex items-center gap-2">
                {!isRunning ? (
                  <button
                    onClick={handleStartAiCoach}
                    className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {useCamera ? '开启摄像头并开始纠错' : '开始口令跟练'}
                  </button>
                ) : (
                  <button
                    onClick={handleStopAndSave}
                    className="flex-1 py-3 rounded-2xl bg-[#24293E] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    结束并打卡保存
                  </button>
                )}
                <button
                  onClick={() => videoInputRef.current?.click()}
                  className="px-3.5 py-3 rounded-2xl bg-[#FFF6F8] border border-pink-100 text-[#F45D7D] text-xs font-semibold flex items-center gap-1"
                >
                  <Upload className="w-4 h-4" />
                  测视频
                </button>
              </div>

              {recordedVideoUrl && !isRunning && (
                <div className="pt-2 space-y-2 border-t border-pink-50">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#3A2E33]">我的练舞录制回放</span>
                    <a
                      href={recordedVideoUrl}
                      download={`${selectedVideo.tag}-我的录制.${recordedExt}`}
                      className="text-[#F45D7D] font-bold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> 导出录制
                    </a>
                  </div>
                  <video src={recordedVideoUrl} controls playsInline className="w-full rounded-xl max-h-48 bg-black" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Workout History Stats */}
        <div className="soft-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#F28C48]" />
              我的舞蹈与运动打卡
            </h3>
            <span className="text-[11px] text-[#8E7F85]">
              累计 {totalMins} 分钟 · {totalKcal} 千卡
            </span>
          </div>
          {records.length === 0 ? (
            <p className="text-xs text-[#8E7F85] text-center py-3">点开上方真人视频跳完第一支舞吧~</p>
          ) : (
            <div className="space-y-2">
              {(showAllWorkouts ? records : records.slice(0, 5)).map((r) => (
                <div key={r.id} className="rounded-xl bg-[#FFF8F6] px-3 py-2 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-[#3A2E33] truncate">{r.courseTitle}</p>
                    <p className="text-[10px] text-[#8E7F85]">
                      {r.date} · {formatDuration(r.durationSec)} · 燃脂 {r.calories} kcal
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#E7F8F0] text-[#28A066] font-bold flex items-center gap-0.5 shrink-0">
                    <Award className="w-3 h-3" /> {r.score}%
                  </span>
                </div>
              ))}
              {records.length > 5 && (
                <button
                  onClick={() => setShowAllWorkouts((v) => !v)}
                  className="w-full py-1.5 rounded-xl bg-[#FFF6F8] text-[11px] font-medium text-[#F45D7D]"
                >
                  {showAllWorkouts ? '收起历史打卡' : `查看全部 ${records.length} 条打卡记录`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* FULL-SCREEN IMMERSIVE REAL-HUMAN SOUND-ON VIDEO PLAYER */}
      {fullscreenVideo && (
        <div className="fixed inset-0 z-[90] bg-black flex flex-col justify-between animate-pop-in">
          {/* Top Floating Bar */}
          <div className="pt-safe px-3 pb-2.5 bg-gradient-to-b from-black/85 via-black/50 to-transparent flex items-center justify-between gap-2 z-10">
            <button
              onClick={() => setFullscreenVideo(null)}
              className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0"
              title="退出全屏"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex-1 min-w-0 text-center">
              <p className="text-xs font-bold text-white truncate">{fullscreenVideo.title}</p>
              <p className="text-[10px] text-white/75 flex items-center justify-center gap-1.5">
                <span>{fullscreenVideo.tag}</span>
                <span>·</span>
                <span>{fullscreenVideo.level}</span>
                <span>·</span>
                <span className={fsMuted ? 'text-white/50' : 'text-[#FCE3A6] font-semibold'}>
                  {fsMuted ? '🔇 已静音' : '🔊 原声/音乐已开'}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => toggleFavoriteDance(fullscreenVideo.id)}
                className={`w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center ${
                  favoriteIds.includes(fullscreenVideo.id)
                    ? 'bg-[#F45D7D]/85 text-white'
                    : 'bg-white/15 text-white/85'
                }`}
                title={favoriteIds.includes(fullscreenVideo.id) ? '取消收藏' : '收藏舞曲'}
              >
                <Heart className={`w-4 h-4 ${favoriteIds.includes(fullscreenVideo.id) ? 'fill-current' : ''}`} />
              </button>
              <button
                onClick={handleFullscreenCheckIn}
                className="px-2.5 py-1.5 rounded-full bg-[#35B378]/85 backdrop-blur-md text-white text-[11px] font-bold flex items-center gap-1"
                title="记录本次练舞打卡"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                打卡
              </button>
              <button
                onClick={enterNativeFullscreen}
                className="px-2.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md text-white text-[11px] font-semibold flex items-center gap-1"
                title="系统原生横屏全屏"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                横屏
              </button>
              <button
                onClick={() => handleSaveVideoToPhone(fullscreenVideo)}
                className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md text-[#FCE3A6] flex items-center justify-center"
                title="保存到手机相册"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center Fullscreen Video Viewport */}
          <div
            onClick={toggleFsPlay}
            className="relative flex-1 w-full flex items-center justify-center overflow-hidden bg-black"
          >
            <video
              ref={fsVideoRef}
              key={`${fullscreenVideo.id}-${fsReloadSeq}`}
              src={fullscreenVideo.videoUrl}
              poster={fullscreenVideo.thumbUrl || undefined}
              playsInline
              autoPlay
              loop={fsLoop}
              muted={fsMuted}
              preload="auto"
              onLoadStart={() => {
                setFsLoading(true);
                setFsError(null);
              }}
              onCanPlay={() => setFsLoading(false)}
              onPlaying={() => {
                setFsLoading(false);
                setFsPlaying(true);
              }}
              onPause={() => setFsPlaying(false)}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.duration && Number.isFinite(v.duration)) setFsDuration(v.duration);
                v.playbackRate = fsRate;
                v.muted = fsMuted;
              }}
              onTimeUpdate={(e) => setFsTime(e.currentTarget.currentTime)}
              onError={() => {
                setFsLoading(false);
                setFsError('视频正在加载或网络波动，请稍候点击重试');
              }}
              className={`w-full h-full object-contain transition-transform duration-300 ${
                fsMirrored ? '-scale-x-100' : ''
              }`}
            />

            {/* Status Badges inside player */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-1.5">
              {fsMirrored && (
                <span className="px-2.5 py-1 rounded-full bg-[#FF6B93]/85 text-white text-[10px] font-bold">
                  🪞 镜像跟跳中
                </span>
              )}
              {fsRate !== 1.0 && (
                <span className="px-2.5 py-1 rounded-full bg-[#8B6CE8]/85 text-white text-[10px] font-bold">
                  ⏱️ {fsRate}x 倍速
                </span>
              )}
            </div>

            {fsLoading && !fsError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
                <div className="px-4 py-2 rounded-full bg-black/70 text-white text-xs font-semibold">
                  正在缓冲高清真人视频...
                </div>
              </div>
            )}

            {!fsPlaying && !fsLoading && !fsError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-md border border-white/30 text-white flex items-center justify-center shadow-xl">
                  <Play className="w-8 h-8 fill-current ml-1" />
                </span>
              </div>
            )}

            {fsError && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 px-6 text-center space-y-3"
              >
                <p className="text-xs text-white/90">{fsError}</p>
                <button
                  onClick={() => openFullscreenVideo(fullscreenVideo)}
                  className="px-4 py-2 rounded-full bg-[#FF6B93] text-white text-xs font-bold"
                >
                  重新加载视频
                </button>
              </div>
            )}
          </div>

          {/* Bottom Fullscreen Control Console */}
          <div className="px-4 pt-3 pb-safe bg-gradient-to-t from-black/95 via-black/80 to-transparent space-y-3 z-10">
            <p className="text-[11px] text-white/75 text-center line-clamp-1">{fullscreenVideo.desc}</p>

            {/* Scrubbable Progress Bar */}
            <div className="flex items-center gap-2.5 text-[11px] text-white/80 font-mono">
              <span className="w-9 text-right">{formatDuration(fsTime)}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, fsDuration)}
                step={0.1}
                value={Math.min(fsTime, Math.max(1, fsDuration))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFsTime(val);
                  if (fsVideoRef.current) fsVideoRef.current.currentTime = val;
                }}
                className="flex-1 accent-[#FF6B93] h-1.5 rounded-full cursor-pointer"
              />
              <span className="w-9">{formatDuration(fsDuration)}</span>
            </div>

            {/* Transport Row: Prev / Play-Pause / Next */}
            <div className="flex items-center justify-center gap-8">
              <button
                onClick={() => switchFullscreenSibling(-1)}
                className="w-11 h-11 rounded-full bg-white/12 text-white flex items-center justify-center"
                title="上一支"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                onClick={toggleFsPlay}
                className="w-14 h-14 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white flex items-center justify-center shadow-[0_6px_24px_rgba(244,93,125,0.55)]"
                title={fsPlaying ? '暂停' : '播放'}
              >
                {fsPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>
              <button
                onClick={() => switchFullscreenSibling(1)}
                className="w-11 h-11 rounded-full bg-white/12 text-white flex items-center justify-center"
                title="下一支"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>

            {/* Pro Dancer Tool Pills */}
            <div className="grid grid-cols-5 gap-1.5 pt-0.5">
              <button
                onClick={() => setFsMuted((m) => !m)}
                className={`py-2 rounded-2xl text-[10px] font-bold flex flex-col items-center gap-1 ${
                  !fsMuted ? 'bg-[#FCE3A6]/20 text-[#FCE3A6] border border-[#FCE3A6]/40' : 'bg-white/10 text-white/75'
                }`}
              >
                {fsMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{fsMuted ? '已静音' : '声音开'}</span>
              </button>

              <button
                onClick={() => setFsMirrored((m) => !m)}
                className={`py-2 rounded-2xl text-[10px] font-bold flex flex-col items-center gap-1 ${
                  fsMirrored ? 'bg-[#FF6B93]/25 text-[#FF9BB3] border border-[#FF6B93]/50' : 'bg-white/10 text-white/80'
                }`}
              >
                <FlipHorizontal2 className="w-4 h-4" />
                <span>{fsMirrored ? '镜像中' : '镜像'}</span>
              </button>

              <button
                onClick={cycleRate}
                className={`py-2 rounded-2xl text-[10px] font-bold flex flex-col items-center gap-1 ${
                  fsRate !== 1.0 ? 'bg-[#8B6CE8]/30 text-[#C4B5FD] border border-[#8B6CE8]/50' : 'bg-white/10 text-white/80'
                }`}
              >
                <Gauge className="w-4 h-4" />
                <span>{fsRate}x 速</span>
              </button>

              <button
                onClick={() => setFsLoop((l) => !l)}
                className={`py-2 rounded-2xl text-[10px] font-bold flex flex-col items-center gap-1 ${
                  fsLoop ? 'bg-[#35B378]/25 text-[#6EE7B7] border border-[#35B378]/40' : 'bg-white/10 text-white/75'
                }`}
              >
                <Repeat className="w-4 h-4" />
                <span>{fsLoop ? '循环开' : '单次'}</span>
              </button>

              <button
                onClick={jumpToAiCoachFromPlayer}
                className="py-2 rounded-2xl text-[10px] font-bold flex flex-col items-center gap-1 bg-white/10 text-white/85"
              >
                <Camera className="w-4 h-4 text-[#5CE0A0]" />
                <span>AI纠错</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
