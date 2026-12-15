import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Flame,
  Music,
  Play,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FilesetResolver, PoseLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { WorkoutRecord } from '../types';

interface DanceFitnessViewProps {
  records: WorkoutRecord[];
  onSaveWorkout: (rec: Omit<WorkoutRecord, 'id'>) => void;
  onClose: () => void;
}

type CourseId =
  | 'classical-shenyun'
  | 'classical-yunshou'
  | 'kpop-beat'
  | 'kpop-chorus'
  | 'classical-tabu'
  | 'squat'
  | 'freestyle';

type TargetPose =
  | 'shan-bang'
  | 'tuo-zhang'
  | 'shun-feng-qi'
  | 'an-zhang'
  | 'kpop-frame'
  | 'kpop-wave-l'
  | 'kpop-wave-r'
  | 'squat-down'
  | 'squat-up'
  | 'open-chest';

interface PoseCue {
  name: string;
  tip: string;
  targetPose: TargetPose;
}

interface Course {
  id: CourseId;
  title: string;
  tag: string;
  kcalPerMin: number;
  bpm: number;
  desc: string;
  cues: PoseCue[];
}

const COURSES: Course[] = [
  {
    id: 'classical-shenyun',
    title: '🪷 古典舞身韵 · 山膀与托掌',
    tag: '古典舞入门',
    kcalPerMin: 5.8,
    bpm: 68,
    desc: '重点练习沉肩、含胸拔背、双山膀与单托掌，AI 实时提醒是否耸肩或手肘下塌',
    cues: [
      { name: '双山膀', tip: '沉肩垂肘，双臂如抱满月般向两侧撑圆~', targetPose: 'shan-bang' },
      { name: '左托按掌', tip: '左手弧形托举过眉梢，右手按于右胯旁，头微向右看！', targetPose: 'tuo-zhang' },
      { name: '顺风旗', tip: '一臂架起在斜上方，另一臂优雅平展，拉长颈肩线条~', targetPose: 'shun-feng-qi' },
      { name: '正按掌', tip: '气息下沉，双肩放松往下压，立稳身体中轴线！', targetPose: 'an-zhang' },
    ],
  },
  {
    id: 'classical-yunshou',
    title: '🎐 古典舞 · 云手与流云袖',
    tag: '手眼身法',
    kcalPerMin: 6.2,
    bpm: 76,
    desc: '以腰带臂、行云流水的古典舞手位串联，检测左右手臂衔接流畅与对称美感',
    cues: [
      { name: '顺风旗左势', tip: '左臂圆润平展，右臂轻盈上托，眼神追随指尖~', targetPose: 'shun-feng-qi' },
      { name: '双山膀抱圆', tip: '肘部微弯不要夹紧腋下，保持“欲左先右”的韵律', targetPose: 'shan-bang' },
      { name: '斜托掌', tip: '手腕放松微提，切忌耸肩，呼吸均匀绵长', targetPose: 'tuo-zhang' },
    ],
  },
  {
    id: 'kpop-beat',
    title: '💖 女团舞 · 甜酷卡点 8 拍',
    tag: '女团舞入门',
    kcalPerMin: 8.2,
    bpm: 112,
    desc: '干脆利落的女团手臂卡点与对称框手动作，AI 实时看你的卡点幅度与手臂角度',
    cues: [
      { name: '甜酷框手', tip: '双手举至肩前左右对称架起，卡住重拍！', targetPose: 'kpop-frame' },
      { name: '左臂 Wave', tip: '左臂向侧上方干脆展开，右手收腰卡点！', targetPose: 'kpop-wave-l' },
      { name: '右臂 Wave', tip: '换右臂快速展开伸直，眼神看镜头自信一点~', targetPose: 'kpop-wave-r' },
      { name: '双臂比心扩胸', tip: '双臂快速打开收肘，动作要干脆利落不拖泥带水！', targetPose: 'open-chest' },
    ],
  },
  {
    id: 'kpop-chorus',
    title: '⚡ 女团舞 · 高燃副歌连跳',
    tag: '燃脂女团',
    kcalPerMin: 9.4,
    bpm: 124,
    desc: '高燃副歌快节奏连跳，实时检测动作幅度、手臂对称度与燃脂活跃度',
    cues: [
      { name: '高举定格', tip: '双手举高做 Ending Pose，核心收紧！', targetPose: 'tuo-zhang' },
      { name: '副歌左甩臂', tip: '节奏加快！左臂用力打开，带出律动感~', targetPose: 'kpop-wave-l' },
      { name: '副歌右甩臂', tip: '紧接右臂切换，保持上身稳定不晃！', targetPose: 'kpop-wave-r' },
      { name: '卡点收尾', tip: '双臂架起定格一秒，帅气完成这一组！', targetPose: 'kpop-frame' },
    ],
  },
  {
    id: 'classical-tabu',
    title: '🦢 古典舞 · 踏步蹲与拧倾',
    tag: '下肢身姿',
    kcalPerMin: 6.8,
    bpm: 64,
    desc: '结合古典舞下沉控制与上身托掌舒展，检测屈膝稳度与上身挺拔度',
    cues: [
      { name: '立身起势', tip: '中轴挺拔，双肩下沉，准备踏步下蹲', targetPose: 'an-zhang' },
      { name: '踏步沉蹲', tip: '膝盖柔和弯曲下沉，上身保持优雅舒展不前趴！', targetPose: 'squat-down' },
    ],
  },
  {
    id: 'squat',
    title: '🏋️ 居家标准深蹲',
    tag: '体能塑形',
    kcalPerMin: 8.5,
    bpm: 80,
    desc: '增强古典舞下盘控制力！实时检测髋膝角度与左右平衡，自动计数',
    cues: [
      { name: '站姿准备', tip: '双脚与肩同宽站立，准备下蹲', targetPose: 'squat-up' },
      { name: '标准下蹲', tip: '臀部向后坐，大腿尽量接近水平！', targetPose: 'squat-down' },
    ],
  },
  {
    id: 'freestyle',
    title: '💃 自由起舞活力评分',
    tag: '自由跟跳',
    kcalPerMin: 7.5,
    bpm: 92,
    desc: '播放你喜欢的国风纯音乐自由起舞，AI 根据姿态舒展度与连贯性实时评分',
    cues: [
      { name: '随乐起舞', tip: '放松肩颈，舒展双臂，跟随国风旋律起舞~', targetPose: 'open-chest' },
    ],
  },
];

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

const DemoCoachStickman: React.FC<{ pose: TargetPose }> = ({ pose }) => {
  const map: Record<
    TargetPose,
    { le: [number, number]; lw: [number, number]; re: [number, number]; rw: [number, number]; squat: number }
  > = {
    'shan-bang': { le: [20, 34], lw: [22, 42], re: [60, 34], rw: [58, 42], squat: 0 },
    'tuo-zhang': { le: [24, 18], lw: [34, 10], re: [54, 42], rw: [50, 50], squat: 0 },
    'shun-feng-qi': { le: [14, 30], lw: [8, 32], re: [54, 16], rw: [44, 10], squat: 0 },
    'an-zhang': { le: [26, 40], lw: [30, 48], re: [54, 40], rw: [50, 48], squat: 0 },
    'kpop-frame': { le: [20, 26], lw: [26, 14], re: [60, 26], rw: [54, 14], squat: 0 },
    'kpop-wave-l': { le: [14, 24], lw: [8, 16], re: [56, 38], rw: [48, 44], squat: 0 },
    'kpop-wave-r': { le: [24, 38], lw: [32, 44], re: [66, 24], rw: [72, 16], squat: 0 },
    'open-chest': { le: [16, 28], lw: [12, 22], re: [64, 28], rw: [68, 22], squat: 0 },
    'squat-down': { le: [20, 34], lw: [22, 42], re: [60, 34], rw: [58, 42], squat: 12 },
    'squat-up': { le: [26, 42], lw: [28, 50], re: [54, 42], rw: [52, 50], squat: 0 },
  };
  const p = map[pose];
  const hipY = 52 + p.squat;
  const kneeY = 66 + p.squat * 0.4;
  return (
    <svg viewBox="0 0 80 86" className="w-16 h-16 shrink-0">
      <circle cx="40" cy={18 + p.squat * 0.6} r="7.5" fill="#FFEAF0" stroke="#F45D7D" strokeWidth="2.4" />
      <line x1="40" y1={26 + p.squat * 0.6} x2="40" y2={hipY} stroke="#F45D7D" strokeWidth="2.8" strokeLinecap="round" />
      <polyline
        points={`40,${32 + p.squat * 0.6} ${p.le[0]},${p.le[1] + p.squat * 0.5} ${p.lw[0]},${p.lw[1] + p.squat * 0.5}`}
        fill="none"
        stroke="#FF7E97"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`40,${32 + p.squat * 0.6} ${p.re[0]},${p.re[1] + p.squat * 0.5} ${p.rw[0]},${p.rw[1] + p.squat * 0.5}`}
        fill="none"
        stroke="#FF7E97"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline points={`40,${hipY} 31,${kneeY} 33,80`} fill="none" stroke="#8B6CE8" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={`40,${hipY} 49,${kneeY} 47,80`} fill="none" stroke="#8B6CE8" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const DanceFitnessView: React.FC<DanceFitnessViewProps> = ({
  records,
  onSaveWorkout,
  onClose,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<CourseId>('classical-shenyun');
  const [useCamera, setUseCamera] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [isRunning, setIsRunning] = useState(false);

  const [cueIndex, setCueIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [score, setScore] = useState(92);
  const [reps, setReps] = useState(0);
  const [coachText, setCoachText] = useState('选好古典舞身韵课程后点击「开始跟练」，可开启摄像头实时纠错~');
  const [poseStatus, setPoseStatus] = useState<'good' | 'adjust' | 'idle'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [recordedExt, setRecordedExt] = useState<'mp4' | 'webm'>('mp4');
  const [generatingDemoVideo, setGeneratingDemoVideo] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [showDemoVideo, setShowDemoVideo] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const squatStageRef = useRef<'up' | 'down'>('up');
  const prevWristSumRef = useRef<number | null>(null);
  const lastSpokenRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const videoInputRef = useRef<HTMLInputElement>(null);
  const cueRef = useRef<PoseCue>(COURSES[0].cues[0]);
  const courseIdRef = useRef<CourseId>('classical-shenyun');
  const poseStatusRef = useRef<'good' | 'adjust' | 'idle'>('idle');

  const course = COURSES.find((c) => c.id === selectedCourseId) || COURSES[0];
  const courseDemoVideoUrl = `./videos/${course.id}.mp4`;

  useEffect(() => {
    const onSaveResult = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.message) {
        setSaveNotice(String(detail.message));
        setTimeout(() => setSaveNotice(null), 3200);
      }
    };
    window.addEventListener('saveMediaResult', onSaveResult);
    return () => window.removeEventListener('saveMediaResult', onSaveResult);
  }, []);
  const currentCue = course.cues[cueIndex % course.cues.length];
  cueRef.current = currentCue;
  courseIdRef.current = selectedCourseId;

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
        baseOptions: {
          modelAssetPath: './mediapipe/pose_landmarker_lite.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
      landmarkerRef.current = landmarker;
      setModelReady(true);
      return landmarker;
    } catch {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: './mediapipe/pose_landmarker_lite.task',
          delegate: 'CPU',
        },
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
    const timer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    const beatMs = Math.round((60 / course.bpm) * 1000 * 6);
    const beatTimer = setInterval(() => {
      setCueIndex((i) => (i + 1) % course.cues.length);
    }, beatMs);
    return () => {
      clearInterval(timer);
      clearInterval(beatTimer);
    };
  }, [isRunning, course]);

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

    // Check Classical Dance "沉肩" & shoulder symmetry
    const shoulderWidth = Math.max(0.08, Math.abs(lShoulder.x - rShoulder.x));
    const shoulderTilt = Math.abs(lShoulder.y - rShoulder.y);
    const neckLeft = lEar ? lShoulder.y - lEar.y : 0.14;
    const neckRight = rEar ? rShoulder.y - rEar.y : 0.14;
    const avgNeck = (neckLeft + neckRight) / 2;

    if ((courseIdRef.current === 'squat' || courseIdRef.current === 'classical-tabu') && lHip && lKnee && lAnkle && rHip && rKnee && rAnkle) {
      const leftKneeAngle = calcAngle(lHip, lKnee, lAnkle);
      const rightKneeAngle = calcAngle(rHip, rKnee, rAnkle);
      const avgAngle = (leftKneeAngle + rightKneeAngle) / 2;
      const diff = Math.abs(leftKneeAngle - rightKneeAngle);
      const thresholdDown = courseIdRef.current === 'classical-tabu' ? 132 : 118;

      if (avgAngle < thresholdDown && squatStageRef.current === 'up') {
        squatStageRef.current = 'down';
        poseStatusRef.current = 'good';
        setPoseStatus('good');
        setScore((s) => Math.min(99, Math.round(s * 0.7 + 96 * 0.3)));
        setCoachText(
          courseIdRef.current === 'classical-tabu'
            ? '踏步下沉很稳！注意上身保持挺拔，不要含胸驼背~'
            : '下蹲深度很标准！保持核心收紧，准备起身~'
        );
      } else if (avgAngle > 158 && squatStageRef.current === 'down') {
        squatStageRef.current = 'up';
        setReps((r) => {
          const next = r + 1;
          speakGuide(`完成第${next}次，身姿很稳`);
          return next;
        });
        poseStatusRef.current = 'good';
        setPoseStatus('good');
        setCoachText('完成 1 次控制训练！气息很稳 ✨');
      } else if (diff > 20 && courseIdRef.current === 'squat') {
        poseStatusRef.current = 'adjust';
        setPoseStatus('adjust');
        setScore((s) => Math.max(70, s - 1));
        setCoachText('注意左右膝盖重心保持平衡，不要偏一边哦~');
      } else if (avgNeck < shoulderWidth * 0.35 && courseIdRef.current === 'classical-tabu') {
        poseStatusRef.current = 'adjust';
        setPoseStatus('adjust');
        setCoachText('沉肩！下蹲时肩膀记得往下沉，拉长脖子线条~');
      }
      return;
    }

    if (courseIdRef.current === 'freestyle') {
      const wristSum = lWrist.x + lWrist.y + rWrist.x + rWrist.y;
      const delta = prevWristSumRef.current !== null ? Math.abs(wristSum - prevWristSumRef.current) : 0;
      prevWristSumRef.current = wristSum;
      if (delta > 0.035) {
        poseStatusRef.current = 'good';
        setPoseStatus('good');
        setScore((s) => Math.min(99, Math.round(s * 0.8 + 97 * 0.2)));
        setCoachText('手眼身法很流畅！继续保持柔和呼吸起舞 🪷');
        if (Math.random() < 0.06) setReps((r) => r + 1);
      } else {
        poseStatusRef.current = 'adjust';
        setPoseStatus('adjust');
        setCoachText('手臂可以再带一点圆弧延伸感，动作更舒展~');
      }
      return;
    }

    // Classical Chinese Dance upper-body & posture check
    if (avgNeck < shoulderWidth * 0.32) {
      poseStatusRef.current = 'adjust';
      setPoseStatus('adjust');
      setScore((s) => Math.max(72, s - 1));
      const tip = '有点耸肩啦，把双肩轻轻往下沉，把脖子拉长会更有古典韵味~';
      setCoachText(tip);
      speakGuide('记得沉肩，把脖子拉长');
      return;
    }

    const activeCue = cueRef.current;
    if (shoulderTilt > 0.06 && activeCue.targetPose !== 'shun-feng-qi') {
      poseStatusRef.current = 'adjust';
      setPoseStatus('adjust');
      setCoachText('双肩稍微歪了一点点，端平肩膀会更优雅哦~');
      return;
    }

    const lElbowAngle = lElbow ? calcAngle(lShoulder, lElbow, lWrist) : 160;
    const rElbowAngle = rElbow ? calcAngle(rShoulder, rElbow, rWrist) : 160;
    const leftUp = nose ? lWrist.y < nose.y + 0.03 : lWrist.y < lShoulder.y - 0.1;
    const rightUp = nose ? rWrist.y < nose.y + 0.03 : rWrist.y < rShoulder.y - 0.1;
    const leftOut = Math.abs(lWrist.x - lShoulder.x) > shoulderWidth * 0.6;
    const rightOut = Math.abs(rWrist.x - rShoulder.x) > shoulderWidth * 0.6;

    let ok = false;
    let tip = '';

    if (activeCue.targetPose === 'shan-bang') {
      ok =
        leftOut &&
        rightOut &&
        lElbowAngle > 85 &&
        lElbowAngle < 165 &&
        rElbowAngle > 85 &&
        rElbowAngle < 165;
      if (!ok) {
        tip = '双山膀要像抱着一轮圆月，手肘微弯撑圆，不要贴紧身体也不要伸太直~';
      }
    } else if (activeCue.targetPose === 'tuo-zhang') {
      ok = (leftUp && !rightUp) || (rightUp && !leftUp);
      if (!ok) {
        tip = '一臂弧形托掌举过眉梢，另一手轻轻按在胯旁哦~';
      }
    } else if (activeCue.targetPose === 'shun-feng-qi') {
      ok = (leftUp && rightOut) || (rightUp && leftOut);
      if (!ok) {
        tip = '顺风旗是一手斜上举、另一手向侧平展打开，像舒展的柳枝~';
      }
    } else if (activeCue.targetPose === 'kpop-frame') {
      ok =
        lElbowAngle < 120 &&
        rElbowAngle < 120 &&
        lWrist.y < lShoulder.y + 0.05 &&
        rWrist.y < rShoulder.y + 0.05;
      if (!ok) {
        tip = '女团框手要把小臂抬到胸肩以上、手肘折成 90° 卡点定格！';
      }
    } else if (activeCue.targetPose === 'kpop-wave-l') {
      ok = leftOut || leftUp;
      if (!ok) {
        tip = '左臂干脆向斜上方伸展打开，动作给足幅度哦！';
      }
    } else if (activeCue.targetPose === 'kpop-wave-r') {
      ok = rightOut || rightUp;
      if (!ok) {
        tip = '换右臂干脆向斜上方打开，跟上 8 拍节奏！';
      }
    } else if (activeCue.targetPose === 'open-chest') {
      ok = leftOut && rightOut;
      if (!ok) {
        tip = '双臂向两侧用力打开扩胸，动作要干脆有爆发力~';
      }
    } else {
      // an-zhang
      ok = lWrist.y > lShoulder.y + 0.08 && rWrist.y > rShoulder.y + 0.08;
      if (!ok) {
        tip = '正按掌时双手柔和下按至腰胯旁，保持含胸拔背的仪态~';
      }
    }

    if (ok) {
      poseStatusRef.current = 'good';
      setPoseStatus('good');
      setScore((s) => Math.min(99, Math.round(s * 0.78 + 98 * 0.22)));
      setCoachText(`「${activeCue.name}」身段非常优雅标准！保持呼吸 ✨`);
    } else {
      poseStatusRef.current = 'adjust';
      setPoseStatus('adjust');
      setScore((s) => Math.max(72, Math.round(s * 0.93 + 80 * 0.07)));
      setCoachText(tip || activeCue.tip);
      if (Math.random() < 0.04) speakGuide(tip);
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

  const pickSupportedMime = () => {
    if (typeof MediaRecorder === 'undefined') return { mime: '', ext: 'webm' as const };
    const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
      { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return { mime: '', ext: 'webm' as const };
  };

  const startRecordingStream = (stream: MediaStream) => {
    try {
      if (typeof MediaRecorder === 'undefined') return;
      const { mime, ext } = pickSupportedMime();
      setRecordedExt(ext);
      chunksRef.current = [];
      const rec = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: 2500000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: mime || 'video/webm' });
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
      // ignore if MediaRecorder unsupported
    }
  };

  const triggerDownloadUrl = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const handleDownloadDemoVideo = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const saveBridge = (window as any)?.webkit?.messageHandlers?.saveMedia;
    if (saveBridge) {
      saveBridge.postMessage({ path: `videos/${course.id}.mp4` });
      return;
    }
    triggerDownloadUrl(courseDemoVideoUrl, `${course.tag}-贝和团高清示范.mp4`);
    setSaveNotice('已开始下载高清示范视频（支持离线 60fps 播放）✨');
    setTimeout(() => setSaveNotice(null), 2600);
  };

  const generateAndDownloadCourseVideo = async () => {
    if (generatingDemoVideo || typeof MediaRecorder === 'undefined') return;
    setGeneratingDemoVideo(true);
    try {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = 720;
      offCanvas.height = 540;
      const ctx = offCanvas.getContext('2d');
      if (!ctx) return;

      const poseMap: Record<
        TargetPose,
        { le: [number, number]; lw: [number, number]; re: [number, number]; rw: [number, number]; squat: number }
      > = {
        'shan-bang': { le: [20, 34], lw: [22, 42], re: [60, 34], rw: [58, 42], squat: 0 },
        'tuo-zhang': { le: [24, 18], lw: [34, 10], re: [54, 42], rw: [50, 50], squat: 0 },
        'shun-feng-qi': { le: [14, 30], lw: [8, 32], re: [54, 16], rw: [44, 10], squat: 0 },
        'an-zhang': { le: [26, 40], lw: [30, 48], re: [54, 40], rw: [50, 48], squat: 0 },
        'kpop-frame': { le: [20, 26], lw: [26, 14], re: [60, 26], rw: [54, 14], squat: 0 },
        'kpop-wave-l': { le: [14, 24], lw: [8, 16], re: [56, 38], rw: [48, 44], squat: 0 },
        'kpop-wave-r': { le: [24, 38], lw: [32, 44], re: [66, 24], rw: [72, 16], squat: 0 },
        'open-chest': { le: [16, 28], lw: [12, 22], re: [64, 28], rw: [68, 22], squat: 0 },
        'squat-down': { le: [20, 34], lw: [22, 42], re: [60, 34], rw: [58, 42], squat: 12 },
        'squat-up': { le: [26, 42], lw: [28, 50], re: [54, 42], rw: [52, 50], squat: 0 },
      };

      const stream = offCanvas.captureStream(30);
      const { mime, ext } = pickSupportedMime();
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: 2500000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: mime || 'video/webm' });
          const url = URL.createObjectURL(blob);
          setRecordedExt(ext);
          setRecordedVideoUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
          });
          triggerDownloadUrl(url, `${course.tag}-高清示范视频.${ext}`);
          resolve();
        };
      });

      rec.start();
      const totalMs = Math.max(4000, course.cues.length * 1600);
      const startAt = performance.now();

      await new Promise<void>((resolveAnim) => {
        const drawStep = () => {
          const elapsed = performance.now() - startAt;
          if (elapsed >= totalMs) {
            resolveAnim();
            return;
          }
          const cueIdx = Math.floor((elapsed / totalMs) * course.cues.length) % course.cues.length;
          const cue = course.cues[cueIdx];
          const p = poseMap[cue.targetPose];

          const grad = ctx.createLinearGradient(0, 0, 0, 540);
          grad.addColorStop(0, '#FFF8F6');
          grad.addColorStop(1, '#FFEBF0');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 720, 540);

          ctx.fillStyle = '#3A2E33';
          ctx.font = 'bold 28px "PingFang SC", sans-serif';
          ctx.fillText(course.title, 40, 56);
          ctx.fillStyle = '#F45D7D';
          ctx.font = 'bold 24px "PingFang SC", sans-serif';
          ctx.fillText(`第 ${cueIdx + 1} 拍 · ${cue.name} (${course.bpm} BPM)`, 40, 100);

          // Draw scaled coach figure
          const scale = 3.2;
          const ox = 232;
          const oy = 135;
          const hipY = (52 + p.squat) * scale + oy;
          const kneeY = (66 + p.squat * 0.4) * scale + oy;

          ctx.strokeStyle = '#F45D7D';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(40 * scale + ox, (18 + p.squat * 0.6) * scale + oy, 22, 0, Math.PI * 2);
          ctx.fillStyle = '#FFEAF0';
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(40 * scale + ox, (26 + p.squat * 0.6) * scale + oy);
          ctx.lineTo(40 * scale + ox, hipY);
          ctx.stroke();

          ctx.strokeStyle = '#FF7E97';
          ctx.beginPath();
          ctx.moveTo(40 * scale + ox, (32 + p.squat * 0.6) * scale + oy);
          ctx.lineTo(p.le[0] * scale + ox, (p.le[1] + p.squat * 0.5) * scale + oy);
          ctx.lineTo(p.lw[0] * scale + ox, (p.lw[1] + p.squat * 0.5) * scale + oy);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(40 * scale + ox, (32 + p.squat * 0.6) * scale + oy);
          ctx.lineTo(p.re[0] * scale + ox, (p.re[1] + p.squat * 0.5) * scale + oy);
          ctx.lineTo(p.rw[0] * scale + ox, (p.rw[1] + p.squat * 0.5) * scale + oy);
          ctx.stroke();

          ctx.strokeStyle = '#8B6CE8';
          ctx.beginPath();
          ctx.moveTo(40 * scale + ox, hipY);
          ctx.lineTo(31 * scale + ox, kneeY);
          ctx.lineTo(33 * scale + ox, 80 * scale + oy);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(40 * scale + ox, hipY);
          ctx.lineTo(49 * scale + ox, kneeY);
          ctx.lineTo(47 * scale + ox, 80 * scale + oy);
          ctx.stroke();

          ctx.fillStyle = '#4E3F45';
          ctx.font = '22px "PingFang SC", sans-serif';
          ctx.fillText(`动作要点：${cue.tip}`, 40, 495);

          requestAnimationFrame(drawStep);
        };
        requestAnimationFrame(drawStep);
      });

      rec.stop();
      await donePromise;
    } finally {
      setGeneratingDemoVideo(false);
    }
  };

  const handleStart = async () => {
    setCameraError(null);
    setElapsedSec(0);
    setReps(0);
    setScore(92);
    setCueIndex(0);
    setIsRunning(true);

    if (!useCamera) {
      setPoseStatus('good');
      setCoachText(`纯节拍练习中：${course.cues[0].tip}`);
      speakGuide(`开始${course.title}，${course.cues[0].tip}`);
      return;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          '当前地址不是 HTTPS 或 localhost，iPhone Safari 会限制直接开摄像头。你可以切换「纯跟练模式」或点「测视频」上传一段练舞视频让 AI 逐帧纠错~'
        );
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
      setCoachText('古典舞 AI 身韵教练已就位！先沉肩立腰，跟着示范动作起势吧~');
      speakGuide(`开始${course.title}，先沉肩放松`);
      startDetectionLoop(landmarker);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '摄像头开启失败';
      setCameraError(msg);
      setCoachText('已切换节拍身韵提示，也可以点下方上传练舞视频进行 AI 动作检查~');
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
      setCoachText('正在用 AI 骨骼模型逐帧检查你的古典舞身段与肩线...');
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
      const calories = Math.max(1, Math.round((elapsedSec / 60) * course.kcalPerMin));
      onSaveWorkout({
        courseTitle: course.title,
        durationSec: elapsedSec,
        score,
        reps,
        calories,
        date: new Date().toISOString().slice(0, 10),
      });
    }
    setPoseStatus('idle');
    setCoachText(`辛苦啦！这次「${course.title}」练习已自动保存，记得喝水拉伸放松~`);
  };

  const totalMins = Math.round(records.reduce((s, r) => s + r.durationSec, 0) / 60);
  const totalKcal = records.reduce((s, r) => s + r.calories, 0);

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#FFF9F7] to-[#FFF0F4] overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pt-safe pb-14 space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={() => {
              stopCameraAndLoop();
              onClose();
            }}
            className="flex items-center gap-1 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white border border-pink-100 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            古典舞 · 女团舞 AI 教练
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setVoiceOn((v) => !v)}
              className={`p-2 rounded-full border text-xs ${
                voiceOn ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]' : 'bg-white border-pink-100 text-[#8E7F85]'
              }`}
              title="语音指导开关"
            >
              {voiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                if (isRunning) stopCameraAndLoop();
                setUseCamera((c) => !c);
              }}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                useCamera
                  ? 'bg-[#24293E] text-white border-[#24293E]'
                  : 'bg-white text-[#6B5B61] border-pink-100'
              }`}
            >
              {useCamera ? <Camera className="w-3.5 h-3.5 text-[#5CE0A0]" /> : <CameraOff className="w-3.5 h-3.5" />}
              {useCamera ? '摄像头纠错：开' : '摄像头：关'}
            </button>
          </div>
        </div>

        {/* Course Selector */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
          {COURSES.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                if (!isRunning) {
                  setSelectedCourseId(c.id);
                  setCueIndex(0);
                }
              }}
              className={`shrink-0 px-3.5 py-2 rounded-2xl border text-left transition ${
                selectedCourseId === c.id
                  ? 'bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white border-transparent shadow-sm'
                  : 'bg-white text-[#4E3F45] border-pink-100'
              }`}
            >
              <p className="text-xs font-bold">{c.title}</p>
              <p className={`text-[10px] ${selectedCourseId === c.id ? 'text-white/85' : 'text-[#8E7F85]'}`}>
                {c.tag} · {c.bpm} BPM
              </p>
            </button>
          ))}
        </div>

        {/* Priority Dance Video Download Bar & Built-in HD Video Player */}
        <div className="rounded-2xl bg-gradient-to-r from-[#24293E] to-[#3A344D] text-white p-3.5 flex items-center justify-between gap-2 shadow-sm">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#FCE3A6] flex items-center gap-1">
              <Download className="w-3.5 h-3.5" />
              优先下载高清跳舞示范视频 · 离线流畅跟跳
            </p>
            <p className="text-[10px] text-white/75 truncate mt-0.5">
              已内置 {course.tag} 高清 MP4 示范视频，支持离线播放与保存到手机相册
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleDownloadDemoVideo}
              className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#F9D98C] to-[#F3B95F] text-[#3B2A14] text-[11px] font-bold active:scale-95 transition"
            >
              ⬇️ 下载视频
            </button>
            {recordedVideoUrl && (
              <button
                onClick={() => triggerDownloadUrl(recordedVideoUrl, `${course.tag}-个人录制.${recordedExt}`)}
                className="px-2.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-[11px] font-bold active:scale-95 transition"
              >
                存录制
              </button>
            )}
          </div>
        </div>

        {saveNotice && (
          <div className="rounded-2xl bg-[#EEFDF5] border border-[#28A066]/30 px-3.5 py-2 text-xs text-[#1E7A4D] font-semibold">
            {saveNotice}
          </div>
        )}

        {/* Built-in Course Dance Demo Video Player */}
        <div className="soft-card p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#3A2E33] flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 text-[#F45D7D]" />
              {course.title} · 高清跟练示范视频
            </span>
            <button
              onClick={() => setShowDemoVideo((v) => !v)}
              className="text-[11px] text-[#8B6CE8] font-semibold"
            >
              {showDemoVideo ? '收起画面' : '展开视频'}
            </button>
          </div>
          {showDemoVideo && (
            <video
              key={course.id}
              src={courseDemoVideoUrl}
              controls
              playsInline
              autoPlay
              loop
              muted
              className="w-full rounded-2xl bg-[#FFF6F4] max-h-52 object-contain"
            />
          )}
        </div>

        {recordedVideoUrl && !isRunning && (
          <div className="soft-card p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#3A2E33]">我的练舞录制回放</span>
              <button
                onClick={() => triggerDownloadUrl(recordedVideoUrl, `${course.tag}-我的录制.${recordedExt}`)}
                className="text-[#F45D7D] font-bold flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> 导出录制
              </button>
            </div>
            <video src={recordedVideoUrl} controls playsInline className="w-full rounded-xl max-h-48 bg-black" />
          </div>
        )}

        {/* Live Camera / Pose Stage */}
        <div className="soft-card p-3 space-y-3">
          {/* Target Cue Banner */}
          <div className="rounded-2xl bg-[#FFF6F8] border border-pink-100 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <DemoCoachStickman pose={currentCue.targetPose} />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#F45D7D]">{currentCue.name}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-[#8B6CE8] font-medium">
                    <Music className="w-2.5 h-2.5 inline mr-0.5" />
                    {course.bpm} BPM
                  </span>
                </div>
                <p className="text-[11px] text-[#5A4B50] mt-0.5 leading-snug">{currentCue.tip}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] text-[#8E7F85]">仪态评分</p>
              <p className="text-xl font-black text-[#35B378]">{score}%</p>
            </div>
          </div>

          {/* Camera Viewport */}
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
                  src="./images/mascot-hero.jpg"
                  alt="陪练猫咪"
                  className="w-24 h-24 rounded-full object-cover mx-auto border-2 border-pink-200 animate-float"
                />
                <p className="text-sm font-bold">{course.tag}节拍跟练模式（未开启摄像头）</p>
                <p className="text-xs text-white/70">跟着上方提示切换动作，也可随时开启右上角摄像头实时纠错~</p>
              </div>
            )}

            {useCamera && !isRunning && (
              <div className="absolute inset-0 bg-[#231F29]/80 flex flex-col items-center justify-center text-white text-center px-6 space-y-2">
                <Camera className="w-9 h-9 text-[#FF8DA1]" />
                <p className="text-sm font-bold">古典舞 AI 骨骼实时检测已就绪</p>
                <p className="text-[11px] text-white/75">
                  全程本地识别（免 VPN、视频不上传），帮你实时检查沉肩、山膀圆度、托掌高度与重心平衡~
                </p>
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
                  poseStatus === 'good'
                    ? 'bg-[#35B378] text-white'
                    : 'bg-[#FF6B8B] text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {poseStatus === 'good' ? '身段标准' : '微调姿势'}
              </div>
            )}

            {isRunning && (
              <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-semibold">
                {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')} · 计数 {reps}
              </div>
            )}
          </div>

          {/* Live AI Coaching Bubble */}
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
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800 space-y-2">
              <p>{cameraError}</p>
              <button
                onClick={() => videoInputRef.current?.click()}
                className="px-3 py-1.5 rounded-full bg-amber-500 text-white font-semibold inline-flex items-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" /> 上传练舞视频进行 AI 姿态检测
              </button>
            </div>
          )}

          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoFileAnalyze}
            className="hidden"
          />

          {/* Controls */}
          <div className="flex items-center gap-2">
            {!isRunning ? (
              <button
                onClick={handleStart}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.99] transition"
              >
                <Play className="w-4 h-4 fill-current" />
                {useCamera ? '开启摄像头并开始指导' : '开始无摄像头跟练'}
              </button>
            ) : (
              <button
                onClick={handleStopAndSave}
                className="flex-1 py-3 rounded-2xl bg-[#24293E] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.99] transition"
              >
                <Square className="w-4 h-4 fill-current" />
                结束并保存练习记录
              </button>
            )}
            <button
              onClick={() => videoInputRef.current?.click()}
              className="px-3.5 py-3 rounded-2xl bg-[#FFF6F8] border border-pink-100 text-[#F45D7D] text-xs font-semibold flex items-center gap-1"
              title="上传一段练舞视频让 AI 检查动作对不对"
            >
              <Upload className="w-4 h-4" />
              测视频
            </button>
          </div>
        </div>

        {/* Workout Stats & History */}
        <div className="soft-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#F28C48]" />
              我的古典舞与运动打卡
            </h3>
            <span className="text-[11px] text-[#8E7F85]">
              累计 {totalMins} 分钟 · {totalKcal} 千卡
            </span>
          </div>
          <div className="space-y-2">
            {records.slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs py-1.5 border-b border-pink-50 last:border-0">
                <div>
                  <p className="font-semibold text-[#3A2E33]">{r.courseTitle}</p>
                  <p className="text-[10px] text-[#8E7F85]">
                    {r.date} · {r.durationSec}秒 · 计数 {r.reps}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-0.5 text-[#35B378] font-bold">
                    <Award className="w-3.5 h-3.5" /> {r.score}%
                  </span>
                  <p className="text-[10px] text-[#F28C48]">{r.calories} kcal</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
